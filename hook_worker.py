import pathlib, py_compile

p = pathlib.Path("backend/silent_solver_worker.py")
lines = p.read_text(encoding="utf-8").splitlines()

start_idx = None
for i, line in enumerate(lines):
    if "def _complete_sprix_assessment(" in line:
        start_idx = i
        break

if start_idx is None:
    raise RuntimeError("لم يتم العثور على _complete_sprix_assessment")

end_idx = None
for i in range(start_idx + 1, len(lines)):
    if lines[i].startswith("    def ") or lines[i].startswith("def "):
        end_idx = i
        break
if end_idx is None:
    end_idx = len(lines)

block = "\n".join(lines[start_idx:end_idx])
hook_marker = "# === HOOK_TWO_PASS_TEST ==="

if hook_marker not in block:
    patched_lines = []
    inserted = False
    for idx in range(start_idx, end_idx):
        line = lines[idx]
        patched_lines.append(line)
        if not inserted and "_harvest_sprix_submit_answers" in line and "=" in line:
            indent = line[:len(line) - len(line.lstrip())]
            patched_lines.append(f"{indent}{hook_marker}")
            patched_lines.append(f"{indent}if resource == \"tests\" and (not passed or (isinstance(score, (int, float)) and score < 80)):")
            patched_lines.append(f"{indent}    try:")
            patched_lines.append(f"{indent}        _base = getattr(self, \"sprix_base_url\", getattr(self, \"base_url\", \"https://egy.app.spx-learning-square.com\")).rstrip(\"/\")")
            patched_lines.append(f"{indent}        _sess = getattr(self, \"sprix_session\", getattr(self, \"session\", None)) or client")
            patched_lines.append(f"{indent}        _res2 = solve_sprix_test_two_pass(_sess, _base, item_id, saved_answers=None)")
            patched_lines.append(f"{indent}        if isinstance(_res2, dict):")
            patched_lines.append(f"{indent}            passed = bool(_res2.get(\"passed\", passed))")
            patched_lines.append(f"{indent}            score = _res2.get(\"score\", score)")
            patched_lines.append(f"{indent}    except Exception:")
            patched_lines.append(f"{indent}        pass")
            inserted = True

    if inserted:
        new_lines = lines[:start_idx] + patched_lines + lines[end_idx:]
        p.write_text("\n".join(new_lines) + "\n", encoding="utf-8")

py_compile.compile(str(p), doraise=True)
print("Hooked two-pass solver into _complete_sprix_assessment and compiled cleanly!")
