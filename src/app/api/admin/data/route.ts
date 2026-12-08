import { guard, json } from "@/lib/api";
import {
  getCurriculumStatus,
  getKpis,
  listLogs,
  listOrders,
  listPackages,
  listQueue,
  listSubAdmins,
  listVipCodes,
} from "@/lib/queries";
import { getConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const { identity, response } = await guard();
  if (response) return response;
  const [config, kpis, packages, orders, vip, subs, logs, queue, curriculum] = await Promise.all([
    getConfig(),
    getKpis(),
    listPackages(true),
    listOrders(),
    listVipCodes(identity?.role === "sub" ? `sub-${identity?.id}` : undefined),
    identity?.role === "super" ? listSubAdmins() : Promise.resolve([]),
    listLogs(200),
    listQueue(),
    getCurriculumStatus(),
  ]);
  return json({ ok: true, config, kpis, packages, orders, vipCodes: vip, subAdmins: subs, logs, queue, curriculum });
}
