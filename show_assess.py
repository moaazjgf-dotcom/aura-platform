import pathlib

lines = pathlib.Path("backend/silent_solver_worker.py").read_text(encoding="utf-8").splitlines()
start = next((i for i, l in enumerate(lines) if "def _complete_sprix_assessment(" in l), None)
if start is not None:
    end = next((i for i in range(start + 1, len(lines)) if lines[i].startswith("    def ") or lines[i].startswith("def ")), len(lines))
    for idx in range(start, end):
        print(f"{idx+1}: {lines[idx]}")
