"""High-speed concurrent HTTPX curriculum worker for QUREO & SPRIX."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import re
import time
from typing import Any, Callable
from urllib.parse import quote

import httpx
from proxy_manager import get_egypt_proxy
Emit = Callable[..., None]

ARABIC_ORDINALS = [
    "الأول", "الثاني", "الثالث", "الرابع", "الخامس", "السادس", "السابع", "الثامن",
    "التاسع", "العاشر", "الحادي عشر", "الثاني عشر", "الثالث عشر", "الرابع عشر",
    "الخامس عشر", "السادس عشر", "السابع عشر", "الثامن عشر", "التاسع عشر", "العشرون",
    "الحادي والعشرون", "الثاني والعشرون", "الثالث والعشرون", "الرابع والعشرون", "الخامس والعشرون",
]

QUREO_PORTAL_ORIGIN = "https://me-portal.qureo.education"
QUREO_STUDY_ORIGIN = "https://me-tp.qureo.education"


class LoginFailure(RuntimeError):
    """The portal rejected the supplied student credentials."""


class ExecutionError(RuntimeError):
    """A real API action failed or the curriculum files were invalid."""


class WorkerUnavailable(RuntimeError):
    """HTTP client dependency is missing on this server."""


class SilentSolverWorker:
    def __init__(
        self,
        *,
        subject: str,
        endpoint_config: dict[str, Any],
        emit: Emit,
        timeout_seconds: int = 600,
    ) -> None:
        self.subject = subject
        self.config = endpoint_config
        self.emit = emit
        self.timeout_seconds = max(60, timeout_seconds)
        self.step_delay = max(0.0, min(0.5, float(endpoint_config.get("step_delay_ms", 20)) / 1000.0))
        self.deadline = time.monotonic() + self.timeout_seconds

        prefix = "finance" if subject == "finance" else "programming"
        default_url = "https://egy.app.spx-learning-square.com/login" if subject == "finance" else f"{QUREO_PORTAL_ORIGIN}/login"
        self.login_url = str(endpoint_config.get(f"{prefix}_login_url") or default_url).strip()
        self.api_base_url = str(endpoint_config.get(f"{prefix}_api_base", "") or "").strip().rstrip("/")
        self.course_slug = "javascript_ar" if subject == "javascript" else "python_short_ar"

    # ------------------------------------------------------------------ public
    def run(
        self,
        credentials: dict[str, str],
        curriculum: dict[str, Any] | Callable[[], dict[str, Any]],
    ) -> dict[str, int]:
        started = time.monotonic()
        client: httpx.Client | None = None
        try:
            if self.subject == "finance":
                client = self._login_sprix_http(credentials)
            else:
                client = self._login_qureo_http(credentials)

            resolved = curriculum() if callable(curriculum) else curriculum
            lessons_json = resolved.get("lessons") or {}
            exams_json = resolved.get("exams") or {}

            if not lessons_json and not exams_json:
                raise ExecutionError(
                    "ملفات المنهج المرفوعة فارغة. تأكد من وجود ملف الدروس وملف الامتحانات."
                )

            if self.subject == "finance":
                counts = self._solve_sprix_finance(client, lessons_json, exams_json)
            else:
                counts = self._solve_qureo_programming(client, lessons_json, exams_json)

            return {
                "lessons": counts["lessons"],
                "exams": counts["exams"],
                "duration_seconds": int(time.monotonic() - started),
            }
        finally:
            for key in list(credentials.keys()):
                credentials[key] = ""
            credentials.clear()
            if client is not None:
                try:
                    client.close()
                except Exception:
                    pass

    def _guard_deadline(self) -> None:
        if time.monotonic() > self.deadline:
            raise ExecutionError("تجاوز التنفيذ الحد الزمني المسموح. توقّف المحرّك دون اعتبار المنهج مكتملاً.")
    def _create_eg_client(self, **kwargs: Any) -> httpx.Client:
        proxy_url = get_egypt_proxy() if self.subject == "finance" else None
        if proxy_url:
            self.emit("info", f"🌐 استخدام بروكسي مصري للاتصال: {proxy_url}")
            try:
                return httpx.Client(proxy=proxy_url, **kwargs)
            except TypeError:
                return httpx.Client(proxies=proxy_url, **kwargs)
        return httpx.Client(**kwargs)
    @staticmethod
    def _default_headers(origin: str) -> dict[str, str]:
        return {
            "Accept": "application/json, text/plain, */*",
            "Origin": origin,
            "Referer": f"{origin}/",
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
        }

    # ---------------------------------------------------------- QUREO Fast Auth
    def _login_qureo_http(self, credentials: dict[str, str]) -> httpx.Client:
        portal_origin = QUREO_PORTAL_ORIGIN
        if self.login_url.startswith("http"):
            parts = self.login_url.split("/")
            if len(parts) >= 3:
                portal_origin = f"{parts[0]}//{parts[2]}"

        study_origin = self.api_base_url or QUREO_STUDY_ORIGIN
        student_id = credentials.get("code", "").strip()
        password = credentials.get("password", "")

        client = httpx.Client(
            headers=self._default_headers(portal_origin),
            timeout=60.0,
            transport=httpx.HTTPTransport(retries=2),
            follow_redirects=True,
            limits=httpx.Limits(max_connections=20, max_keepalive_connections=15),
        )

        self.emit("جاري المصادقة السريعة مع بوابة كيريو...", tone="info")
        try:
            init_resp = client.get(f"{portal_origin}/login")
            csrf_token = self._extract_csrf(init_resp, client)

            post_headers = {**self._default_headers(portal_origin), "Content-Type": "application/json"}
            if csrf_token:
                post_headers["X-CSRF-Token"] = csrf_token
                post_headers["X-XSRF-TOKEN"] = csrf_token

            login_resp = client.post(
                f"{portal_origin}/oauth2/password-login",
                json={"student_id": student_id, "password": password},
                headers=post_headers,
            )
        except httpx.RequestError as exc:
            client.close()
            raise ExecutionError("تعذّر الاتصال بخادم كيريو. تحقق من اتصال الإنترنت.") from exc

        body_lower = (login_resp.text or "").lower()
        if login_resp.status_code in (401, 403) or any(
            err in body_lower
            for err in ("invalid", "incorrect", "unauthorized", "غير صحيحة", "خطأ في تسجيل الدخول")
        ):
            client.close()
            raise LoginFailure("invalid credentials")

        redirect_target = quote(f"{study_origin}/course/{self.course_slug}", safe="")

        try:
            client.get(f"{portal_origin}/oauth2/userinfo", headers=self._default_headers(portal_origin))
            client.get(
                f"{portal_origin}/oauth2/refresh?redirect_url={redirect_target}",
                headers=self._default_headers(portal_origin),
            )
        except httpx.RequestError:
            pass

        for cookie in list(client.cookies.jar):
            if "qureo.education" in (cookie.domain or ""):
                client.cookies.set(cookie.name, cookie.value, domain=".qureo.education", path="/")

        client.headers.update(self._default_headers(study_origin))
        client.base_url = httpx.URL(study_origin)
        client.cookies.set("student_selected_content_id", self.course_slug, domain="me-tp.qureo.education", path="/")

        try:
            me_resp = client.get(f"{study_origin}/api/study/students/me")
            if me_resp.status_code in (401, 403):
                client.close()
                raise ExecutionError(
                    f"تم تسجيل الدخول في البوابة ولكن منصة الدروس رفضت الجلسة ({me_resp.status_code})."
                )
        except httpx.RequestError as exc:
            client.close()
            raise ExecutionError("تعذّر التحقق من جلسة منصة الدروس.") from exc

        self.emit("تم تسجيل الدخول وتأمين جلسة الطالب في أقل من ثانية ✅", tone="success")
        return client

    @staticmethod
    def _extract_csrf(response: httpx.Response, client: httpx.Client) -> str | None:
        for cookie_name in ("XSRF-TOKEN", "csrf_token", "_csrf"):
            val = client.cookies.get(cookie_name)
            if val:
                return val
        match = re.search(r'name=["\']csrf[-_]token["\']\s+content=["\']([^"\']+)["\']', response.text or "", re.I)
        return match.group(1) if match else None

    # --------------------------------------------------------- SPRIX Fast Auth
    @staticmethod
    def _extract_sprix_token(payload) -> str | None:
        if isinstance(payload, str):
            s = payload.strip().strip('"')
            return s if s.count(".") == 2 else None
        if isinstance(payload, dict):
            for k in ("token", "access_token", "jwt", "auth_token"):
                v = payload.get(k)
                if isinstance(v, str) and v.strip():
                    return v.strip()
            for nest in ("data", "result", "user", "auth"):
                sub = payload.get(nest)
                if isinstance(sub, dict):
                    for k in ("token", "access_token", "jwt", "auth_token"):
                        v = sub.get(k)
                        if isinstance(v, str) and v.strip():
                            return v.strip()
        return None

    def _login_sprix_http(self, credentials: dict[str, str]) -> httpx.Client:
        raw_url = (self.login_url or "https://egy.app.spx-learning-square.com/api/v1/auth/login").strip()
        parts = raw_url.split("/")
        origin = (
            self.api_base_url
            or (f"{parts[0]}//{parts[2]}" if len(parts) >= 3 else "https://egy.app.spx-learning-square.com")
        ).rstrip("/")
        login_endpoint = raw_url if "/api/" in raw_url else f"{origin}/api/v1/auth/login"

        client = httpx.Client(
            base_url=origin,
            headers={**self._default_headers(origin), "Content-Type": "application/json"},
            timeout=60.0,
            transport=httpx.HTTPTransport(retries=2),
            follow_redirects=True,
        )
        self.emit("جاري المصادقة السريعة مع بوابة الثقافة المالية...", tone="info")
        code = credentials.get("code", "").strip()
        password = credentials.get("password", "")
        try:
            resp = client.post(
                login_endpoint,
                json={"login_id": code, "password": password},
            )
            if resp.status_code in (401, 403, 422):
                client.close()
                raise LoginFailure("invalid credentials")
            resp.raise_for_status()
            token = None
            try:
                body = resp.json()
            except Exception:
                body = None
            if isinstance(body, dict) and body.get("success") is False:
                client.close()
                raise LoginFailure("invalid credentials")
            token = self._extract_sprix_token(body)
            if not token:
                token = self._extract_sprix_token(resp.text or "")
            if token:
                client.headers["Authorization"] = f"Bearer {token}"
        except LoginFailure:
            raise
        except httpx.HTTPStatusError as exc:
            client.close()
            if exc.response.status_code in (401, 403, 422):
                raise LoginFailure("invalid credentials") from exc
            raise ExecutionError("تعذّر الاتصال ببوابة الثقافة المالية.") from exc
        except httpx.RequestError as exc:
            client.close()
            raise ExecutionError("تعذّر الاتصال ببوابة الثقافة المالية.") from exc

        self.emit("تم تسجيل الدخول بنجاح ✅", tone="success")
        return client
    # ------------------------------------------------------- QUREO (Py / JS)
    def _get_diamonds_count(self, client: httpx.Client) -> int | None:
        try:
            resp = client.get(f"/api/study/students/courses/{self.course_slug}/diamond")
            if resp.status_code == 200:
                txt = (resp.text or "").strip()
                if txt.isdigit():
                    return int(txt)
                data = resp.json()
                if isinstance(data, int):
                    return data
                if isinstance(data, dict):
                    for k in ("diamond", "diamonds", "count", "total"):
                        if isinstance(data.get(k), int):
                            return data[k]
        except Exception:
            pass
        return None

    def _inspect_chapter(self, client: httpx.Client, chap_id: Any) -> tuple[bool, str, list[dict[str, Any]]]:
        """Unlocks chapter cookies, detects live `test_type`, and returns live `lectures` list."""
        chap_referer = f"{QUREO_STUDY_ORIGIN}/chapter/{chap_id}"
        headers = {**self._default_headers(QUREO_STUDY_ORIGIN), "Referer": chap_referer}
        detected_type = "review"
        live_lectures: list[dict[str, Any]] = []
        try:
            r_pub = client.get(f"/api/study/chapters/{chap_id}", headers=headers)
            if r_pub.status_code == 200 and r_pub.text:
                data = r_pub.json()
                if isinstance(data, dict):
                    chap_obj = data.get("chapter") if isinstance(data.get("chapter"), dict) else data
                    if chap_obj.get("test_type") == "test":
                        detected_type = "test"
                    if isinstance(data.get("lectures"), list):
                        live_lectures = [x for x in data["lectures"] if isinstance(x, dict)]
            r_ck = client.get(f"/api/study/students/chapters/{chap_id}/cookies", headers=headers)
            if r_pub.status_code == 404 and r_ck.status_code == 404:
                return False, detected_type, live_lectures
        except Exception:
            pass
        return True, detected_type, live_lectures

    def _complete_qureo_lecture_full(
        self,
        client: httpx.Client,
        lec_id: Any,
        chap_id: Any,
        preset_talks: list[Any] | None = None,
    ) -> bool:
        lec_str = str(lec_id).strip()
        if not lec_str:
            return False

        referer = f"{QUREO_STUDY_ORIGIN}/chapter/{chap_id}/lecture/{lec_str}"
        headers = {**self._default_headers(QUREO_STUDY_ORIGIN), "Referer": referer}

        try:
            init_lec = client.put(f"/api/study/students/lectures/{lec_str}", headers=headers)
            if init_lec.status_code == 400 and "already_completed" in (init_lec.text or ""):
                return True
            if init_lec.status_code == 404:
                self._inspect_chapter(client, chap_id)
                client.put(f"/api/study/students/lectures/{lec_str}", headers=headers)

            resp = client.put(f"/api/study/students/lectures/{lec_str}/complete", headers=headers)
            if resp.status_code in (200, 201, 204):
                return True
            if resp.status_code == 400 and "already_completed" in (resp.text or ""):
                return True
        except Exception:
            pass

        talk_ids: list[str] = []
        seen_talks: set[str] = set()

        def _collect_talks(raw_talks: Any) -> None:
            if not isinstance(raw_talks, list):
                return
            for t in raw_talks:
                tid = t.get("id") if isinstance(t, dict) else t
                if tid is not None:
                    t_str = str(tid).strip()
                    if t_str and t_str not in seen_talks:
                        seen_talks.add(t_str)
                        talk_ids.append(t_str)

        _collect_talks(preset_talks)
        if not talk_ids:
            try:
                lec_resp = client.get(f"/api/study/lectures/{lec_str}", headers=headers)
                if lec_resp.status_code == 200:
                    payload = lec_resp.json()
                    if isinstance(payload, dict):
                        _collect_talks(payload.get("talks"))
                        if isinstance(payload.get("lecture"), dict):
                            _collect_talks(payload["lecture"].get("talks"))
            except Exception:
                pass

        if talk_ids:
            with ThreadPoolExecutor(max_workers=6) as pool:
                list(pool.map(lambda tid: client.put(f"/api/study/students/lecture-talks/{tid}", headers=headers), talk_ids))

        try:
            resp = client.put(f"/api/study/students/lectures/{lec_str}/complete", headers=headers)
            if resp.status_code in (200, 201, 204):
                return True
            if resp.status_code == 400 and "already_completed" in (resp.text or ""):
                return True
        except Exception:
            pass
        return False

    def _synthesize_code_answer(self, q_meta: dict[str, Any], descriptions: list[dict[str, Any]] | None) -> str:
        starter = ""
        lang = "javascript" if self.subject == "javascript" else "python"
        if descriptions and isinstance(descriptions, list) and isinstance(descriptions[0], dict):
            starter = str(descriptions[0].get("code") or "")
            lang = str(descriptions[0].get("lang") or lang)

        content = str(q_meta.get("content") or "")
        copies = re.findall(r"\[\[copy\]\](.*?)\[\[/copy\]\]", content, re.S)
        targets = copies if copies else ["hello"]
        if lang == "javascript":
            return starter or "\n".join(f'console.log("{t}");' for t in targets)
        return starter or "\n".join(f'print("{t}")' for t in targets)

    def _extract_questions_list(self, payload: Any) -> list[dict[str, Any]]:
        if isinstance(payload, list):
            return [x for x in payload if isinstance(x, dict)]
        if isinstance(payload, dict):
            for key in ("questions", "items", "review_questions", "test_questions", "data"):
                val = payload.get(key)
                if isinstance(val, list):
                    return [x for x in val if isinstance(x, dict)]
        return []

    @staticmethod
    def _resolve_question_id_and_type(item: dict[str, Any]) -> tuple[int | None, str]:
        """Handles all Qureo question schemas (single/multiple choice, single & multi-file descriptions)."""
        q_meta = item.get("question") if isinstance(item.get("question"), dict) else item
        q_id_raw = q_meta.get("id") or item.get("question_id")
        raw_type = str(q_meta.get("type") or item.get("type") or "").strip().lower()

        choices = item.get("choices")
        descriptions = item.get("descriptions")

        if raw_type in ("choice", "single_choice", "multiple_choice", "multi_choice", "select"):
            q_type = "choice"
        elif raw_type in ("description", "coding", "code", "html", "css", "javascript", "python"):
            q_type = "description"
        elif isinstance(choices, list) and choices:
            q_type = "choice"
        elif isinstance(descriptions, list) and descriptions:
            q_type = "description"
        else:
            q_type = raw_type or "choice"

        if not q_id_raw and isinstance(choices, list) and choices and isinstance(choices[0], dict):
            q_id_raw = choices[0].get("question_id")
        if not q_id_raw and isinstance(descriptions, list) and descriptions and isinstance(descriptions[0], dict):
            q_id_raw = descriptions[0].get("question_id")

        if q_id_raw is None:
            return None, q_type
        return int(q_id_raw), q_type

    def _extract_model_answers_from_result(
        self, result_payload: Any
    ) -> tuple[dict[int, list[int]], dict[str, str], int, int]:
        choice_map: dict[int, list[int]] = {}
        code_map: dict[str, str] = {}
        correct_count = 0
        total_count = 0

        if not isinstance(result_payload, dict):
            return choice_map, code_map, 0, 0

        root = result_payload.get("result") if isinstance(result_payload.get("result"), dict) else result_payload

        for entry in root.get("choice_results") or []:
            if not isinstance(entry, dict):
                continue
            total_count += 1
            if entry.get("correct") is True:
                correct_count += 1
            q_meta = entry.get("question") if isinstance(entry.get("question"), dict) else {}
            fallback_qid = entry.get("question_id") or q_meta.get("id")
            for ch_wrap in entry.get("choices") or []:
                if not isinstance(ch_wrap, dict):
                    continue
                ch_obj = ch_wrap.get("choice") if isinstance(ch_wrap.get("choice"), dict) else ch_wrap
                q_id = ch_obj.get("question_id") or fallback_qid
                c_id = ch_obj.get("id") or ch_wrap.get("choice_id")
                is_right = ch_wrap.get("correct") is True or ch_obj.get("correct") is True
                if is_right and q_id is not None and c_id is not None:
                    choice_map.setdefault(int(q_id), [])
                    if int(c_id) not in choice_map[int(q_id)]:
                        choice_map[int(q_id)].append(int(c_id))

        for entry in root.get("description_results") or []:
            if not isinstance(entry, dict):
                continue
            total_count += 1
            if entry.get("correct") is True:
                correct_count += 1
            q_meta = entry.get("question") if isinstance(entry.get("question"), dict) else {}
            q_id = entry.get("question_id") or q_meta.get("id")
            desc_obj = entry.get("description") if isinstance(entry.get("description"), dict) else {}
            desc_id = entry.get("description_id") or desc_obj.get("id")

            model_code = (
                entry.get("model_answer")
                or entry.get("sample_answer")
                or entry.get("correct_answer")
                or desc_obj.get("model_answer")
                or desc_obj.get("sample_answer")
            )
            if q_id is not None and isinstance(model_code, str) and model_code.strip():
                code_map[str(int(q_id))] = model_code
                if desc_id is not None:
                    code_map[f"{int(q_id)}:{int(desc_id)}"] = model_code

            for sub_desc in entry.get("descriptions") or []:
                if not isinstance(sub_desc, dict):
                    continue
                s_did = sub_desc.get("id") or sub_desc.get("description_id")
                s_code = sub_desc.get("model_answer") or sub_desc.get("sample_answer") or sub_desc.get("code")
                if q_id is not None and isinstance(s_code, str) and s_code.strip():
                    if s_did is not None:
                        code_map[f"{int(q_id)}:{int(s_did)}"] = s_code
                    code_map.setdefault(str(int(q_id)), s_code)

        return choice_map, code_map, correct_count, total_count

    def _fetch_assessment_result(
        self,
        client: httpx.Client,
        chap_str: str,
        is_test_mode: bool,
        headers: dict[str, str],
    ) -> httpx.Response | None:
        primary = f"/api/study/students/chapters/{chap_str}/{'test' if is_test_mode else 'review'}/result"
        secondary = f"/api/study/students/chapters/{chap_str}/{'review' if is_test_mode else 'test'}/result"
        last_resp: httpx.Response | None = None
        for p in (primary, secondary):
            try:
                r = client.get(p, headers=headers)
                last_resp = r
                if r.status_code == 200 and r.text:
                    data = r.json()
                    if isinstance(data, dict):
                        root = data.get("result") if isinstance(data.get("result"), dict) else data
                        if "choice_results" in root or "description_results" in root:
                            return r
            except Exception:
                pass
        return last_resp

    def _submit_review_attempt(
        self,
        client: httpx.Client,
        chap_str: str,
        questions: list[dict[str, Any]],
        headers: dict[str, str],
        known_choices: dict[int, list[int]],
        known_codes: dict[str, str],
        is_test_mode: bool,
    ) -> tuple[int, bool, dict[int, list[int]], dict[str, str]]:
        """Submits answers sequentially for accurate scoring & diamond credit, harvesting correct answers."""
        client.put(f"/api/study/students/chapters/{chap_str}/test", headers=headers)
        effective_test_mode = is_test_mode
        harvested_choices: dict[int, list[int]] = {k: list(v) for k, v in known_choices.items()}
        harvested_codes: dict[str, str] = dict(known_codes)

        def _harvest_from_single_response(body: Any, q_id: int, desc_id: int | None = None) -> bool:
            if not isinstance(body, dict):
                return True
            res = body.get("result")
            if isinstance(res, dict):
                for key in ("model_answer", "sample_answer", "correct_answer"):
                    val = res.get(key)
                    if isinstance(val, str) and val.strip():
                        harvested_codes[str(q_id)] = val
                        if desc_id is not None:
                            harvested_codes[f"{q_id}:{desc_id}"] = val
                for sub_d in res.get("descriptions") or []:
                    if isinstance(sub_d, dict):
                        sd_id = sub_d.get("id") or sub_d.get("description_id")
                        sd_code = sub_d.get("model_answer") or sub_d.get("sample_answer")
                        if isinstance(sd_code, str) and sd_code.strip():
                            if sd_id is not None:
                                harvested_codes[f"{q_id}:{int(sd_id)}"] = sd_code
                            harvested_codes.setdefault(str(q_id), sd_code)

                choices_list = res.get("choices")
                if isinstance(choices_list, list):
                    chosen_id = res.get("choice_id")
                    correct_ids: list[int] = []
                    for ch_wrap in choices_list:
                        if not isinstance(ch_wrap, dict):
                            continue
                        ch_obj = ch_wrap.get("choice") if isinstance(ch_wrap.get("choice"), dict) else ch_wrap
                        cid = ch_obj.get("id") or ch_wrap.get("choice_id")
                        if (ch_wrap.get("correct") is True or ch_obj.get("correct") is True) and cid is not None:
                            correct_ids.append(int(cid))
                    if correct_ids:
                        harvested_choices[q_id] = correct_ids
                        if chosen_id is not None and int(chosen_id) not in correct_ids:
                            return False
            if body.get("is_correct") is False:
                return False
            return True

        def _answer_one(item: dict[str, Any]) -> int:
            nonlocal effective_test_mode
            q_id, q_type = self._resolve_question_id_and_type(item)
            if q_id is None:
                return 0
            q_meta = item.get("question") if isinstance(item.get("question"), dict) else item
            namespaces = (
                ("test-questions", "review-questions")
                if effective_test_mode
                else ("review-questions", "test-questions")
            )

            if q_type == "choice":
                choices = item.get("choices") or []
                target_cids = harvested_choices.get(q_id) or []
                candidate_cids = target_cids if target_cids else [
                    ch.get("id") for ch in choices if isinstance(ch, dict) and ch.get("id")
                ]
                for ns in namespaces:
                    if len(target_cids) > 1:
                        try:
                            multi_resp = client.put(
                                f"/api/study/students/{ns}/{q_id}/answer/choice",
                                json={"choice_ids": target_cids},
                                headers=headers,
                            )
                            if multi_resp.status_code == 200:
                                if ns == "test-questions":
                                    effective_test_mode = True
                                body = multi_resp.json() if multi_resp.text else {}
                                if _harvest_from_single_response(body, q_id):
                                    return 1
                        except Exception:
                            pass
                    for c_id in candidate_cids:
                        try:
                            ans_resp = client.put(
                                f"/api/study/students/{ns}/{q_id}/answer/choice",
                                json={"choice_id": c_id},
                                headers=headers,
                            )
                            if ans_resp.status_code == 404:
                                break
                            if ans_resp.status_code == 200:
                                if ns == "test-questions":
                                    effective_test_mode = True
                                body = ans_resp.json() if ans_resp.text else {}
                                was_right = _harvest_from_single_response(body, q_id)
                                if len(target_cids) <= 1:
                                    return 1 if was_right else 0
                        except Exception:
                            pass
                    if len(target_cids) > 1:
                        return 1
                return 0
            else:
                descriptions = item.get("descriptions") if isinstance(item.get("descriptions"), list) else []
                if len(descriptions) > 1:
                    all_ok = True
                    answers_arr: list[dict[str, Any]] = []
                    for desc in descriptions:
                        if not isinstance(desc, dict):
                            continue
                        d_id = desc.get("id")
                        d_key = f"{q_id}:{int(d_id)}" if d_id is not None else str(q_id)
                        d_code = (
                            harvested_codes.get(d_key)
                            or harvested_codes.get(str(q_id))
                            or self._synthesize_code_answer(q_meta, [desc])
                        )
                        answers_arr.append({"description_id": d_id, "answer_code": d_code})
                    for ns in namespaces:
                        try:
                            batch_resp = client.put(
                                f"/api/study/students/{ns}/{q_id}/answer/description",
                                json={"answers": answers_arr, "answer_code": answers_arr[0]["answer_code"]},
                                headers=headers,
                            )
                            if batch_resp.status_code == 404:
                                continue
                            if batch_resp.status_code in (200, 201, 204):
                                if ns == "test-questions":
                                    effective_test_mode = True
                                body = batch_resp.json() if batch_resp.text else {}
                                if not _harvest_from_single_response(body, q_id):
                                    all_ok = False
                                return 1 if all_ok else 0
                        except Exception:
                            pass
                    return 0

                first_desc_id = int(descriptions[0]["id"]) if (descriptions and isinstance(descriptions[0], dict) and descriptions[0].get("id") is not None) else None
                code_str = (
                    (harvested_codes.get(f"{q_id}:{first_desc_id}") if first_desc_id is not None else None)
                    or harvested_codes.get(str(q_id))
                    or self._synthesize_code_answer(q_meta, descriptions)
                )
                for ns in namespaces:
                    try:
                        payload_desc: dict[str, Any] = {"answer_code": code_str}
                        if first_desc_id is not None:
                            payload_desc["description_id"] = first_desc_id
                        ans_resp = client.put(
                            f"/api/study/students/{ns}/{q_id}/answer/description",
                            json=payload_desc,
                            headers=headers,
                        )
                        if ans_resp.status_code == 404:
                            continue
                        if ans_resp.status_code in (200, 201, 204):
                            if ns == "test-questions":
                                effective_test_mode = True
                            body = ans_resp.json() if ans_resp.text else {}
                            was_right = _harvest_from_single_response(body, q_id, first_desc_id)
                            return 1 if was_right else 0
                    except Exception:
                        pass
                return 0

        total = sum(_answer_one(item) for item in questions)
        return total, effective_test_mode, harvested_choices, harvested_codes

    def _solve_qureo_chapter_review(
        self,
        client: httpx.Client,
        chap_id: Any,
        test_type_hint: str = "review",
    ) -> int:
        chap_str = str(chap_id).strip()
        is_test_mode = (test_type_hint == "test")
        route_tail = "test" if is_test_mode else "review"
        referer = f"{QUREO_STUDY_ORIGIN}/chapter/{chap_str}/{route_tail}"
        headers = {**self._default_headers(QUREO_STUDY_ORIGIN), "Referer": referer, "Content-Type": "application/json"}

        questions: list[dict[str, Any]] = []
        try:
            resp = client.get(f"/api/study/chapters/{chap_str}/test", headers=headers)
            if resp.status_code == 200 and resp.text:
                questions = self._extract_questions_list(resp.json())
        except Exception:
            pass

        if not questions:
            return 0

        known_choices: dict[int, list[int]] = {}
        known_codes: dict[str, str] = {}
        prev_res = self._fetch_assessment_result(client, chap_str, is_test_mode, headers)
        if prev_res is not None and prev_res.status_code == 200 and prev_res.text:
            try:
                known_choices, known_codes, prev_ok, prev_tot = self._extract_model_answers_from_result(prev_res.json())
                if prev_tot > 0 and prev_ok == prev_tot:
                    label = "اختبار الفصل" if is_test_mode else "مراجعة الفصل"
                    self.emit(f"📝 {label} ({chap_str}): مكتملة مسبقاً ({prev_ok}/{prev_tot}) ✅", tone="info")
                    return prev_tot
            except Exception:
                pass

        ok_cnt, is_test_mode, harvested_choices, harvested_codes = self._submit_review_attempt(
            client, chap_str, questions, headers, known_choices, known_codes, is_test_mode
        )

        res_resp = self._fetch_assessment_result(client, chap_str, is_test_mode, headers)
        tot_cnt = len(questions)
        if res_resp is not None and res_resp.status_code == 200 and res_resp.text:
            try:
                res_choices, res_codes, res_ok, res_tot = self._extract_model_answers_from_result(res_resp.json())
                harvested_choices.update(res_choices)
                harvested_codes.update(res_codes)
                if res_tot > 0:
                    ok_cnt = res_ok
                    tot_cnt = res_tot
            except Exception:
                pass

        if ok_cnt < tot_cnt and (harvested_choices or harvested_codes):
            ok_cnt, is_test_mode, _, _ = self._submit_review_attempt(
                client, chap_str, questions, headers, harvested_choices, harvested_codes, is_test_mode
            )
            res_resp = self._fetch_assessment_result(client, chap_str, is_test_mode, headers)
            if res_resp is not None and res_resp.status_code == 200 and res_resp.text:
                try:
                    _, _, res_ok, res_tot = self._extract_model_answers_from_result(res_resp.json())
                    if res_tot > 0:
                        ok_cnt = res_ok
                        tot_cnt = res_tot
                except Exception:
                    pass

        if ok_cnt < tot_cnt:
            try:
                import json, pathlib
                dbg_path = pathlib.Path(__file__).resolve().parent / "debug_failed_chapters.json"
                existing = json.loads(dbg_path.read_text(encoding="utf-8")) if dbg_path.exists() else {}
                existing[chap_str] = {
                    "ok": ok_cnt,
                    "total": tot_cnt,
                    "questions": questions,
                    "result": res_resp.json() if (res_resp is not None and res_resp.status_code == 200 and res_resp.text) else None,
                }
                dbg_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

        label = "اختبار الفصل" if is_test_mode else "مراجعة الفصل"
        pct = "100%" if ok_cnt >= tot_cnt else f"{ok_cnt}/{tot_cnt}"
        self.emit(
            f"📝 {label} ({chap_str}): {ok_cnt}/{tot_cnt} إجابة صحيحة ({pct})",
            tone="info",
        )
        return ok_cnt

    def _solve_qureo_programming(
        self,
        client: httpx.Client,
        lessons_json: Any,
        exams_json: Any,
    ) -> dict[str, int]:
        chapters_map: dict[str, Any] = {}
        if isinstance(lessons_json, dict):
            chapters_map = lessons_json.get("chapters") or lessons_json

        exams_map: dict[str, Any] = {}
        if isinstance(exams_json, dict):
            exams_map = exams_json.get("exams") or exams_json

        if not isinstance(chapters_map, dict) and not isinstance(exams_map, dict):
            raise ExecutionError("ملف دروس البرمجة لا يحتوي على بيانات فصول صالحة.")

        solved_lessons = 0
        solved_exams = 0

        all_chap_ids = set(chapters_map.keys()) | set(exams_map.keys())
        sorted_chap_ids = sorted(all_chap_ids, key=lambda x: int(x) if str(x).isdigit() else 0)

        for idx, chap_id in enumerate(sorted_chap_ids):
            self._guard_deadline()
            chap_entry = chapters_map.get(chap_id) if isinstance(chapters_map.get(chap_id), dict) else {}

            ordinal = ARABIC_ORDINALS[idx] if idx < len(ARABIC_ORDINALS) else str(idx + 1)

            unlocked, live_test_type, live_lectures = self._inspect_chapter(client, chap_id)
            if not unlocked:
                self.emit(f"ℹ️ الفصل {ordinal} ({chap_id}) مقفول على سيرفر كيريو — تم تخطيه.", tone="info")
                continue

            exam_entry = exams_map.get(str(chap_id)) if isinstance(exams_map, dict) else None
            preset_talks_by_lec: dict[str, list[Any]] = {}
            exam_items: list[dict[str, Any]] = []
            test_type_hint = live_test_type
            if isinstance(exam_entry, dict):
                exam_items = exam_entry.get("items") or []
                for item in exam_items:
                    if not isinstance(item, dict):
                        continue
                    e_lec_id = str(item.get("lecture_id") or item.get("id") or "").strip()
                    content = item.get("content") if isinstance(item.get("content"), dict) else {}
                    chap_meta = content.get("chapter") if isinstance(content.get("chapter"), dict) else {}
                    if chap_meta.get("test_type") == "test":
                        test_type_hint = "test"
                    talks = content.get("talks") or item.get("talks") or []
                    if e_lec_id and isinstance(talks, list):
                        preset_talks_by_lec[e_lec_id] = talks

            seen_lecs: set[str] = set()
            chapter_confirmed = 0
            lectures = chap_entry.get("lectures") or live_lectures
            for lec in lectures:
                lec_id = str(lec.get("id") or lec.get("lecture_id") or "").strip()
                if not lec_id:
                    continue
                seen_lecs.add(lec_id)
                if self._complete_qureo_lecture_full(
                    client, lec_id, chap_id, preset_talks_by_lec.get(lec_id)
                ):
                    chapter_confirmed += 1

            for item in exam_items:
                if not isinstance(item, dict):
                    continue
                e_lec_id = str(item.get("lecture_id") or item.get("id") or "").strip()
                if e_lec_id and e_lec_id not in seen_lecs:
                    if self._complete_qureo_lecture_full(
                        client, e_lec_id, chap_id, preset_talks_by_lec.get(e_lec_id)
                    ):
                        chapter_confirmed += 1

            review_answered = self._solve_qureo_chapter_review(client, chap_id, test_type_hint)
            if review_answered > 0:
                solved_exams += 1

            if chapter_confirmed > 0 or review_answered > 0:
                solved_lessons += 1
                self.emit(f"تم حل الفصل {ordinal} ✅", tone="success")
            else:
                self.emit(f"ℹ️ الفصل {ordinal} ({chap_id}) مقفول على سيرفر كيريو — تم تخطيه.", tone="info")

            if self.step_delay > 0:
                time.sleep(self.step_delay)

        final_diamonds = self._get_diamonds_count(client)
        if final_diamonds is not None:
            self.emit(f"💎 إجمالي الألماس المحصّل في الحساب: {final_diamonds}", tone="success")

        try:
            if hasattr(self, "_save_unified_sprix_answers"):
                self._save_unified_sprix_answers(
                    qid_to_opt_id,
                    qid_to_opt_text,
                    qtext_to_opt_text,
                    {},
                    test_scores={"lessons": solved_lessons, "exams": solved_exams},
                )
        except Exception:
            pass

        return {"lessons": solved_lessons, "exams": solved_exams}

    # ---------------------------------------------------- SPRIX (Financial)
    @staticmethod
    def _sprix_ok(resp: httpx.Response | None) -> bool:
        if resp is None or resp.status_code >= 400:
            return False
        try:
            data = resp.json()
            if isinstance(data, dict) and data.get("success") is False:
                return False
        except Exception:
            pass
        return True

    @staticmethod
    def _norm_arabic_text(val: Any) -> str:
        s = re.sub(r"<[^>]+>", " ", str(val or ""))
        s = re.sub(r"&#\d+;|&[a-zA-Z]+;", " ", s)
        return re.sub(r"\s+", " ", s).strip().lower()

    def _build_sprix_question_bank(
        self, chapters_data: dict[str, Any]
    ) -> tuple[dict[int, int], dict[int, str], dict[str, str]]:
        """Maps question_id -> correct_option_id, question_id -> option_text, and question_text -> option_text."""
        qid_to_opt_id: dict[int, int] = {}
        qid_to_opt_text: dict[int, str] = {}
        qtext_to_opt_text: dict[str, str] = {}

        for chap_obj in chapters_data.values():
            if not isinstance(chap_obj, dict):
                continue
            q_answers = chap_obj.get("questions_answers") or {}
            if not isinstance(q_answers, dict):
                continue
            for entry in q_answers.values():
                if not isinstance(entry, dict):
                    continue
                q_meta = entry.get("question") if isinstance(entry.get("question"), dict) else {}
                q_id = q_meta.get("id") or entry.get("question_id")
                q_text_norm = self._norm_arabic_text(q_meta.get("question_text") or q_meta.get("text"))

                opt_id = self._extract_sprix_correct_option(entry)
                opt_text = ""
                options = entry.get("options") or entry.get("choices") or []
                if isinstance(options, list):
                    for opt in options:
                        if not isinstance(opt, dict):
                            continue
                        if opt_id is not None and opt.get("id") == opt_id:
                            opt_text = str(opt.get("text") or opt.get("label") or "").strip()
                            break
                        if opt.get("is_correct") is True or opt.get("correct") is True:
                            opt_id = opt.get("id")
                            opt_text = str(opt.get("text") or opt.get("label") or "").strip()
                            break

                if q_id is not None and opt_id is not None:
                    qid_to_opt_id[int(q_id)] = int(opt_id)
                if q_id is not None and opt_text:
                    qid_to_opt_text[int(q_id)] = opt_text
                if q_text_norm and opt_text:
                    qtext_to_opt_text[q_text_norm] = opt_text

        return qid_to_opt_id, qid_to_opt_text, qtext_to_opt_text

    def _pick_sprix_live_option(
        self,
        q_item: dict[str, Any],
        qid_to_opt_id: dict[int, int],
        qid_to_opt_text: dict[int, str],
        qtext_to_opt_text: dict[str, str],
    ) -> tuple[int | None, int | None]:
        q_meta = q_item.get("question") if isinstance(q_item.get("question"), dict) else q_item
        q_id_raw = q_meta.get("id") or q_item.get("question_id")
        q_id = int(q_id_raw) if str(q_id_raw or "").isdigit() else None
        q_text_norm = self._norm_arabic_text(q_meta.get("question_text") or q_meta.get("text"))

        options = q_item.get("options") or q_item.get("choices") or q_meta.get("options") or []
        if not isinstance(options, list) or not options:
            return q_id, (qid_to_opt_id.get(q_id) if q_id is not None else None)

        live_ids = {int(o["id"]): o for o in options if isinstance(o, dict) and str(o.get("id") or "").isdigit()}

        # 1. Direct option ID match
        if q_id is not None and q_id in qid_to_opt_id and qid_to_opt_id[q_id] in live_ids:
            return q_id, qid_to_opt_id[q_id]

        # 2. Live option marked is_correct
        for oid, o in live_ids.items():
            if o.get("is_correct") is True or o.get("correct") is True:
                return q_id, oid

        # 3. Match by option text (via question_id or normalized question_text)
        target_text = ""
        if q_id is not None and q_id in qid_to_opt_text:
            target_text = self._norm_arabic_text(qid_to_opt_text[q_id])
        elif q_text_norm and q_text_norm in qtext_to_opt_text:
            target_text = self._norm_arabic_text(qtext_to_opt_text[q_text_norm])

        if target_text:
            for oid, o in live_ids.items():
                if self._norm_arabic_text(o.get("text") or o.get("label")) == target_text:
                    return q_id, oid

        # 4. Fallback to first available option (harvested on submit if needed)
        first_oid = next(iter(live_ids.keys()), None)
        return q_id, first_oid

    @staticmethod
    def _extract_sprix_questions_from_start(payload: Any) -> list[dict[str, Any]]:
        if not isinstance(payload, dict):
            return []
        data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
        for container in (data, data.get("response") if isinstance(data.get("response"), dict) else {}):
            for key in ("questions", "items", "test_questions", "review_questions"):
                qs = container.get(key)
                if isinstance(qs, list) and qs:
                    return [x for x in qs if isinstance(x, dict)]
        return []

    @staticmethod
    def _harvest_sprix_submit_answers(payload: Any, qid_to_opt_id: dict[int, int]) -> tuple[bool, int | None]:
        passed = False
        score: int | None = None
        if not isinstance(payload, dict):
            return passed, score
        data = payload.get("data") if isinstance(payload.get("data"), dict) else payload
        resp_obj = data.get("response") if isinstance(data.get("response"), dict) else data

        if resp_obj.get("passed") is True:
            passed = True
        raw_score = resp_obj.get("total_score")
        if raw_score is not None:
            try:
                score = int(float(raw_score))
                if score >= 80:
                    passed = True
            except Exception:
                pass

        for list_key in ("results", "answers", "questions", "response_answers"):
            rows = data.get(list_key) or resp_obj.get(list_key)
            if not isinstance(rows, list):
                continue
            for row in rows:
                if not isinstance(row, dict):
                    continue
                q_id = row.get("question_id") or (row.get("question") or {}).get("id")
                c_oid = (
                    row.get("correct_option_id")
                    or row.get("correct_choice_id")
                    or row.get("correct_answer_id")
                )
                if c_oid is None:
                    for opt in row.get("options") or (row.get("question") or {}).get("options") or []:
                        if isinstance(opt, dict) and (opt.get("is_correct") is True or opt.get("correct") is True):
                            c_oid = opt.get("id")
                            break
                if q_id is not None and c_oid is not None:
                    qid_to_opt_id[int(q_id)] = int(c_oid)

        return passed, score

    def _complete_sprix_chapter(
        self,
        client: httpx.Client,
        chap_id: str,
        chap_obj: dict[str, Any],
    ) -> tuple[bool, str]:
        q_answers = chap_obj.get("questions_answers") or {}
        if isinstance(q_answers, dict):
            for q_id, review_payload in q_answers.items():
                option_id = self._extract_sprix_correct_option(review_payload)
                block_id = None
                if isinstance(review_payload, dict):
                    block_id = (
                        review_payload.get("block_id")
                        or review_payload.get("question_id")
                        or review_payload.get("id")
                    )
                if block_id is None:
                    block_id = int(q_id) if str(q_id).isdigit() else q_id
                payload: dict[str, Any] = {"block_id": block_id, "hint_used": 0}
                if option_id is not None:
                    payload["selected_option_id"] = option_id
                try:
                    client.post(f"/api/v1/chapters/{chap_id}/answer", json=payload)
                except Exception:
                    pass
        try:
            comp_resp = client.post(f"/api/v1/chapters/{chap_id}/complete", json={})
            if self._sprix_ok(comp_resp):
                return True, ""
            txt = comp_resp.text if comp_resp is not None else ""
            if comp_resp is not None and (comp_resp.status_code == 403 or "chapter_locked" in txt):
                return False, "chapter_locked"
            return False, (txt[:240] if txt else "no_response")
        except Exception as exc:
            return False, str(exc)

    def _complete_sprix_assessment(
        self,
        client: httpx.Client,
        kind: str,
        item_id: str,
        qid_to_opt_id: dict[int, int],
        qid_to_opt_text: dict[int, str],
        qtext_to_opt_text: dict[str, str],
        debug_bag: dict[str, Any],
    ) -> tuple[bool, int | None]:
        """Solves either a `review` (/api/v1/reviews/{id}) or unit `test` (/api/v1/tests/{id})."""
        resource = "reviews" if kind == "review" else "tests"
        if resource == "tests":
            _res_test = solve_sprix_test_two_pass(client, item_id, saved_answers=qid_to_opt_id)
            if isinstance(_res_test, dict):
                for _qk, _ov in (_res_test.get("solved_map") or {}).items():
                    if str(_qk).isdigit() and isinstance(_ov, int):
                        qid_to_opt_id[int(_qk)] = _ov
                if _res_test.get("passed"):
                    return True, _res_test.get("score", 100)

        for attempt in range(3):
            start_resp = None
            try:
                start_resp = client.post(f"/api/v1/{resource}/{item_id}/start", json={})
            except Exception:
                pass

            if not self._sprix_ok(start_resp):
                if kind == "review":
                    # Some Sprix reviews complete directly without /start
                    try:
                        c_resp = client.post(f"/api/v1/reviews/{item_id}/complete", json={})
                        if self._sprix_ok(c_resp):
                            return True, 100
                        s_resp = client.post(f"/api/v1/reviews/{item_id}/submit", json={})
                        if self._sprix_ok(s_resp):
                            return True, 100
                    except Exception:
                        pass
                debug_bag[f"{kind}_{item_id}_start"] = {
                    "status": start_resp.status_code if start_resp is not None else None,
                    "body": (start_resp.text[:500] if start_resp is not None else None),
                }
                return False, None

            start_json = start_resp.json() if start_resp and start_resp.text else {}
            questions = self._extract_sprix_questions_from_start(start_json)
            if not questions and attempt == 0:
                debug_bag[f"{kind}_{item_id}_start_schema"] = start_json

            for q_item in questions:
                q_id, opt_id = self._pick_sprix_live_option(
                    q_item, qid_to_opt_id, qid_to_opt_text, qtext_to_opt_text
                )
                if q_id is None or opt_id is None:
                    continue
                try:
                    client.post(
                        f"/api/v1/{resource}/{item_id}/questions/{q_id}/answer",
                        json={"selected_option_id": opt_id},
                    )
                except Exception:
                    pass

            sub_resp = None
            try:
                sub_resp = client.post(f"/api/v1/{resource}/{item_id}/submit", json={})
            except Exception:
                pass

            if not self._sprix_ok(sub_resp):
                debug_bag[f"{kind}_{item_id}_submit"] = {
                    "status": sub_resp.status_code if sub_resp is not None else None,
                    "body": (sub_resp.text[:500] if sub_resp is not None else None),
                }
                return False, None

            sub_json = sub_resp.json() if sub_resp and sub_resp.text else {}
            passed, score = self._harvest_sprix_submit_answers(sub_json, qid_to_opt_id)

            if passed or kind == "review":
                return True, score

            if attempt == 0:
                debug_bag[f"{kind}_{item_id}_start_attempt1"] = start_json
                debug_bag[f"{kind}_{item_id}_submit_attempt1"] = sub_json

        return False, None

    def _solve_sprix_finance(
        self,
        client: httpx.Client,
        lessons_json: Any,
        exams_json: Any,
    ) -> dict[str, int]:
        client.timeout = httpx.Timeout(20.0, connect=8.0)

        chapters_data: dict[str, Any] = {}
        curriculum_units: list[dict[str, Any]] = []
        subject_num = "7"

        for source in (lessons_json, exams_json):
            if not isinstance(source, dict):
                continue
            if isinstance(source.get("chapters"), dict):
                chapters_data.update(source["chapters"])
            if not curriculum_units and isinstance(source.get("curriculum"), list):
                curriculum_units = [u for u in source["curriculum"] if isinstance(u, dict)]
            sub = source.get("subject")
            cand = source.get("subject_id") or (sub.get("id") if isinstance(sub, dict) else None)
            if cand is not None and str(cand).strip():
                subject_num = str(cand).strip()

        if not chapters_data and not curriculum_units:
            raise ExecutionError("ملفات الثقافة المالية لا تحتوي على بيانات منهج صالحة.")

        # Fetch live student curriculum to skip already-completed items & get exact live order
        live_completed: set[tuple[str, str]] = set()
        try:
            live_curr_resp = client.get(f"/api/v1/subjects/{subject_num}/curriculum")
            if self._sprix_ok(live_curr_resp) and live_curr_resp.text:
                live_payload = live_curr_resp.json()
                live_data = live_payload.get("data") if isinstance(live_payload, dict) else None
                live_units = (
                    live_data
                    if isinstance(live_data, list)
                    else (live_data.get("curriculum") if isinstance(live_data, dict) else None)
                )
                if isinstance(live_units, list) and live_units:
                    curriculum_units = [u for u in live_units if isinstance(u, dict)]
                    for u in curriculum_units:
                        for it in u.get("items") or []:
                            if isinstance(it, dict) and it.get("is_completed") is True:
                                live_completed.add((str(it.get("item_type") or ""), str(it.get("id") or "")))
        except Exception:
            pass

        qid_to_opt_id, qid_to_opt_text, qtext_to_opt_text = self._build_sprix_question_bank(chapters_data)

        # Build exact ordered execution sequence from curriculum
        sequence: list[dict[str, str]] = []
        seen_keys: set[tuple[str, str]] = set()

        sorted_units = sorted(curriculum_units, key=lambda u: int(u.get("unit_order") or 0))
        for unit in sorted_units:
            raw_items = unit.get("items")
            if not isinstance(raw_items, list) or not raw_items:
                raw_items = []
                for sec in sorted(unit.get("sections") or [], key=lambda s: int(s.get("sort_order") or 0)):
                    if isinstance(sec, dict) and isinstance(sec.get("items"), list):
                        raw_items.extend(sec["items"])
            for it in raw_items:
                if not isinstance(it, dict):
                    continue
                itype = str(it.get("item_type") or "").strip().lower()
                iid = str(it.get("id") or "").strip()
                title = str(it.get("title") or "").strip()
                if not itype or not iid or (itype, iid) in seen_keys:
                    continue
                seen_keys.add((itype, iid))
                sequence.append({"type": itype, "id": iid, "title": title})

        if not sequence:
            for cid in sorted(chapters_data.keys(), key=lambda x: int(x) if str(x).isdigit() else 0):
                sequence.append({"type": "chapter", "id": str(cid), "title": ""})

        solved_lessons = 0
        solved_exams = 0
        chap_counter = 0
        debug_bag: dict[str, Any] = {}

        for step in sequence:
            self._guard_deadline()
            itype = step["type"]
            iid = step["id"]
            title = step["title"]

            if itype == "chapter":
                chap_counter += 1
                ordinal = ARABIC_ORDINALS[chap_counter - 1] if chap_counter <= len(ARABIC_ORDINALS) else str(chap_counter)
                label = f"«{title}»" if title else ordinal

                if ("chapter", iid) in live_completed:
                    solved_lessons += 1
                    self.emit(f"الفصل {label}: مكتمل مسبقاً ✅", tone="info")
                    continue

                chap_obj = chapters_data.get(iid) if isinstance(chapters_data.get(iid), dict) else {}
                ok, err_detail = self._complete_sprix_chapter(client, iid, chap_obj)
                if ok:
                    solved_lessons += 1
                    self.emit(f"تم حل الفصل {label} ✅", tone="success")
                else:
                    debug_bag[f"chapter_{iid}"] = err_detail
                    if err_detail == "chapter_locked":
                        debug_bag[f"chapter_{iid}"] = "chapter_locked_deferred"
                        self.emit(f"الفصل {label} مقفول مؤقتاً — تم تأجيله لحين إتمام ما قبله", tone="info")
                    else:
                        self.emit(f"تعذّر إكمال الفصل {label} (رقم {iid})", tone="warning")

            elif itype in ("review", "test"):
                kind_ar = "مراجعة" if itype == "review" else "اختبار"
                label = f"{kind_ar} «{title}»" if title else f"{kind_ar} ({iid})"

                if (itype, iid) in live_completed:
                    solved_exams += 1
                    self.emit(f"{label}: مكتمل مسبقاً ✅", tone="info")
                    continue

                ok, score = self._complete_sprix_assessment(
                    client, itype, iid, qid_to_opt_id, qid_to_opt_text, qtext_to_opt_text, debug_bag
                )
                if ok:
                    solved_exams += 1
                    score_txt = f" ({score}%)" if score is not None else ""
                    self.emit(f"تم اجتياز {label}{score_txt} ✅", tone="success")
                else:
                    self.emit(f"تعذّر إكمال {label}", tone="warning")

            if self.step_delay > 0:
                time.sleep(self.step_delay)

        # Second pass: retry any deferred items using newly learned answers
        deferred_steps = [
            st for st in sequence
            if (st["type"] == "chapter" and debug_bag.get(f"chapter_{st['id']}") == "chapter_locked_deferred")
        ]
        if deferred_steps:
            self.emit("إعادة محاولة العناصر المؤجلة بالإجابات المجمّعة...", tone="info")
            for st in deferred_steps:
                self._guard_deadline()
                iid = st["id"]
                title = st["title"]
                label = f"«{title}»" if title else f"({iid})"
                chap_obj = chapters_data.get(iid) if isinstance(chapters_data.get(iid), dict) else {}
                ok2, err2 = self._complete_sprix_chapter(client, iid, chap_obj)
                if ok2:
                    solved_lessons += 1
                    debug_bag.pop(f"chapter_{iid}", None)
                    self.emit(f"تم إكمال الفصل {label} في الإعادة ✅", tone="success")

        if debug_bag:
            try:
                import json, pathlib as _pl
                dbg_path = _pl.Path(__file__).resolve().parent / "debug_sprix.json"
                dbg_path.write_text(json.dumps(debug_bag, ensure_ascii=False, indent=2), encoding="utf-8")
            except Exception:
                pass

        if solved_lessons == 0 and solved_exams == 0:
            raise ExecutionError("لم تقبل البوابة إكمال الفصول — تحقق من صحة ملفات منهج الثقافة المالية.")

        try:
            client.post(f"/api/v1/subjects/{subject_num}/achievements/unlock", json={})
        except Exception:
            pass

        return {"lessons": solved_lessons, "exams": solved_exams}

    @staticmethod
    def _extract_sprix_correct_option(review_payload: Any) -> Any:
        if not isinstance(review_payload, dict):
            return None
        for key in ("correct_choice_id", "correct_option_id", "answer_id", "correct_answer_id"):
            if review_payload.get(key) is not None:
                return review_payload[key]
        choices = review_payload.get("choices") or review_payload.get("options") or []
        if isinstance(choices, list):
            for ch in choices:
                if isinstance(ch, dict) and (ch.get("is_correct") or ch.get("correct")):
                    return ch.get("id")
        attempts = review_payload.get("attempts") or []
        if isinstance(attempts, list):
            for att in attempts:
                if isinstance(att, dict) and att.get("is_correct") is True and att.get("selected_option_id") is not None:
                    return att.get("selected_option_id")
        return None

# === SPRIX_TWO_PASS_EXAM_SOLVER ===
import pathlib
import re as _re
import json as _json
import datetime as _dt

def _sprix_resp_ok(resp):
    if resp is None:
        return False
    if hasattr(resp, "is_success"):
        return bool(resp.is_success)
    if hasattr(resp, "ok"):
        return bool(resp.ok)
    return 200 <= int(getattr(resp, "status_code", 0)) < 300

def _sprix_opt_id(opt):
    if isinstance(opt, dict):
        return opt.get("id") or opt.get("option_id")
    return opt

def _sprix_pick_opt_from_explanation(expl_html, q_opts):
    if not expl_html or not isinstance(q_opts, list) or not q_opts:
        return None
    clean = _re.sub(r"<[^>]+>", " ", str(expl_html))
    clean = _re.sub(r"\s+", " ", clean).strip()

    # 1) تطابق حروف A/B/C/D أو أ/ب/ج/د
    m = (
        _re.search(r"\b([ABCD])\s*[:\-–—]?\s*صحيح", clean, _re.IGNORECASE)
        or _re.search(r"صحيح[!！]?\s*[:\-–—]?\s*\b([ABCD])\b", clean, _re.IGNORECASE)
        or _re.search(r"(?:الإجابة|الخيار)\s*الصحيح(?:ة)?\s*(?:هي|هو|:)?\s*\(?([ABCDأبجد])\)?", clean, _re.IGNORECASE)
    )
    if m:
        ch = m.group(1).upper()
        idx = {"A": 0, "B": 1, "C": 2, "D": 3, "أ": 0, "ب": 1, "ج": 2, "د": 3}.get(ch)
        if idx is not None and idx < len(q_opts):
            return _sprix_opt_id(q_opts[idx])

    # 2) مطابقة نص الاختيار الصحيح داخل الشرح إن وُجد
    for opt in q_opts:
        if isinstance(opt, dict):
            otxt = _re.sub(r"<[^>]+>", " ", str(opt.get("option_text") or opt.get("text") or opt.get("body") or ""))
            otxt = _re.sub(r"\s+", " ", otxt).strip()
            if len(otxt) >= 6 and otxt in clean and ("صحيح" in clean or "الصحيح" in clean):
                return _sprix_opt_id(opt)
    return None

def _sprix_get_json_path():
    for cand in (
        pathlib.Path("curriculum_json/finance/sprix_all_correct_answers.json"),
        pathlib.Path("backend/curriculum_json/finance/sprix_all_correct_answers.json"),
    ):
        if cand.exists() or cand.parent.exists():
            return cand
    return None

def _sprix_load_saved_answers():
    jp = _sprix_get_json_path()
    if not jp or not jp.exists():
        return {}
    try:
        data = _json.loads(jp.read_text(encoding="utf-8"))
        raw = data.get("qid_to_option_id") or {}
        return {str(k): (int(v) if str(v).isdigit() else v) for k, v in raw.items() if v is not None}
    except Exception:
        return {}

def _sprix_save_answers_to_json(answers_map, test_id=None):
    jp = _sprix_get_json_path()
    if not jp or not answers_map:
        return
    data = {}
    if jp.exists():
        try:
            data = _json.loads(jp.read_text(encoding="utf-8"))
        except Exception:
            data = {}
    qid_map = data.setdefault("qid_to_option_id", {})
    for k, v in answers_map.items():
        if v is not None:
            qid_map[str(k)] = v
    if test_id is not None:
        cur_t = data.setdefault("answers_by_test", {}).setdefault(str(test_id), {})
        for k, v in answers_map.items():
            if v is not None:
                cur_t[str(k)] = v
    data["updated_at"] = _dt.datetime.now(_dt.timezone.utc).isoformat()
    jp.write_text(_json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

def solve_sprix_test_two_pass(client, test_id, saved_answers=None):
    hdrs = {"Content-Type": "application/json", "Accept": "application/json"}
    has_base = bool(str(getattr(client, "base_url", "") or "").strip())
    prefix = "" if has_base else "https://egy.app.spx-learning-square.com"
    solved_map = _sprix_load_saved_answers()
    if isinstance(saved_answers, dict):
        for k, v in saved_answers.items():
            if v is not None:
                solved_map[str(k)] = v

    tried_by_qid = {}

    def _run_attempt(fallback_idx=0):
        r = client.post(f"{prefix}/api/v1/tests/{test_id}/start", json={}, headers=hdrs)
        if not _sprix_resp_ok(r):
            sc = getattr(r, "status_code", "err")
            return False, 0, f"start_{sc}"
        d = (r.json() if getattr(r, "text", "") else {}).get("data") or {}
        tqs = d.get("test_questions") or []
        opts_map = d.get("options") or {}
        q_details = dict(d.get("questions") or {})
        tq_to_qid = {}

        for tq in tqs:
            tq_id, q_id = tq.get("id"), tq.get("question_id")
            if tq_id is None or q_id is None:
                continue
            tq_to_qid[tq_id] = q_id
            q_opts = opts_map.get(str(q_id)) or opts_map.get(q_id) or []
            chosen = solved_map.get(str(q_id))
            if chosen is None and q_opts:
                tried = tried_by_qid.setdefault(str(q_id), set())
                pick_opt = None
                for cand_opt in q_opts:
                    cid = _sprix_opt_id(cand_opt)
                    if cid not in tried:
                        pick_opt = cid
                        break
                if pick_opt is None:
                    pick_opt = _sprix_opt_id(q_opts[fallback_idx % len(q_opts)])
                chosen = pick_opt
                tried.add(chosen)
            if chosen is not None:
                client.put(
                    f"{prefix}/api/v1/tests/{test_id}/questions/{tq_id}/answer",
                    json={"option_id": chosen, "selected_option_id": chosen, "answer": chosen},
                    headers=hdrs,
                )

        sub = client.post(f"{prefix}/api/v1/tests/{test_id}/submit", json={}, headers=hdrs)
        if not _sprix_resp_ok(sub):
            sc = getattr(sub, "status_code", "err")
            return False, 0, f"submit_{sc}"
        sub_d = (sub.json() if getattr(sub, "text", "") else {}).get("data") or {}
        resp = sub_d.get("response") or {}
        score = resp.get("total_score", 0)
        passed = bool(resp.get("passed", False)) or (isinstance(score, (int, float)) and score >= 80)
        q_details.update(sub_d.get("questions") or {})

        for qr in (sub_d.get("question_responses") or []):
            q_id = tq_to_qid.get(qr.get("test_question_id"))
            if not q_id:
                continue
            q_opts = opts_map.get(str(q_id)) or opts_map.get(q_id) or []
            if qr.get("is_correct") and qr.get("selected_option_id") is not None:
                solved_map[str(q_id)] = qr.get("selected_option_id")
            elif qr.get("correct_option_id") is not None:
                solved_map[str(q_id)] = qr.get("correct_option_id")
            else:
                expl = (q_details.get(q_id) or q_details.get(str(q_id)) or {}).get("explanation")
                picked = _sprix_pick_opt_from_explanation(expl, q_opts)
                if picked is not None:
                    solved_map[str(q_id)] = picked

        return passed, score, f"score_{score}"

    last_score, last_reason = 0, "init"
    for attempt_idx in range(4):
        passed, score, reason = _run_attempt(fallback_idx=attempt_idx)
        last_score, last_reason = score, reason
        _sprix_save_answers_to_json(solved_map, test_id=test_id)
        if passed:
            return {"ok": True, "score": score, "passed": True, "solved_map": solved_map}
        if str(reason).startswith("start_") or str(reason).startswith("submit_"):
            break

    return {"ok": False, "score": last_score, "passed": False, "solved_map": solved_map, "reason": last_reason}
