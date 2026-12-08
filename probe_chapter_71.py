import json
import pathlib
import httpx

base_dir = pathlib.Path("backend")
print("Checking files in backend...")
for name in ["sprix_all_correct_answers.json", "debug_sprix.json"]:
    fp = base_dir / name
    if fp.exists():
        print(f"Found {name}: {fp.stat().st_size} bytes")

ext_dir = base_dir / "curriculum_json" / "finance" / "extracted_answers"
if ext_dir.exists():
    files = list(ext_dir.glob("*.json"))
    print(f"Found {len(files)} file(s) in extracted_answers:", [f.name for f in files])

print("\nTip: paste your Bearer token or cookie if prompted, or press Enter to inspect local files only.")
token = input("Authorization Bearer token (optional, Enter to skip): ").strip()
cookie = input("Cookie header (optional, Enter to skip): ").strip()

if not token and not cookie:
    print("No token/cookie provided — finished local inspection safely with zero changes.")
    raise SystemExit(0)

headers = {
    "Accept": "application/json, text/plain, */*",
    "Content-Type": "application/json",
    "Origin": "https://egy.app.spx-learning-square.com",
    "Referer": "https://egy.app.spx-learning-square.com/subjects/7/curriculum",
}
if token:
    headers["Authorization"] = token if token.lower().startswith("bearer ") else f"Bearer {token}"
if cookie:
    headers["Cookie"] = cookie

origin = "https://egy.app.spx-learning-square.com"
probes = [
    ("GET", "/api/v1/subjects/7/curriculum", None),
    ("GET", "/api/v1/chapters/71", None),
    ("POST", "/api/v1/chapters/71/start", {}),
    ("POST", "/api/v1/chapters/71/unlock", {}),
    ("POST", "/api/v1/chapters/71/complete", {}),
]

with httpx.Client(base_url=origin, headers=headers, timeout=15.0) as client:
    for method, path, body in probes:
        try:
            r = client.get(path) if method == "GET" else client.post(path, json=body)
            snippet = (r.text or "").strip().replace("\n", " ")[:220]
            print(f"{method} {path} -> {r.status_code} | {snippet}")
        except Exception as exc:
            print(f"{method} {path} -> EXC: {exc}")
