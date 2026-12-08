import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { orders } from "@/db/schema";
import { fail, guard, json, numberId } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { mapOrder } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await guard("pricing");
  if (response) return response;
  const rows = await db.select().from(orders).orderBy(desc(orders.id)).limit(300);
  return json({ ok: true, orders: rows.map(mapOrder) });
}

export async function PUT(request: Request) {
  const { identity, response } = await guard("pricing");
  if (response) return response;
  let body: { id?: unknown; status?: unknown } = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات الطلب غير صالحة");
  }
  const id = numberId(String(body.id ?? ""));
  const status = String(body.status ?? "");
  if (!id || !["new", "activated", "cancelled"].includes(status)) {
    return fail("بيانات الطلب غير مكتملة");
  }
  const rows = await db.update(orders).set({ status }).where(eq(orders.id, id)).returning();
  if (rows.length === 0) return fail("الطلب غير موجود", 404);
  await logEvent(
    identity?.name ?? "admin",
    identity?.role ?? "sub",
    "تحديث حالة طلب",
    `${rows[0].orderCode} → ${status}`,
    "info",
  );
  return json({ ok: true, order: mapOrder(rows[0]) });
}

export async function DELETE(request: Request) {
  const { identity, response } = await guard("pricing");
  if (response) return response;
  const url = new URL(request.url);
  const id = numberId(url.searchParams.get("id") ?? "");
  if (!id) return fail("معرّف الطلب مطلوب");
  const rows = await db.delete(orders).where(eq(orders.id, id)).returning();
  if (rows.length === 0) return fail("الطلب غير موجود", 404);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "حذف طلب", rows[0].orderCode, "warning");
  return json({ ok: true });
}
