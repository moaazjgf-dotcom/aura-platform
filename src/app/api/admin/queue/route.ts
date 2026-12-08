import { db } from "@/db";
import { queueEntries } from "@/db/schema";
import { guard, json } from "@/lib/api";
import { logEvent } from "@/lib/auth";
import { listQueue } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  const { response } = await guard("freeQueue");
  if (response) return response;
  return json({ ok: true, queue: await listQueue() });
}

/** Live queue reset — clears waiting/finished entries and releases the active turn. */
export async function DELETE() {
  const { identity, response } = await guard("freeQueue");
  if (response) return response;
  await db.delete(queueEntries);
  await logEvent(identity?.name ?? "admin", identity?.role ?? "sub", "تصفير نظام الدور", "تم إفراغ قائمة الانتظار بالكامل", "warning");
  return json({ ok: true });
}
