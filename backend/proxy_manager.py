import os
import time
import urllib.request
import json

_CACHED_PROXY = None
_CACHE_TIME = 0
CACHE_TTL = 600  # يحتفظ بالبروكسي الشغال لمدة 10 دقائق

def _fetch_eg_proxies() -> list[str]:
    proxies = []
    # المصدر 1: ProxyScrape (بروكسيات مصر)
    try:
        url = "https://api.proxyscrape.com/v2/?request=displayproxies&protocol=http&timeout=5000&country=EG&ssl=all&anonymity=all"
        req = urllib.request.urlopen(url, timeout=8)
        for line in req.read().decode("utf-8", errors="ignore").splitlines():
            line = line.strip()
            if ":" in line:
                proxies.append(f"http://{line}")
    except Exception:
        pass

    # المصدر 2: Geonode (بروكسيات مصر)
    try:
        url = "https://proxylist.geonode.com/api/proxy-list?limit=30&page=1&sort_by=lastChecked&sort_type=desc&country=EG&protocols=http%2Chttps"
        req = urllib.request.urlopen(url, timeout=8)
        data = json.loads(req.read().decode("utf-8", errors="ignore"))
        for item in data.get("data", []):
            ip = item.get("ip")
            port = item.get("port")
            if ip and port:
                proxies.append(f"http://{ip}:{port}")
    except Exception:
        pass

    return list(dict.fromkeys(proxies))

def _test_proxy(proxy_url: str) -> bool:
    try:
        handler = urllib.request.ProxyHandler({"http": proxy_url, "https": proxy_url})
        opener = urllib.request.build_opener(handler)
        opener.addheaders = [("User-Agent", "Mozilla/5.0")]
        resp = opener.open("https://egy.app.spx-learning-square.com", timeout=6)
        return resp.status in (200, 301, 302)
    except Exception:
        return False

def get_egypt_proxy(force_refresh: bool = False) -> str | None:
    global _CACHED_PROXY, _CACHE_TIME

    if not force_refresh and _CACHED_PROXY and (time.time() - _CACHE_TIME < CACHE_TTL):
        return _CACHED_PROXY

    candidates = _fetch_eg_proxies()
    print(f"[ProxyManager] Found {len(candidates)} EG candidates, testing...")
    for p in candidates[:25]:
        if _test_proxy(p):
            print(f"[ProxyManager] Working EG proxy selected: {p}")
            _CACHED_PROXY = p
            _CACHE_TIME = time.time()
            return p

    print("[ProxyManager] No working free EG proxy found right now.")
    return None