import subprocess, sys, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
VENV_PY = BACKEND_DIR / ".venv" / "Scripts" / "python.exe"
PY_EXE = str(VENV_PY if VENV_PY.exists() else sys.executable)

def kill_port(port):
    try:
        out = subprocess.check_output(f"netstat -ano | findstr :{port}", shell=True, text=True)
        pids = {l.split()[-1] for l in out.splitlines() if len(l.split()) >= 5 and f":{port}" in l.split()[1] and l.split()[-1].isdigit()}
        for pid in pids:
            if int(pid) > 0:
                subprocess.run(f"taskkill /F /PID {pid}", shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except Exception:
        pass

if __name__ == "__main__":
    kill_port(8000)
    kill_port(5173)
    time.sleep(0.5)
    target = next((f"{n}:app" for n in ("main", "app", "server", "run") if (BACKEND_DIR / f"{n}.py").exists()), "main:app")
    front_dir = ROOT / "frontend" if (ROOT / "frontend" / "package.json").exists() else ROOT
    print(f"Starting Backend ({target}) on http://127.0.0.1:8000 ...")
    b = subprocess.Popen([PY_EXE, "-m", "uvicorn", target, "--host", "127.0.0.1", "--port", "8000", "--reload"], cwd=str(BACKEND_DIR))
    print(f"Starting Frontend ({front_dir.name}) on http://localhost:5173 ...")
    f = subprocess.Popen("npm run dev", cwd=str(front_dir), shell=True)
    try:
        b.wait()
        f.wait()
    except KeyboardInterrupt:
        b.terminate()
        f.terminate()
