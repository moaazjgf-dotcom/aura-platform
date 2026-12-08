import { json } from "@/lib/api";
import { currentAdmin, logEvent, setAdminCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const identity = await currentAdmin();
  await setAdminCookie(null);
  if (identity) {
    await logEvent(identity.name, identity.role, "الخروج من لوحة التحكم", "تم إنهاء الجلسة والعودة للمنصة", "info");
  }
  return json({ ok: true });
}
