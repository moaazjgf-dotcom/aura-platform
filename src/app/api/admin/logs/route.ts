import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { guard, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { listLogs } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await guard("overview");
  if (response) return response;
  return json({ ok: true, logs: await listLogs(300) });
}

export async function DELETE() {
  const { identity, response } = await guard("overview");
  if (response) return response;
  await db.delete(auditLogs);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "تفريغ سجل العمليات", "تم حذف كل السجلات السابقة", "warning");
  return json({ ok: true });
}
