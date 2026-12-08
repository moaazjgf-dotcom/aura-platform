import pathlib, py_compile

p = pathlib.Path("backend/silent_solver_worker.py")
src = p.read_text(encoding="utf-8")

# 1) استبدال دالة solve_sprix_test_two_pass بنسخة متوافقة 100% مع httpx.Client وملف الـ 231 إجابة
marker = "# === SPRIX_TWO_PASS_EXAM_SOLVER ==="
if marker in src:
    src = src.split(marker)[0].rstrip() + "\n"

new_solver_block = '''
# === SPRIX_TWO_PASS_EXAM_SOLVER ===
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
    code = getattr(resp, "status_code", 0)
    return 200 <= int(code) < 300

def _sprix_pick_opt_from_explanation(expl_html, q_opts):
    if not expl_html or not isinstance(q_opts, list) or not q_opts:
        return None
    clean = _re.sub(r"<[^>]+>", " ", str(expl_html))
    clean = _re.sub(r"\\s+", " ", clean)
    m = _re.search(r"\\b([ABCD])\\s*[:\\-–—]?\\s*صحيح", clean, _re.IGNORECASE) or _re.search(
        r"صحيح[!！]?\\s*[:\\-–—]?\\s*\\b([ABCD])\\b", clean, _re.IGNORECASE
    )
    if not m:
        return None
    idx_map = {"A": 0, "B": 1, "C": 2, "D": 3}
    idx = idx_map.get(m.group(1).upper())
    if idx is None or idx >= len(q_opts):
        return None
    opt = q_opts[idx]
    if isinstance(opt, dict):
        return opt.get("id") or opt.get("option_id")
    return opt

def _sprix_load_saved_answers():
    json_path = pathlib.Path("backend/curriculum_json/finance/sprix_all_correct_answers.json")
    if not json_path.exists():
        return {}
    try:
        data = _json.loads(json_path.read_text(encoding="utf-8"))
        raw = data.get("qid_to_option_id") or {}
        out = {}
        for k, v in raw.items():
            if v is not None:
                out[str(k)] = int(v) if str(v).isdigit() else v
        return out
    except Exception:
        return {}

def _sprix_save_answers_to_json(answers_map, test_id=None):
    if not answers_map:
        return
    json_path = pathlib.Path("backend/curriculum_json/finance/sprix_all_correct_answers.json")
    data = {}
    if json_path.exists():
        try:
            data = _json.loads(json_path.read_text(encoding="utf-8"))
        except Exception:
            data = {}
    qid_map = data.setdefault("qid_to_option_id", {})
    for k, v in answers_map.items():
        if v is not None:
            qid_map[str(k)] = v
    if test_id is not None:
        by_test = data.setdefault("answers_by_test", {})
        cur_t = by_test.setdefault(str(test_id), {})
        for k, v in answers_map.items():
            if v is not None:
                cur_t[str(k)] = v
    data["updated_at"] = _dt.datetime.now(_dt.timezone.utc).isoformat()
    json_path.write_text(_json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")

def solve_sprix_test_two_pass(client, test_id, saved_answers=None):
    hdrs = {"Content-Type": "application/json", "Accept": "application/json"}
    has_base = bool(str(getattr(client, "base_url", "") or "").strip())
    prefix = "" if has_base else "https://egy.app.spx-learning-square.com"

    solved_map = _sprix_load_saved_answers()
    if isinstance(saved_answers, dict):
        for k, v in saved_answers.items():
            if v is not None:
                solved_map[str(k)] = v

    def _run_one_attempt(use_saved_only=False):
        r = client.post(f"{prefix}/api/v1/tests/{test_id}/start", json={}, headers=hdrs)
        if not _sprix_resp_ok(r):
            return False, 0, {}, {}, f"start_{getattr(r, 'status_code', 'err')}"
        j = r.json() if getattr(r, "text", "") else {}
        d = j.get("data") or {}
        tqs = d.get("test_questions") or []
        opts_map = d.get("options") or {}
        q_details = dict(d.get("questions") or {})
        tq_to_qid = {}

        for tq in tqs:
            tq_id = tq.get("id")
            q_id = tq.get("question_id")
            if tq_id is None or q_id is None:
                continue
            tq_to_qid[tq_id] = q_id
            q_opts = opts_map.get(str(q_id)) or opts_map.get(q_id) or []
            chosen = solved_map.get(str(q_id))
            if chosen is None and q_opts:
                first_opt = q_opts[0]
                chosen = (first_opt.get("id") or first_opt.get("option_id")) if isinstance(first_opt, dict) else first_opt
            if chosen is not None:
                client.put(
                    f"{prefix}/api/v1/tests/{test_id}/questions/{tq_id}/answer",
                    json={"option_id": chosen, "selected_option_id": chosen, "answer": chosen},
                    headers=hdrs,
                )

        sub = client.post(f"{prefix}/api/v1/tests/{test_id}/submit", json={}, headers=hdrs)
        if not _sprix_resp_ok(sub):
            return False, 0, opts_map, q_details, f"submit_{getattr(sub, 'status_code', 'err')}"
        sub_j = sub.json() if getattr(sub, "text", "") else {}
        sub_d = sub_j.get("data") or {}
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
            else:
                expl = (q_details.get(q_id) or q_details.get(str(q_id)) or {}).get("explanation")
                picked = _sprix_pick_opt_from_explanation(expl, q_opts)
                if picked is not None:
                    solved_map[str(q_id)] = picked

        return passed, score, opts_map, q_details, "ok"

    # اللفة 1: تستخدم الإجابات الـ 231 المحفوظة مباشرة (فتنجح من أول مرة غالباً) أو تلتقط الناقص
    passed1, score1, _, _, status1 = _run_one_attempt()
    _sprix_save_answers_to_json(solved_map, test_id=test_id)
    if passed1:
        return {"ok": True, "score": score1, "passed": True, "solved_map": solved_map}

    # اللفة 2: لو كان فيه أسئلة جديدة اتلقطت في اللفة 1، يعيد بالإجابات الصح
    passed2, score2, _, _, status2 = _run_one_attempt()
    _sprix_save_answers_to_json(solved_map, test_id=test_id)
    return {"ok": passed2, "score": score2, "passed": passed2, "solved_map": solved_map, "reason": status2}
'''

src = src + new_solver_block

# 2) ربط _complete_sprix_assessment بحيث لو kind == "test" يحل مباشرة عبر solve_sprix_test_two_pass
old_hook = '''            # === HOOK_TWO_PASS_TEST ===
            if resource == "tests" and (not passed or (isinstance(score, (int, float)) and score < 80)):
                try:
                    _base = getattr(self, "sprix_base_url", getattr(self, "base_url", "https://egy.app.spx-learning-square.com")).rstrip("/")
                    _sess = getattr(self, "sprix_session", getattr(self, "session", None)) or client
                    _res2 = solve_sprix_test_two_pass(_sess, _base, item_id, saved_answers=None)
                    if isinstance(_res2, dict):
                        passed = bool(_res2.get("passed", passed))
                        score = _res2.get("score", score)
                except Exception:
                    pass'''

if old_hook in src:
    src = src.replace(old_hook, "")

target_line = '        resource = "reviews" if kind == "review" else "tests"'
direct_test_hook = '''        resource = "reviews" if kind == "review" else "tests"
        if resource == "tests":
            _res_test = solve_sprix_test_two_pass(client, item_id, saved_answers=qid_to_opt_id)
            if isinstance(_res_test, dict):
                for _qk, _ov in (_res_test.get("solved_map") or {}).items():
                    if str(_qk).isdigit() and isinstance(_ov, int):
                        qid_to_opt_id[int(_qk)] = _ov
                if _res_test.get("passed"):
                    return True, _res_test.get("score", 100)'''

if target_line in src and "solve_sprix_test_two_pass(client, item_id" not in src:
    src = src.replace(target_line, direct_test_hook, 1)

p.write_text(src, encoding="utf-8")
py_compile.compile(str(p), doraise=True)
print("Fixed httpx compatibility + hooked direct two-pass solver for tests successfully!")
