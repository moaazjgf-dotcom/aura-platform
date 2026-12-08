import { eq } from "drizzle-orm";
import { db } from "@/db";
import { vipCodes } from "@/db/schema";
import { json, fail } from "@/lib/api";
import { createSessionToken, logEvent, resolveAdminCode, setAdminCookie } from "@/lib/auth";
import { mapVipCode } from "@/lib/queries";

export const dynamic = "force-dynamic";

/**
 * Dual-purpose VIP box endpoint.
 * - Master admin secret code  -> silently unlocks the internal Super Admin dashboard
 * - Sub-admin secret code     -> silently unlocks the internal Sub-Admin dashboard
 * - Anything else             -> validated as a student VIP access code
 */
export async function POST(request: Request) {
  let body: { code?: string } = {};
  try {
    body = await request.json();
  } catch {
    return fail("صيغة الطلب غير صحيحة");
  }

  const code = String(body.code ?? "").trim();
  if (!code) return fail("أدخل كود الدخول الخاص بك");

  const identity = await resolveAdminCode(code);
  if (identity) {
    const token = createSessionToken(identity);
    await setAdminCookie(token);
    await logEvent(
      identity.name,
      identity.role,
      "فتح لوحة التحكم الداخلية",
      identity.role === "super" ? "دخول المدير العام عبر كود الدخول السري" : "دخول مشرف فرعي عبر كود الدخول السري",
      "success",
    );
    return json({ ok: true, kind: "admin", identity, token });
  }

  const rows = await db.select().from(vipCodes).where(eq(vipCodes.code, code.toUpperCase())).limit(1);
  if (rows.length === 0) {
    await logEvent("زائر", "student", "محاولة دخول VIP فاشلة", `كود غير موجود`, "warning");
    return fail("كود الدخول غير صحيح أو غير مفعّل");
  }

  const row = rows[0];
  if (!row.active) return fail("هذا الكود موقوف مؤقتاً، تواصل مع الدعم");
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) return fail("انتهت صلاحية هذا الكود");
  if (row.usedAccounts >= row.maxAccounts) return fail("استُنفدت حسابات هذا الكود بالكامل");

  const vip = mapVipCode(row);
  await logEvent(vip.clientLabel || vip.code, "student", "دخول VIP ناجح", `المتبقي ${vip.maxAccounts - vip.usedAccounts} من ${vip.maxAccounts}`, "success");
  return json({ ok: true, kind: "vip", vip });
}
