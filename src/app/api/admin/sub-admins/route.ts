import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { subAdmins, vipCodes } from "@/db/schema";
import { ALL_PERMISSIONS, logEvent, randomCode } from "@/lib/auth";
import { fail, guard, json, numberId } from "@/lib/api";
import { listSubAdmins, mapSubAdmin } from "@/lib/queries";
import type { PermissionKey } from "@/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await guard("subAdmins");
  if (response) return response;
  return json({ ok: true, subAdmins: await listSubAdmins(), permissions: ALL_PERMISSIONS });
}

export async function POST(request: Request) {
  const { identity, response } = await guard("subAdmins");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات المشرف غير صالحة");
  }
  const name = String(body.name ?? "").trim();
  if (!name) return fail("اسم المشرف مطلوب");
  let secretCode = String(body.secretCode ?? "").trim().toUpperCase();
  if (!secretCode || body.generate === true) secretCode = randomCode("AURA-SUB");
  const maxTotalAccounts = Math.max(0, Number(body.maxTotalAccounts ?? 0) || 0);
  const permissions = Array.isArray(body.permissions)
    ? (body.permissions as unknown[])
        .map(String)
        .filter((p): p is PermissionKey => (ALL_PERMISSIONS as string[]).includes(p) && p !== "subAdmins")
    : (["overview", "vipGenerator"] as PermissionKey[]);

  const existing = await db.select().from(subAdmins).where(eq(subAdmins.secretCode, secretCode)).limit(1);
  if (existing.length > 0) return fail("كود الدخول السري مستخدم بالفعل");

  const rows = await db
    .insert(subAdmins)
    .values({ name, secretCode, maxTotalAccounts, distributedAccounts: 0, permissions, active: true })
    .returning();
  await logEvent(identity?.name ?? "admin", "super", "إضافة مشرف جديد", `${name} — ${secretCode} — حد ${maxTotalAccounts} حساب`, "success");
  return json({ ok: true, subAdmin: mapSubAdmin(rows[0]) });
}

export async function PUT(request: Request) {
  const { identity, response } = await guard("subAdmins");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات المشرف غير صالحة");
  }
  const id = numberId(String(body.id ?? ""));
  if (!id) return fail("معرّف المشرف مطلوب");
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = String(body.name).trim();
  if (body.secretCode !== undefined) patch.secretCode = String(body.secretCode).trim().toUpperCase();
  if (body.maxTotalAccounts !== undefined) patch.maxTotalAccounts = Math.max(0, Number(body.maxTotalAccounts) || 0);
  if (body.active !== undefined) patch.active = Boolean(body.active);
  if (Array.isArray(body.permissions)) {
    patch.permissions = (body.permissions as unknown[])
      .map(String)
      .filter((p): p is PermissionKey => (ALL_PERMISSIONS as string[]).includes(p) && p !== "subAdmins");
  }
  if (Object.keys(patch).length === 0) return fail("لا توجد تغييرات لحفظها");
  const rows = await db.update(subAdmins).set(patch).where(eq(subAdmins.id, id)).returning();
  if (rows.length === 0) return fail("المشرف غير موجود", 404);
  await logEvent(identity?.name ?? "admin", "super", "تعديل مشرف", rows[0].name, "info");
  return json({ ok: true, subAdmin: mapSubAdmin(rows[0]) });
}

export async function DELETE(request: Request) {
  const { identity, response } = await guard("subAdmins");
  if (response) return response;
  const url = new URL(request.url);
  const id = numberId(url.searchParams.get("id") ?? "");
  if (!id) return fail("معرّف المشرف مطلوب");
  const rows = await db.delete(subAdmins).where(eq(subAdmins.id, id)).returning();
  if (rows.length === 0) return fail("المشرف غير موجود", 404);
  await db.delete(vipCodes).where(eq(vipCodes.ownerId, `sub-${id}`));
  await db.update(subAdmins).set({ distributedAccounts: sql`${subAdmins.distributedAccounts}` }).where(eq(subAdmins.id, id));
  await logEvent(identity?.name ?? "admin", "super", "حذف مشرف", rows[0].name, "warning");
  return json({ ok: true });
}
