import { NextResponse } from "next/server";

// إجبار Vercel على تشغيل الدالة من سيرفر دبي (الشرق الأوسط)
export const preferredRegion = "dxb1";
export const dynamic = "force-dynamic";

export async function GET() {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "text/html,application/json,*/*",
  };

  const results: Record<string, any> = {};

  for (const [name, url] of [
    ["qureo_portal", "https://me-portal.qureo.education/login"],
    ["qureo_study", "https://me-tp.qureo.education/"],
    ["sprix_finance", "https://egy.app.spx-learning-square.com/login"],
  ]) {
    try {
      const res = await fetch(url, { headers, redirect: "manual" });
      results[name] = {
        status: res.status,
        ok: res.status !== 403,
        region: process.env.VERCEL_REGION || "unknown",
      };
    } catch (err: any) {
      results[name] = { error: err?.message || "fetch_failed" };
    }
  }

  return NextResponse.json(results);
}