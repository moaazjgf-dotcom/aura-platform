"""
أورا | AURA — FastAPI backend.
"""

from __future__ import annotations

import asyncio
import json
import os
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

try:
    from firebase_admin_service import FirestoreConfigService
except Exception:
    FirestoreConfigService = None  # type: ignore[assignment]

from silent_solver_worker import (
    ExecutionError,
    LoginFailure,
    SilentSolverWorker,
    WorkerUnavailable,
)

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
CURRICULUM_DIR = BASE_DIR / "curriculum_json"
CURRICULUM_DIR.mkdir(parents=True, exist_ok=True)

GRADES = {"grade1", "grade2"}
SYSTEMS = {"ar", "lang"}
SUBJECTS = {"python", "javascript", "finance"}

CURRICULUM_SLOTS: list[dict[str, str]] = [
    {"slot_key": "python_lessons", "track": "python_grade2", "kind": "lessons", "file": "python_lessons.json", "label": "ملف دروس البايثون"},
    {"slot_key": "python_exams", "track": "python_grade2", "kind": "exams", "file": "python_exams.json", "label": "ملف امتحانات البايثون"},
    {"slot_key": "javascript_lessons", "track": "javascript_grade2", "kind": "lessons", "file": "javascript_lessons.json", "label": "ملف دروس الجافا سكريبت"},
    {"slot_key": "javascript_exams", "track": "javascript_grade2", "kind": "exams", "file": "javascript_exams.json", "label": "ملف امتحانات الجافا سكريبت"},
    {"slot_key": "finance_lessons", "track": "finance_grade2", "kind": "lessons", "file": "finance_lessons.json", "label": "ملف دروس الثقافة المالية"},
    {"slot_key": "finance_exams", "track": "finance_grade2", "kind": "exams", "file": "finance_exams.json", "label": "ملف امتحانات الثقافة المالية"},
    {"slot_key": "grade1_javascript_lessons", "track": "javascript_grade1", "kind": "lessons", "file": "grade1_javascript_lessons.json", "label": "ملف دروس جافا سكريبت — الأول الثانوي"},
    {"slot_key": "grade1_javascript_exams", "track": "javascript_grade1", "kind": "exams", "file": "grade1_javascript_exams.json", "label": "ملف امتحانات جافا سكريبت — الأول الثانوي"},
]

app = FastAPI(title="AURA Backend", version="1.0.0", docs_url="/docs", redoc_url=None)

_origins = os.getenv("AURA_CORS_ORIGINS", "*")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if _origins.strip() == "*" else [item.strip() for item in _origins.split(",") if item.strip()],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

_firestore = FirestoreConfigService() if FirestoreConfigService else None


def _env(name: str, default: str = "") -> str:
    return (os.getenv(name, default) or default).strip()


def _track_key(grade: str, subject: str) -> str:
    if grade == "grade1":
        return "javascript_grade1"
    if subject == "python":
        return "python_grade2"
    if subject == "finance":
        return "finance_grade2"
    return "javascript_grade2"


def build_endpoint_config(
    grade: str,
    subject: str,
    step_delay_seconds: float,
    incoming: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Maps dashboard or .env URLs into the exact keys SilentSolverWorker expects."""
    raw = dict(incoming or {})
    step_delay_ms = int(round(float(step_delay_seconds) * 1000))
    track = _track_key(grade, subject)

    if track == "javascript_grade1":
        login_url = str(raw.get("grade1_javascript_login_url") or raw.get("programming_login_url") or _env("GRADE1_JAVASCRIPT_LOGIN_URL")).strip()
        api_base = str(raw.get("grade1_javascript_api_base") or raw.get("programming_api_base") or _env("GRADE1_JAVASCRIPT_API_BASE")).strip()
    elif track == "python_grade2":
        login_url = str(raw.get("programming_login_url") or raw.get("python_login_url") or _env("PYTHON_LOGIN_URL")).strip()
        api_base = str(raw.get("programming_api_base") or raw.get("python_api_base") or _env("PYTHON_API_BASE")).strip()
    elif track == "finance_grade2":
        login_url = str(raw.get("finance_login_url") or _env("FINANCE_LOGIN_URL")).strip()
        api_base = str(raw.get("finance_api_base") or _env("FINANCE_API_BASE")).strip()
    else:
        login_url = str(raw.get("js_grade2_login_url") or raw.get("programming_login_url") or _env("JAVASCRIPT_LOGIN_URL")).strip()
        api_base = str(raw.get("js_grade2_api_base") or raw.get("programming_api_base") or _env("JAVASCRIPT_API_BASE")).strip()

    is_finance = subject == "finance"
    return {
        "programming_login_url": "" if is_finance else login_url,
        "programming_api_base": "" if is_finance else api_base,
        "finance_login_url": login_url if is_finance else "",
        "finance_api_base": api_base if is_finance else "",
        "step_delay_ms": step_delay_ms,
        "track": track,
    }


def _read_json(path: Path) -> dict[str, Any] | list[Any] | None:
    if not path.exists():
        return None
    try:
        with path.open("r", encoding="utf-8") as handle:
            return json.load(handle)
    except Exception:
        return None


def _read_curriculum_slot(subject: str, kind: str, grade: str = "grade2") -> dict[str, Any] | list[Any] | None:
    candidates: list[Path] = []
    if grade == "grade1" and subject == "javascript":
        candidates.append(CURRICULUM_DIR / f"grade1_javascript_{kind}.json")
    candidates.extend([
        CURRICULUM_DIR / f"{subject}_{kind}.json",
        CURRICULUM_DIR / subject / f"{kind}.json",
    ])
    for candidate in candidates:
        data = _read_json(candidate)
        if data is not None:
            return data
    return None


def load_curriculum(grade: str, subject: str) -> dict[str, Any]:
    """Reads directly from backend/curriculum_json/ (flat or subfolder) preserving root keys."""
    lessons = _read_curriculum_slot(subject, "lessons", grade)
    exams = _read_curriculum_slot(subject, "exams", grade)

    def _normalize(payload: Any) -> dict[str, Any]:
        if isinstance(payload, dict):
            return payload
        if isinstance(payload, list):
            return {str(index + 1): item for index, item in enumerate(payload)}
        return {}

    return {"lessons": _normalize(lessons), "exams": _normalize(exams)}


def _count(payload: Any) -> int:
    if isinstance(payload, dict):
        for key in ("chapters", "unit_exams", "exams", "lessons", "levels", "items", "data"):
            if isinstance(payload.get(key), (dict, list)):
                return len(payload[key])
        return len(payload)
    if isinstance(payload, list):
        return len(payload)
    return 0


class SyncRequest(BaseModel):
    grade: str = "grade2"
    system: str = "ar"
    subject: str = "javascript"
    credentials: dict[str, str] = Field(default_factory=dict)
    endpoint_config: dict[str, Any] | None = None
    login_start_delay_seconds: float | None = None
    step_delay_seconds: float | None = None
    timeout_seconds: int | None = None


@app.get("/api/health")
async def health() -> JSONResponse:
    started = time.time()
    return JSONResponse(
        {
            "ok": True,
            "status": "healthy",
            "service": "aura-backend",
            "latency_ms": int((time.time() - started) * 1000),
            "time": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "firebase": bool(_firestore and _firestore.is_ready),
            "curriculum_dir": str(CURRICULUM_DIR),
        }
    )


@app.get("/api/config")
async def public_config() -> JSONResponse:
    remote: dict[str, Any] = {}
    if _firestore and _firestore.is_ready:
        try:
            remote = await asyncio.to_thread(_firestore.read_platform_config)
        except Exception:
            remote = {}

    return JSONResponse(
        {
            "ok": True,
            "source": "firestore" if remote else "environment",
            "config": remote,
            "defaults": {
                "login_start_delay_seconds": float(_env("LOGIN_START_DELAY_SECONDS", "5") or 5),
                "step_delay_seconds": float(_env("STEP_DELAY_SECONDS", "0.6") or 0.6),
                "timeout_seconds": int(_env("WORKER_TIMEOUT_SECONDS", "600") or 600),
            },
            "tracks": {
                "python_grade2": {"login_url": _env("PYTHON_LOGIN_URL"), "api_base": _env("PYTHON_API_BASE")},
                "javascript_grade2": {"login_url": _env("JAVASCRIPT_LOGIN_URL"), "api_base": _env("JAVASCRIPT_API_BASE")},
                "javascript_grade1": {"login_url": _env("GRADE1_JAVASCRIPT_LOGIN_URL"), "api_base": _env("GRADE1_JAVASCRIPT_API_BASE")},
                "finance_grade2": {"login_url": _env("FINANCE_LOGIN_URL"), "api_base": _env("FINANCE_API_BASE")},
            },
        }
    )


def _clean_arabic(text: str) -> str:
    if not any(ch in text for ch in ("?", "?", "?", "?")):
        return text
    buf = bytearray()
    out: list[str] = []
    for ch in text:
        if ord(ch) <= 0xFF:
            buf.append(ord(ch))
        else:
            try:
                buf.extend(ch.encode("cp1252"))
            except UnicodeEncodeError:
                if buf:
                    out.append(buf.decode("utf-8", errors="replace"))
                    buf.clear()
                out.append(ch)
    if buf:
        out.append(buf.decode("utf-8", errors="replace"))
    return "".join(out)


def _sse(event: str, payload: dict[str, Any]) -> str:
    body = dict(payload)
    body.setdefault("type", event)
    return f"event: {event}\ndata: {json.dumps(body, ensure_ascii=False)}\n\n"


@app.post("/api/sync/stream")
async def sync_stream(payload: SyncRequest, request: Request) -> StreamingResponse:
    grade = payload.grade if payload.grade in GRADES else "grade2"
    subject = payload.subject if payload.subject in SUBJECTS else "javascript"
    system = payload.system if payload.system in SYSTEMS else "ar"

    if grade == "grade1" and subject != "javascript":
        raise HTTPException(status_code=400, detail="الصف الأول الثانوي يدعم مسار الجافا سكريبت فقط")

    step_delay_seconds = float(
        payload.step_delay_seconds
        if payload.step_delay_seconds is not None
        else _env("STEP_DELAY_SECONDS", "0.6") or 0.6
    )
    login_start_delay_seconds = float(
        payload.login_start_delay_seconds
        if payload.login_start_delay_seconds is not None
        else _env("LOGIN_START_DELAY_SECONDS", "5") or 5
    )
    timeout_seconds = int(payload.timeout_seconds or _env("WORKER_TIMEOUT_SECONDS", "600") or 600)

    endpoint_config = build_endpoint_config(grade, subject, step_delay_seconds, payload.endpoint_config)

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[dict[str, Any] | None] = asyncio.Queue()

    def emit(message: str, tone: str = "info") -> None:
        loop.call_soon_threadsafe(queue.put_nowait, {"event": "line", "text": _clean_arabic(str(message)), "tone": tone})

    async def generator():
        started = time.time()
        yield _sse("start", {"grade": grade, "system": system, "subject": subject})
        emit("جاري الاتصال بالمنصة وتأمين الجلسة...", "info")

        if login_start_delay_seconds > 0:
            emit(f"جاري تجهيز الجلسة... سيبدأ تسجيل الدخول خلال {int(login_start_delay_seconds)} ثوانٍ", "info")
            remaining = int(login_start_delay_seconds)
            while remaining > 0:
                if await request.is_disconnected():
                    return
                yield _sse("countdown", {"seconds": remaining})
                await asyncio.sleep(1)
                remaining -= 1
            yield _sse("countdown", {"seconds": 0})

        def curriculum_loader() -> dict[str, Any]:
            return load_curriculum(grade, subject)

        worker = SilentSolverWorker(
            subject=subject,
            endpoint_config=endpoint_config,
            emit=emit,
            timeout_seconds=timeout_seconds,
        )

        task = asyncio.create_task(asyncio.to_thread(worker.run, dict(payload.credentials or {}), curriculum_loader))

        while True:
            if await request.is_disconnected():
                task.cancel()
                return
            try:
                item = await asyncio.wait_for(queue.get(), timeout=0.25)
            except asyncio.TimeoutError:
                if task.done():
                    break
                continue
            if item is None:
                break
            yield _sse(item.pop("event", "line"), item)
            if task.done():
                break

        try:
            result = await task
        except LoginFailure:
            yield _sse("line", {"text": "فشل تسجيل الدخول: تأكد من صحة كود الطالب أو كلمة السر ✕", "tone": "error"})
            yield _sse("failed", {"reason": "login"})
            return
        except (ExecutionError, WorkerUnavailable) as error:
            yield _sse("line", {"text": f"تعذّر إكمال التنفيذ: {error} ✕", "tone": "error"})
            yield _sse("failed", {"reason": "execution"})
            return
        except asyncio.CancelledError:
            return
        except Exception as error:
            yield _sse("line", {"text": f"حدث خطأ غير متوقع: {error} ✕", "tone": "error"})
            yield _sse("failed", {"reason": "unknown"})
            return

        while not queue.empty():
            item = queue.get_nowait()
            if item is None:
                continue
            yield _sse(item.pop("event", "line"), item)

        duration = max(1, int(time.time() - started))
        yield _sse(
            "done",
            {
                "lessons": int(result.get("lessons", 0)),
                "exams": int(result.get("exams", 0)),
                "duration_seconds": int(result.get("duration_seconds", duration)),
            },
        )

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "Connection": "keep-alive", "X-Accel-Buffering": "no"},
    )


@app.get("/api/curriculum/status")
async def curriculum_status() -> JSONResponse:
    slots: list[dict[str, Any]] = []
    for slot in CURRICULUM_SLOTS:
        path = CURRICULUM_DIR / slot["file"]
        payload = _read_json(path)
        count = _count(payload)
        slots.append(
            {
                "slotKey": slot["slot_key"],
                "trackKey": slot["track"],
                "kind": slot["kind"],
                "label": slot["label"],
                "fileName": slot["file"],
                "exists": path.exists(),
                "sizeBytes": path.stat().st_size if path.exists() else 0,
                "itemCount": count,
                "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(path.stat().st_mtime)) if path.exists() else None,
            }
        )
    return JSONResponse({"ok": True, "slots": slots, "totalFiles": sum(1 for s in slots if s["exists"])})


def _slot_definition(slot_key: str) -> dict[str, str]:
    for slot in CURRICULUM_SLOTS:
        if slot["slot_key"] == slot_key:
            return slot
    raise HTTPException(status_code=404, detail="خانة الملف غير معروفة")


@app.post("/api/curriculum/upload/{slot_key}")
async def curriculum_upload(slot_key: str, request: Request, file: UploadFile | None = File(default=None)) -> JSONResponse:
    slot = _slot_definition(slot_key)
    path = CURRICULUM_DIR / slot["file"]

    if file is not None:
        raw = (await file.read()).decode("utf-8")
    else:
        body = await request.json()
        if isinstance(body, dict) and "content" in body:
            raw = json.dumps(body["content"], ensure_ascii=False)
        elif isinstance(body, dict) and "raw" in body:
            raw = str(body["raw"])
        else:
            raw = json.dumps(body, ensure_ascii=False)

    try:
        parsed = json.loads(raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"الملف ليس بصيغة JSON صالحة: {exc}") from exc

    path.write_text(json.dumps(parsed, ensure_ascii=False, indent=2), encoding="utf-8")
    count = _count(parsed)

    return JSONResponse(
        {
            "ok": True,
            "slot": {
                "slotKey": slot["slot_key"],
                "trackKey": slot["track"],
                "kind": slot["kind"],
                "label": slot["label"],
                "fileName": slot["file"],
                "exists": True,
                "sizeBytes": path.stat().st_size,
                "itemCount": count,
                "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
            },
        }
    )


@app.delete("/api/curriculum/upload/{slot_key}")
async def curriculum_delete(slot_key: str) -> JSONResponse:
    slot = _slot_definition(slot_key)
    path = CURRICULUM_DIR / slot["file"]
    if path.exists():
        path.unlink()
    return JSONResponse({"ok": True, "slotKey": slot_key})


@app.on_event("startup")
async def on_startup() -> None:
    if _firestore and not _firestore.is_ready:
        _firestore.log_unavailable()


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=_env("AURA_HOST", "0.0.0.0"),
        port=int(_env("AURA_PORT", "8000") or 8000),
        reload=False,
    )
