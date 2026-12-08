import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orders, pricingPackages } from "@/db/schema";
import { fail, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { getConfig } from "@/lib/config";
import { buildCheckoutLink, nextOrderCode } from "@/lib/checkout";
import { mapOrder } from "@/lib/queries";
import { EGYPT_PHONE_REGEX } from "@/lib/solver-utils";

export const dynamic = "force-dynamic";

/** Public checkout: stores the order and returns the direct Telegram/WhatsApp activation link. */
export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("صيغة الطلب غير صحيحة");
  }

  const packageId = Number(body.packageId ?? 0);
  const studentName = String(body.studentName ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  const channel = body.channel === "whatsapp" ? "whatsapp" : "telegram";

  if (!studentName) return fail("برجاء إدخال الاسم بالكامل");
  if (!EGYPT_PHONE_REGEX.test(phone)) return fail("برجاء إدخال رقم هاتف مصري صحيح يبدأ بـ 010 أو 011 أو 012 أو 015");

  const rows = await db
    .select()
    .from(pricingPackages)
    .where(eq(pricingPackages.id, packageId))
    .limit(1);
  if (rows.length === 0 || !rows[0].active) return fail("الباقة غير متاحة حالياً", 404);
  const pkg = rows[0];

  const config = await getConfig();
  const link = buildCheckoutLink(channel, config, {
    orderCode: "",
    packageName: pkg.name,
    price: pkg.price,
    studentName,
    phone,
  });

  const orderCode = nextOrderCode();
  const created = await db
    .insert(orders)
    .values({
      orderCode,
      packageName: pkg.name,
      price: pkg.price,
      studentName,
      phone,
      channel,
      status: "new",
    })
    .returning();

  const finalLink = buildCheckoutLink(channel, config, {
    orderCode,
    packageName: pkg.name,
    price: pkg.price,
    studentName,
    phone,
  });

  await logEvent(studentName, "student", "طلب اشتراك جديد", `${orderCode} — ${pkg.name} عبر ${channel === "telegram" ? "تليجرام" : "واتساب"}`, "success");

  return json({ ok: true, order: mapOrder(created[0]), link: finalLink || link });
}
