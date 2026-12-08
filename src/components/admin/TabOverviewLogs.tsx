"use client";

import {
  Activity,
  CircleDollarSign,
  Hourglass,
  KeyRound,
  Package,
  ScrollText,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { AdminCard, DangerButton, Notice, TableShell, Td, Th } from "@/components/admin/adminUi";
import { StatTile } from "@/components/common/ui";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import type { Tone } from "@/types";

const TONE_STYLE: Record<Tone, string> = {
  info: "border-cyan-400/25 bg-cyan-500/10 text-cyan-200",
  success: "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
  warning: "border-amber-400/25 bg-amber-500/10 text-amber-200",
  error: "border-rose-400/25 bg-rose-500/10 text-rose-200",
};

const ACTOR_LABEL: Record<string, string> = {
  super: "المدير العام",
  sub: "مشرف فرعي",
  student: "طالب",
  system: "النظام",
};

export default function TabOverviewLogs() {
  const { dashboard, mutate, refreshDashboard } = usePlatformStore();
  const kpis = dashboard?.kpis ?? {};
  const logs = dashboard?.logs ?? [];

  const clearLogs = async () => {
    const result = await mutate("/api/admin/logs", "DELETE");
    if (result.ok) await refreshDashboard();
  };

  return (
    <div className="space-y-6">
      <AdminCard
        title="مؤشرات المنصة الحية"
        description="لقطة فورية لأداء المنصة — تُحدَّث تلقائياً كل 15 ثانية."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-200">
            <Activity className="h-3.5 w-3.5" />
            متصل
          </span>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile label="حسابات تم حلها" value={kpis.solvedAccounts ?? 0} icon={<TrendingUp className="h-4 w-4" />} tone="emerald" />
          <StatTile label="قيد التنفيذ الآن" value={kpis.running ?? 0} icon={<Activity className="h-4 w-4" />} tone="cyan" />
          <StatTile label="في قائمة الدور" value={kpis.inQueue ?? 0} icon={<Hourglass className="h-4 w-4" />} tone="amber" />
          <StatTile label="إجمالي العمليات" value={kpis.logs ?? 0} icon={<ScrollText className="h-4 w-4" />} tone="violet" />
          <StatTile label="الباقات المنشورة" value={`${kpis.activePackages ?? 0} / ${kpis.packages ?? 0}`} icon={<Package className="h-4 w-4" />} tone="violet" />
          <StatTile label="طلبات الاشتراك" value={kpis.orders ?? 0} icon={<ShoppingBag className="h-4 w-4" />} tone="cyan" />
          <StatTile label="أكواد VIP نشطة" value={`${kpis.activeVipCodes ?? 0} / ${kpis.vipCodes ?? 0}`} icon={<KeyRound className="h-4 w-4" />} tone="emerald" />
          <StatTile label="المشرفون الفرعيون" value={kpis.subAdmins ?? 0} icon={<Users className="h-4 w-4" />} tone="amber" />
          <StatTile
            label="رصيد الحسابات الموزّعة"
            value={`${kpis.quotaUsed ?? 0} / ${kpis.quotaTotal ?? 0}`}
            icon={<KeyRound className="h-4 w-4" />}
            tone="emerald"
          />
          <StatTile label="إجمالي قيمة الطلبات" value={`${kpis.revenue ?? 0} ج`} icon={<CircleDollarSign className="h-4 w-4" />} tone="cyan" />
          <StatTile label="طلبات بانتظار التفعيل" value={kpis.newOrders ?? 0} icon={<ShoppingBag className="h-4 w-4" />} tone="amber" />
          <StatTile label="حالة السجل" value={logs.length ? "نشط" : "فارغ"} icon={<ScrollText className="h-4 w-4" />} tone="violet" />
        </div>
      </AdminCard>

      <AdminCard
        title="سجل العمليات"
        description="سجل تدقيق كامل لكل ما يحدث داخل المنصة — لا يتم تخزين أي كلمات سر نهائياً."
        action={<DangerButton onClick={() => void clearLogs()} label="تفريغ السجل" disabled={logs.length === 0} />}
      >
        {logs.length === 0 ? (
          <EmptyState
            icon={<Trash2 className="h-5 w-5" />}
            title="السجل فارغ تماماً"
            description="لم يتم تسجيل أي عملية بعد. سيظهر هنا كل دخول، وكل عملية حل، وكل تعديل على الإعدادات."
          />
        ) : (
          <>
            <Notice tone="info">
              يعرض السجل آخر {logs.length} عملية. كلمات السر لا تُسجَّل ولا تُخزَّن في أي مكان.
            </Notice>
            <div className="mt-4">
              <TableShell
                head={
                  <tr>
                    <Th>الوقت</Th>
                    <Th>الجهة</Th>
                    <Th>العملية</Th>
                    <Th>التفاصيل</Th>
                    <Th>الحالة</Th>
                  </tr>
                }
              >
                {logs.map((log) => (
                  <tr key={log.id} className="transition hover:bg-white/[0.02]">
                    <Td className="whitespace-nowrap font-mono text-[10px] text-slate-500" >
                      <span dir="ltr">{new Date(log.createdAt).toLocaleString("ar-EG")}</span>
                    </Td>
                    <Td>
                      <span className="font-bold text-slate-200">{log.actor}</span>
                      <span className="mr-2 text-[10px] text-slate-500">{ACTOR_LABEL[log.actorType] ?? log.actorType}</span>
                    </Td>
                    <Td className="font-semibold text-slate-200">{log.action}</Td>
                    <Td className="max-w-[380px] text-slate-400">{log.detail || "—"}</Td>
                    <Td>
                      <span className={`inline-block rounded-full border px-2.5 py-1 text-[10px] font-black ${TONE_STYLE[log.tone]}`}>
                        {log.tone === "success" ? "نجحت" : log.tone === "warning" ? "تنبيه" : log.tone === "error" ? "فشلت" : "معلومة"}
                      </span>
                    </Td>
                  </tr>
                ))}
              </TableShell>
            </div>
          </>
        )}
      </AdminCard>
    </div>
  );
}
