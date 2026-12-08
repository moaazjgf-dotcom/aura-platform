import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { subAdmins, vipCodes } from "@/db/schema";
import { fail, guard, json, numberId } from "@/lib/api";
import { logEvent, randomCode } from "@/lib/auth";
import { listVipCodes, mapVipCode } from "@/lib/queries";
import type { GradeKey, SubjectKey } from "@/types";

export const dynamic = "force-dynamic";

const SUBJECTS: SubjectKey[] = ["python", "javascript", "finance"];
const GRADES: GradeKey[] = ["grade1", "grade2"];

export async function GET() {
  const { identity, response } = await guard("vipGenerator");
  if (response) return response;
  const codes = await listVipCodes(identity?.role === "sub" ? `sub-${identity?.id}` : undefined);
  return json({ ok: true, vipCodes: codes });
}

export async function POST(request: Request) {
  const { identity, response } = await guard("vipGenerator");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات كود الـ VIP غير صالحة");
  }

  const clientLabel = String(body.clientLabel ?? "").trim();
  if (!clientLabel) return fail("اسم العميل مطلوب");

  let code = String(body.code ?? "").trim().toUpperCase();
  if (body.generate === true || !code) code = randomCode("AURA-VIP");
  const maxAccounts = Math.max(1, Number(body.maxAccounts ?? 10) || 1);

  const allowedSubjects = Array.isArray(body.allowedSubjects)
    ? (body.allowedSubjects as unknown[]).map(String).filter((s): s is SubjectKey => SUBJECTS.includes(s as SubjectKey))
    : SUBJECTS;
  const allowedGrades = Array.isArray(body.allowedGrades)
    ? (body.allowedGrades as unknown[]).map(String).filter((g): g is GradeKey => GRADES.includes(g as GradeKey))
    : GRADES;

  const expiresRaw = String(body.expiresAt ?? "").trim();
  const expiresAt = expiresRaw ? new Date(expiresRaw) : null;
  if (expiresAt && Number.isNaN(expiresAt.getTime())) return fail("تاريخ الانتهاء غير صالح");

  // Sub-admin quota enforcement.
  if (identity?.role === "sub") {
    if (identity.distributedAccounts + maxAccounts > identity.maxTotalAccounts) {
      return fail(
        `تجاوزت الحد المسموح لحسابك: المتبقي ${Math.max(0, identity.maxTotalAccounts - identity.distributedAccounts)} حساب فقط`,
        403,
      );
    }
    await db
      .update(subAdmins)
      .set({ distributedAccounts: sql`${subAdmins.distributedAccounts} + ${maxAccounts}` })
      .where(eq(subAdmins.id, Number(identity.id)));
  }

  const existing = await db.select().from(vipCodes).where(eq(vipCodes.code, code)).limit(1);
  if (existing.length > 0) return fail("هذا الكود مستخدم بالفعل، جرّب كوداً آخر");

  const rows = await db
    .insert(vipCodes)
    .values({
      code,
      clientLabel,
      maxAccounts,
      usedAccounts: 0,
      allowedSubjects: allowedSubjects.length ? allowedSubjects : SUBJECTS,
      allowedGrades: allowedGrades.length ? allowedGrades : GRADES,
      expiresAt,
      active: body.active === undefined ? true : Boolean(body.active),
      ownerId: identity?.role === "sub" ? `sub-${identity?.id}` : "super",
      ownerName: identity?.name ?? "المدير العام",
    })
    .returning();

  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "إنشاء كود VIP", `${code} — ${clientLabel} — ${maxAccounts} حساب`, "success");
  return json({ ok: true, vipCode: mapVipCode(rows[0]) });
}

export async function PUT(request: Request) {
  const { identity, response } = await guard("vipGenerator");
  if (response) return response;
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return fail("بيانات كود الـ VIP غير صالحة");
  }
  const id = numberId(String(body.id ?? ""));
  if (!id) return fail("معرّف الكود مطلوب");
  const patch: Record<string, unknown> = {};
  if (body.clientLabel !== undefined) patch.clientLabel = String(body.clientLabel).trim();
  if (body.maxAccounts !== undefined) patch.maxAccounts = Math.max(1, Number(body.maxAccounts) || 1);
  if (body.active !== undefined) patch.active = Boolean(body.active);
  if (body.usedAccounts !== undefined) patch.usedAccounts = Math.max(0, Number(body.usedAccounts) || 0);
  if (body.code !== undefined) patch.code = String(body.code).trim().toUpperCase();
  if (body.expiresAt !== undefined) {
    const raw = String(body.expiresAt).trim();
    patch.expiresAt = raw ? new Date(raw) : null;
  }
  if (Array.isArray(body.allowedSubjects)) {
    patch.allowedSubjects = (body.allowedSubjects as unknown[])
      .map(String)
      .filter((s): s is SubjectKey => SUBJECTS.includes(s as SubjectKey));
  }
  if (Array.isArray(body.allowedGrades)) {
    patch.allowedGrades = (body.allowedGrades as unknown[])
      .map(String)
      .filter((g): g is GradeKey => GRADES.includes(g as GradeKey));
  }
  if (Object.keys(patch).length === 0) return fail("لا توجد تغييرات لحفظها");
  const rows = await db.update(vipCodes).set(patch).where(eq(vipCodes.id, id)).returning();
  if (rows.length === 0) return fail("الكود غير موجود", 404);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "تعديل كود VIP", rows[0].code, "info");
  return json({ ok: true, vipCode: mapVipCode(rows[0]) });
}

export async function DELETE(request: Request) {
  const { identity, response } = await guard("vipGenerator");
  if (response) return response;
  const url = new URL(request.url);
  const id = numberId(url.searchParams.get("id") ?? "");
  if (!id) return fail("معرّف الكود مطلوب");
  const rows = await db.delete(vipCodes).where(eq(vipCodes.id, id)).returning();
  if (rows.length === 0) return fail("الكود غير موجود", 404);
  const removed = rows[0];
  if (identity?.role === "sub" && removed.ownerId === `sub-${identity.id}`) {
    await db
      .update(subAdmins)
      .set({ distributedAccounts: sql`GREATEST(0, ${subAdmins.distributedAccounts} - ${removed.maxAccounts})` })
      .where(eq(subAdmins.id, Number(identity.id)));
  }
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "حذف كود VIP", removed.code, "warning");
  return json({ ok: true });
}
