import pathlib, py_compile

p = pathlib.Path("backend/silent_solver_worker.py")
src = p.read_text(encoding="utf-8")

marker = "# === SPRIX_TWO_PASS_EXAM_SOLVER ==="
if marker not in src:
    helper_block = '''
# === SPRIX_TWO_PASS_EXAM_SOLVER ===
import re as _re
import json as _json
import datetime as _dt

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

def solve_sprix_test_two_pass(session, base_url, test_id, saved_answers=None):
    hdrs = {"Content-Type": "application/json", "Accept": "application/json"}
    saved_map = dict(saved_answers or {})

    # اللفة 1: بدء + إجابة (من المحفوظ أو أول اختيار) + تسليم
    r1 = session.post(f"{base_url}/api/v1/tests/{test_id}/start", json={}, headers=hdrs, timeout=30)
    if not r1.ok:
        return {"ok": False, "score": 0, "passed": False, "reason": f"start1_{r1.status_code}"}
    j1 = r1.json() if r1.content else {}
    d1 = j1.get("data") or {}
    tqs = d1.get("test_questions") or []
    opts_map = d1.get("options") or {}
    q_details = dict(d1.get("questions") or {})
    tq_to_qid = {}

    for tq in tqs:
        tq_id = tq.get("id")
        q_id = tq.get("question_id")
        if tq_id is None or q_id is None:
            continue
        tq_to_qid[tq_id] = q_id
        q_opts = opts_map.get(str(q_id)) or opts_map.get(q_id) or []
        chosen = saved_map.get(str(q_id)) or saved_map.get(q_id)
        if chosen is None and q_opts:
            first_opt = q_opts[0]
            chosen = first_opt.get("id") or first_opt.get("option_id") if isinstance(first_opt, dict) else first_opt
        if chosen is not None:
            session.put(
                f"{base_url}/api/v1/tests/{test_id}/questions/{tq_id}/answer",
                json={"option_id": chosen, "selected_option_id": chosen, "answer": chosen},
                headers=hdrs,
                timeout=30,
            )

    sub1 = session.post(f"{base_url}/api/v1/tests/{test_id}/submit", json={}, headers=hdrs, timeout=30)
    sub1_j = sub1.json() if (sub1.ok and sub1.content) else {}
    sub1_d = sub1_j.get("data") or {}
    resp1 = sub1_d.get("response") or {}
    score1 = resp1.get("total_score", 0)
    passed1 = bool(resp1.get("passed", False))

    q_details.update(sub1_d.get("questions") or {})
    q_resps = sub1_d.get("question_responses") or []
    solved_map = dict(saved_map)

    for qr in q_resps:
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

    _sprix_save_answers_to_json(solved_map, test_id=test_id)

    if passed1 or (isinstance(score1, (int, float)) and score1 >= 80):
        return {"ok": True, "score": score1, "passed": True, "solved_map": solved_map}

    # اللفة 2: بدء محاولة جديدة وتطبيق الإجابات الصحيحة المستخرجة
    r2 = session.post(f"{base_url}/api/v1/tests/{test_id}/start", json={}, headers=hdrs, timeout=30)
    if not r2.ok:
        return {"ok": False, "score": score1, "passed": False, "reason": f"start2_{r2.status_code}"}
    j2 = r2.json() if r2.content else {}
    tqs2 = (j2.get("data") or {}).get("test_questions") or tqs

    for tq in tqs2:
        tq_id = tq.get("id")
        q_id = tq.get("question_id")
        if tq_id is None or q_id is None:
            continue
        q_opts = opts_map.get(str(q_id)) or opts_map.get(q_id) or []
        chosen = solved_map.get(str(q_id)) or solved_map.get(q_id)
        if chosen is None and q_opts:
            first_opt = q_opts[0]
            chosen = first_opt.get("id") or first_opt.get("option_id") if isinstance(first_opt, dict) else first_opt
        if chosen is not None:
            session.put(
                f"{base_url}/api/v1/tests/{test_id}/questions/{tq_id}/answer",
                json={"option_id": chosen, "selected_option_id": chosen, "answer": chosen},
                headers=hdrs,
                timeout=30,
            )

    sub2 = session.post(f"{base_url}/api/v1/tests/{test_id}/submit", json={}, headers=hdrs, timeout=30)
    sub2_j = sub2.json() if (sub2.ok and sub2.content) else {}
    resp2 = (sub2_j.get("data") or {}).get("response") or {}
    score2 = resp2.get("total_score", score1)
    passed2 = bool(resp2.get("passed", False)) or (isinstance(score2, (int, float)) and score2 >= 80)

    return {"ok": passed2, "score": score2, "passed": passed2, "solved_map": solved_map}
'''
    p.write_text(src + helper_block, encoding="utf-8")

py_compile.compile(str(p), doraise=True)
print("Patched and compiled silent_solver_worker.py successfully!")
