import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pricingPackages } from "@/db/schema";
import { fail, guard, json, numberId } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { listPackages, mapPackage } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await guard("pricing");
  if (response) return response;
  return json({ ok: true, packages: await listPackages(true) });
}

export async function POST(request: Request) {
  const { identity, response } = await guard("pricing");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات الباقة غير صالحة");
  }
  const name = String(body.name ?? "").trim();
  if (!name) return fail("اسم الباقة مطلوب");
  const rows = await db
    .insert(pricingPackages)
    .values({
      name,
      description: String(body.description ?? "").trim(),
      price: Math.max(0, Number(body.price ?? 0) || 0),
      accounts: Math.max(1, Number(body.accounts ?? 1) || 1),
      durationLabel: String(body.durationLabel ?? "").trim(),
      highlights: Array.isArray(body.highlights)
        ? (body.highlights as unknown[]).map((item) => String(item)).filter(Boolean)
        : String(body.highlights ?? "")
            .split("\n")
            .map((item) => item.trim())
            .filter(Boolean),
      featured: Boolean(body.featured),
      active: body.active === undefined ? true : Boolean(body.active),
      sortOrder: Number(body.sortOrder ?? 0) || 0,
    })
    .returning();
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "إضافة باقة جديدة", `${name} — ${rows[0].price} جنيه`, "success");
  return json({ ok: true, package: mapPackage(rows[0]) });
}

export async function PUT(request: Request) {
  const { identity, response } = await guard("pricing");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات الباقة غير صالحة");
  }
  const id = numberId(String(body.id ?? ""));
  if (!id) return fail("معرّف الباقة مطلوب");
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = String(body.name).trim();
  if (body.description !== undefined) patch.description = String(body.description).trim();
  if (body.price !== undefined) patch.price = Math.max(0, Number(body.price) || 0);
  if (body.accounts !== undefined) patch.accounts = Math.max(1, Number(body.accounts) || 1);
  if (body.durationLabel !== undefined) patch.durationLabel = String(body.durationLabel).trim();
  if (body.highlights !== undefined) {
    patch.highlights = Array.isArray(body.highlights)
      ? (body.highlights as unknown[]).map((item) => String(item)).filter(Boolean)
      : String(body.highlights)
          .split("\n")
          .map((item) => item.trim())
          .filter(Boolean);
  }
  if (body.featured !== undefined) patch.featured = Boolean(body.featured);
  if (body.active !== undefined) patch.active = Boolean(body.active);
  if (body.sortOrder !== undefined) patch.sortOrder = Number(body.sortOrder) || 0;
  if (Object.keys(patch).length === 0) return fail("لا توجد تغييرات لحفظها");
  const rows = await db
    .update(pricingPackages)
    .set(patch)
    .where(and(eq(pricingPackages.id, id)))
    .returning();
  if (rows.length === 0) return fail("الباقة غير موجودة", 404);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "تعديل باقة", rows[0].name, "info");
  return json({ ok: true, package: mapPackage(rows[0]) });
}

export async function DELETE(request: Request) {
  const { identity, response } = await guard("pricing");
  if (response) return response;
  const url = new URL(request.url);
  const id = numberId(url.searchParams.get("id") ?? "");
  if (!id) return fail("معرّف الباقة مطلوب");
  const rows = await db.delete(pricingPackages).where(eq(pricingPackages.id, id)).returning();
  if (rows.length === 0) return fail("الباقة غير موجودة", 404);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "حذف باقة", rows[0].name, "warning");
  return json({ ok: true });
}
