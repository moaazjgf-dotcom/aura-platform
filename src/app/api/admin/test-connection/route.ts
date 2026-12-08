import { guard, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Live server connection test — pings GET {backend_api_url}/api/health and reports latency. */
export async function POST(request: Request) {
  const { identity, response } = await guard("endpoints");
  if (response) return response;

  let body: { url?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const config = await getConfig();
  const raw = (body.url ?? config.endpoints.backendApiUrl ?? "").trim().replace(/\/+$/, "");
  if (!raw) {
    return json({
      ok: false,
      connected: false,
      latency_ms: 0,
      message: "أدخل رابط السيرفر أولاً ثم اضغط زر التحقق",
    });
  }

  const target = `${raw}/api/health`;
  const started = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(target, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    const latency = Date.now() - started;
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    const connected = res.ok;
    await logEvent(
      identity?.name ?? "admin",
      identity?.role ?? "sub",
      "اختبار الاتصال بالسيرفر",
      `${target} — ${connected ? "نجح" : "فشل"} في ${latency} مللي ثانية`,
      connected ? "success" : "error",
    );
    return json({
      ok: true,
      connected,
      latency_ms: latency,
      status_code: res.status,
      message: connected
        ? `السيرفر متصل ويستجيب بشكل سليم (${latency} مللي ثانية)`
        : `السيرفر رد بحالة ${res.status} — تحقق من الرابط`,
      payload,
    });
  } catch (error) {
    const latency = Date.now() - started;
    await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "اختبار الاتصال بالسيرفر", `${target} — تعذّر الوصول`, "error");
    return json({
      ok: true,
      connected: false,
      latency_ms: latency,
      message: `تعذّر الوصول للسيرفر: ${error instanceof Error ? error.message : "خطأ غير معروف"}`,
    });
  }
}
