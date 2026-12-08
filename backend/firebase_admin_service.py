"""Firebase Admin access for the silent MUNJAZ worker.

Supports Firestore-stored curriculum JSONs as well as local filesystem
fallbacks under ``backend/curriculum_json/{subject}/{kind}.json`` so the
platform runs completely free without requiring Firebase Storage (Blaze).
"""

from __future__ import annotations

import json
import os
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

load_dotenv()

try:  # pragma: no cover - imported only when dependencies exist
    import firebase_admin
    from firebase_admin import credentials, firestore, storage
except Exception:  # pragma: no cover
    firebase_admin = None  # type: ignore[assignment]
    credentials = None  # type: ignore[assignment]
    firestore = None  # type: ignore[assignment]
    storage = None  # type: ignore[assignment]


class CurriculumMissing(RuntimeError):
    """Raised when no uploaded curriculum can be found for a subject."""


class FirebaseUnavailable(RuntimeError):
    """Raised when Firestore is required but the Admin SDK is not configured."""


class QuotaExceeded(RuntimeError):
    """Raised when a VIP link has no remaining account quota."""


STATE_DOC = ("platform_state", "main")
LOCAL_CURRICULUM_DIR = Path(__file__).resolve().parent / "curriculum_json"


class FirebaseService:
    def __init__(self) -> None:
        self._client: Any | None = None
        self._bucket: Any | None = None
        self._attempted = False

    # ------------------------------------------------------------------ init
    def _initialize(self) -> None:
        if self._attempted:
            return
        self._attempted = True
        if firebase_admin is None:
            return
        try:
            if not firebase_admin._apps:
                credential_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON", "").strip()
                project_id = os.getenv("FIREBASE_PROJECT_ID", "").strip() or None
                options = {"projectId": project_id} if project_id else None
                if credential_path and os.path.isfile(credential_path):
                    cert = credentials.Certificate(credential_path)
                    firebase_admin.initialize_app(cert, options)
                else:
                    firebase_admin.initialize_app(options=options)
            app = firebase_admin.get_app()
            self._client = firestore.client(app)
            bucket_name = os.getenv("FIREBASE_STORAGE_BUCKET", "").strip()
            if bucket_name:
                self._bucket = storage.bucket(bucket_name, app)
        except Exception:
            self._client = None
            self._bucket = None

    @property
    def available(self) -> bool:
        self._initialize()
        return self._client is not None

    @property
    def storage_ready(self) -> bool:
        self._initialize()
        return self._bucket is not None

    # ------------------------------------------------------------- primitives
    def _get_doc(self, path: str) -> dict[str, Any] | None:
        self._initialize()
        if self._client is None:
            return None
        try:
            snapshot = self._client.document(path).get(timeout=12)
            return snapshot.to_dict() if snapshot.exists else None
        except Exception:
            return None

    def _state(self) -> dict[str, Any]:
        return self._get_doc("/".join(STATE_DOC)) or {}

    # ------------------------------------------------------------- config
    def get_endpoints(self) -> dict[str, Any]:
        direct = self._get_doc("config/endpoints")
        if direct:
            return direct
        return self._state().get("config", {}).get("endpoints", {}) or {}

    def get_platform_config(self) -> dict[str, Any]:
        direct = self._get_doc("config/platform")
        if direct:
            return direct
        return self._state().get("config", {}).get("platform", {}) or {}

    def get_payment_config(self) -> dict[str, Any]:
        direct = self._get_doc("config/payment")
        if direct:
            return direct
        return self._state().get("config", {}).get("payment", {}) or {}

    def get_vip_link(self, vip_id: str) -> dict[str, Any] | None:
        direct = self._get_doc(f"vip_links/{vip_id}")
        if direct:
            direct.setdefault("id", vip_id)
            return direct
        for item in self._state().get("vip_links", []) or []:
            if item.get("id") == vip_id:
                return item
        return None

    def assert_vip_usable(self, vip_id: str, subject: str) -> dict[str, Any]:
        vip = self.get_vip_link(vip_id)
        if not vip:
            raise QuotaExceeded("رابط VIP غير موجود. تواصل مع الإدارة للحصول على رابط صالح.")
        if not vip.get("active", True):
            raise QuotaExceeded("رابط VIP موقوف حالياً. تواصل مع الإدارة.")
        expires_at = vip.get("expires_at")
        if expires_at:
            try:
                from datetime import datetime

                expiry = datetime.fromisoformat(str(expires_at).replace("Z", "+00:00"))
                if expiry.timestamp() < time.time():
                    raise QuotaExceeded("انتهت صلاحية رابط VIP. تواصل مع الإدارة للتجديد.")
            except ValueError:
                pass
        used = int(vip.get("used_count", 0))
        maximum = int(vip.get("max_accounts", 0))
        if used >= maximum:
            raise QuotaExceeded("انتهى رصيد هذه الباقة. تواصل مع الإدارة للتجديد.")
        allowed = vip.get("allowed_subjects") or []
        if allowed and subject not in allowed:
            raise QuotaExceeded("هذا المسار غير مشمول في باقتك الحالية.")
        return vip

    def consume_vip_quota(self, vip_id: str) -> None:
        """Atomically increments used_count only after a real successful sync."""
        self._initialize()
        if self._client is None:
            raise FirebaseUnavailable("تعذّر تثبيت استهلاك الرصيد: Firebase Admin غير مهيأ على الخادم.")

        direct_ref = self._client.document(f"vip_links/{vip_id}")
        transaction = self._client.transaction()
        snapshot = direct_ref.get(transaction=transaction)
        if snapshot.exists:
            data = snapshot.to_dict() or {}
            used = int(data.get("used_count", 0))
            maximum = int(data.get("max_accounts", 0))
            if used >= maximum:
                raise QuotaExceeded("انتهى رصيد هذه الباقة أثناء التنفيذ. لم يُخصم أي رصيد إضافي.")
            transaction.update(direct_ref, {"used_count": used + 1, "last_used_at": int(time.time() * 1000)})
            transaction.commit()
            return

        mirror_ref = self._client.document("/".join(STATE_DOC))
        transaction = self._client.transaction()
        mirror_snapshot = mirror_ref.get(transaction=transaction)
        if not mirror_snapshot.exists:
            raise QuotaExceeded("لم يتم العثور على بيانات رابط VIP في قاعدة البيانات.")
        state = mirror_snapshot.to_dict() or {}
        links = state.get("vip_links", []) or []
        found = False
        updated = []
        for item in links:
            if item.get("id") == vip_id:
                used = int(item.get("used_count", 0))
                maximum = int(item.get("max_accounts", 0))
                if used >= maximum:
                    raise QuotaExceeded("انتهى رصيد هذه الباقة أثناء التنفيذ. لم يُخصم أي رصيد إضافي.")
                item = {**item, "used_count": used + 1, "last_used_at": int(time.time() * 1000)}
                found = True
            updated.append(item)
        if not found:
            raise QuotaExceeded("لم يتم العثور على رابط VIP المطلوب.")
        transaction.set(mirror_ref, {"vip_links": updated, "updated_at": int(time.time() * 1000)}, merge=True)
        transaction.commit()

    # ------------------------------------------------------------- curriculum
    def _load_local_curriculum(self, subject: str, kind: str) -> Any | None:
        candidates = [
            LOCAL_CURRICULUM_DIR / subject / f"{kind}.json",
            LOCAL_CURRICULUM_DIR / f"{subject}_{kind}.json",
        ]
        folder = LOCAL_CURRICULUM_DIR / subject / kind
        if folder.is_dir():
            candidates.extend(sorted(folder.glob("*.json"), reverse=True))

        for path in candidates:
            if path.is_file():
                parsed = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(parsed, dict) and "entries" in parsed:
                    return parsed["entries"]
                return parsed
        return None

    def _download_blob_text(self, path: str) -> str:
        self._initialize()
        if self._bucket is None:
            raise CurriculumMissing("Firebase Storage غير مهيأ على الخادم — تعذّر جلب ملفات المنهج.")
        try:
            blob = self._bucket.blob(path)
            return blob.download_as_text(encoding="utf-8")
        except Exception as exc:
            raise CurriculumMissing(f"تعذّر تنزيل ملف المنهج من التخزين ({path}).") from exc

    def _download_url_text(self, url: str) -> str:
        try:
            import httpx

            response = httpx.get(url, timeout=25, follow_redirects=True)
            response.raise_for_status()
            return response.text
        except Exception as exc:
            raise CurriculumMissing("تعذّر تنزيل ملف المنهج من رابط التخزين المرفق.") from exc

    def _curriculum_records(self, subject: str) -> list[dict[str, Any]]:
        files = self._state().get("lesson_files", []) or []
        records = [item for item in files if item.get("subject") == subject]
        if records:
            return records
        try:
            docs = self._client.collection("lesson_files").where("subject", "==", subject).stream(timeout=12)
            return [doc.to_dict() for doc in docs]
        except Exception:
            return []

    def get_curriculum_document(self, subject: str, kind: str) -> Any:
        """Returns the parsed lessons/exams payload from local disk or Firestore."""
        local_data = self._load_local_curriculum(subject, kind)
        if local_data is not None:
            return local_data

        last_error: Exception | None = None
        for record in self._curriculum_records(subject):
            if record.get("type") != kind:
                continue
            raw = record.get("json") or record.get("content")
            if isinstance(raw, str) and raw.strip():
                try:
                    parsed = json.loads(raw)
                except json.JSONDecodeError:
                    last_error = CurriculumMissing("ملف المنهج المرفوع ليس JSON صالحاً.")
                    continue
                if isinstance(parsed, dict) and parsed.get("storage_url"):
                    try:
                        return json.loads(self._download_url_text(parsed["storage_url"]))
                    except Exception as exc:
                        last_error = exc
                        continue
                if isinstance(parsed, dict) and "entries" in parsed:
                    return parsed["entries"]
                return parsed
            storage_url = record.get("storage_url")
            if storage_url:
                try:
                    return json.loads(self._download_url_text(storage_url))
                except Exception as exc:
                    last_error = exc
                    continue
            storage_path = record.get("storage_path")
            if storage_path:
                try:
                    return json.loads(self._download_blob_text(storage_path))
                except Exception as exc:
                    last_error = exc
                    continue

        label = "الدروس والمراجعات" if kind == "lessons" else "الامتحانات"
        if last_error:
            raise CurriculumMissing(f"تعذّر قراءة ملف {label} لهذه المادة: {last_error}")
        raise CurriculumMissing(
            f"ملف {label} لهذه المادة غير مرفوع بعد. ارفعه من لوحة الإدارة أو ضعه في backend/curriculum_json/{subject}/{kind}.json."
        )


service = FirebaseService()