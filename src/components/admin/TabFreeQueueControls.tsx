"use client";

import { useEffect, useRef, useState } from "react";
import { Hourglass, ListOrdered, RefreshCw, Rocket, Wrench } from "lucide-react";
import {
  AdminCard,
  DangerButton,
  LabeledArea,
  LabeledInput,
  Notice,
  SaveBar,
  SwitchRow,
  TableShell,
  Td,
  Th,
} from "@/components/admin/adminUi";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { createDefaultConfig, GRADE_LABELS, SUBJECT_LABELS, type AppConfigData } from "@/types";

const STATUS_STYLE: Record<string, string> = {
  waiting: "border-amber-400/25 bg-amber-500/10 text-amber-200",
  active: "border-cyan-400/25 bg-cyan-500/10 text-cyan-200",
  done: "border-emerald-400/25 bg-emerald-500/10 text-emerald-200",
  failed: "border-rose-400/25 bg-rose-500/10 text-rose-200",
};

const STATUS_LABEL: Record<string, string> = {
  waiting: "في الانتظار",
  active: "قيد التنفيذ",
  done: "مكتمل",
  failed: "متوقف",
};

export default function TabFreeQueueControls() {
  const { dashboard, saveConfig, mutate, refreshDashboard } = usePlatformStore();
  const [draft, setDraft] = useState<Pick<AppConfigData, "freeSection" | "queue" | "maintenance">>({
    freeSection: dashboard?.config.freeSection ?? createDefaultConfig().freeSection,
    queue: dashboard?.config.queue ?? createDefaultConfig().queue,
    maintenance: dashboard?.config.maintenance ?? createDefaultConfig().maintenance,
  });
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const synced = useRef(false);

  useEffect(() => {
    if (dashboard?.config && !synced.current) {
      synced.current = true;
      setDraft({
        freeSection: dashboard.config.freeSection,
        queue: dashboard.config.queue,
        maintenance: dashboard.config.maintenance,
      });
    }
  }, [dashboard?.config]);

  const save = async () => {
    setBusy(true);
    await saveConfig(draft);
    setBusy(false);
    setDirty(false);
  };

  const resetQueue = async () => {
    const result = await mutate("/api/admin/queue", "DELETE");
    if (result.ok) await refreshDashboard();
  };

  const queue = dashboard?.queue ?? [];
  const waiting = queue.filter((entry) => entry.status === "waiting").length;
  const active = queue.filter((entry) => entry.status === "active").length;

  return (
    <div className="space-y-6">
      <AdminCard title="القسم المجاني" description="إظهار أو إخفاء معالج الحل المجاني من الصفحة الرئيسية بالكامل.">
        <div className="space-y-3">
          <SwitchRow
            label="تفعيل القسم المجاني"
            hint="عند الإيقاف يختفي معالج الحل من الصفحة الرئيسية وتبقى الباقات فقط."
            checked={draft.freeSection.enabled}
            onChange={(next) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, freeSection: { ...prev.freeSection, enabled: next } }));
            }}
          />
          <div className="grid gap-4 md:grid-cols-2">
            <LabeledInput
              label="عنوان القسم"
              value={draft.freeSection.title}
              onChange={(next) => {
                setDirty(true);
                setDraft((prev) => ({ ...prev, freeSection: { ...prev.freeSection, title: next } }));
              }}
            />
            <LabeledInput
              label="الوصف المختصر"
              value={draft.freeSection.subtitle}
              onChange={(next) => {
                setDirty(true);
                setDraft((prev) => ({ ...prev, freeSection: { ...prev.freeSection, subtitle: next } }));
              }}
            />
          </div>
        </div>
      </AdminCard>

      <AdminCard
        title="نظام الدور الفعلي (FIFO)"
        description="طابور حقيقي بالترتيب: كل طالب ينتظر دوره، وحسابات VIP تتجاوز الطابور فوراً."
        action={
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[11px] font-bold text-slate-300">
            <Hourglass className="h-3.5 w-3.5 text-amber-300" />
            {waiting} في الانتظار · {active} قيد التنفيذ
          </span>
        }
      >
        <div className="space-y-3">
          <SwitchRow
            label="تفعيل نظام الدور"
            hint="عند الإيقاف يبدأ كل طالب التنفيذ فوراً بدون انتظار."
            checked={draft.queue.enabled}
            onChange={(next) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, queue: { ...prev.queue, enabled: next } }));
            }}
          />
          <LabeledInput
            label="مدة التهدئة بين كل دور والآخر (بالثواني)"
            type="number"
            dir="ltr"
            hint="فترة راحة قصيرة بعد انتهاء كل طالب قبل بدء الطالب التالي."
            value={draft.queue.cooldownSeconds}
            onChange={(next) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, queue: { ...prev.queue, cooldownSeconds: Math.max(0, Number(next) || 0) } }));
            }}
          />
        </div>
      </AdminCard>

      <AdminCard
        title="مراقبة قائمة الدور الحية"
        description="تابع حالة الطابور لحظة بلحظة، أو صفّره بالكامل لإعادة التشغيل."
        action={<DangerButton onClick={() => void resetQueue()} label="تصفير قائمة الدور" disabled={queue.length === 0} />}
      >
        {queue.length === 0 ? (
          <EmptyState icon={<ListOrdered className="h-5 w-5" />} title="قائمة الدور فارغة" description="لا يوجد أي طالب في الطابور حالياً." />
        ) : (
          <TableShell
            head={
              <tr>
                <Th>#</Th>
                <Th>كود الطالب</Th>
                <Th>المرحلة</Th>
                <Th>المادة</Th>
                <Th>نوع الحساب</Th>
                <Th>الحالة</Th>
                <Th>وقت الدخول</Th>
              </tr>
            }
          >
            {queue.map((entry, index) => (
              <tr key={entry.id} className="transition hover:bg-white/[0.02]">
                <Td className="font-mono text-slate-500">{index + 1}</Td>
                <Td className="font-mono font-bold text-slate-200" >
                  <span dir="ltr">{entry.studentCode}</span>
                </Td>
                <Td>{GRADE_LABELS[entry.grade] ?? entry.grade}</Td>
                <Td>{SUBJECT_LABELS[entry.subject] ?? entry.subject}</Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${entry.isVip ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-white/10 bg-white/5 text-slate-400"}`}>
                    {entry.isVip ? "VIP" : "مجاني"}
                  </span>
                </Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${STATUS_STYLE[entry.status]}`}>
                    {STATUS_LABEL[entry.status] ?? entry.status}
                  </span>
                </Td>
                <Td className="font-mono text-[10px] text-slate-500">
                  <span dir="ltr">{new Date(entry.joinedAt).toLocaleTimeString("ar-EG")}</span>
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </AdminCard>

      <AdminCard title="وضع الصيانة" description="إيقاف المنصة بالكامل عن الطلاب مع رسالة مخصصة تظهر للجميع.">
        <div className="space-y-3">
          <SwitchRow
            label="تفعيل وضع الصيانة"
            hint="لن يتمكن أي طالب من الوصول للمنصة حتى يتم الإيقاف."
            checked={draft.maintenance.enabled}
            onChange={(next) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, maintenance: { ...prev.maintenance, enabled: next } }));
            }}
          />
          <LabeledArea
            label="رسالة الصيانة"
            rows={3}
            value={draft.maintenance.message}
            onChange={(next) => {
              setDirty(true);
              setDraft((prev) => ({ ...prev, maintenance: { ...prev.maintenance, message: next } }));
            }}
          />
          {draft.maintenance.enabled ? (
            <Notice tone="warning">
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5" />
                وضع الصيانة مفعّل الآن — لوحة التحكم فقط هي التي تبقى متاحة لك.
              </span>
            </Notice>
          ) : null}
        </div>
        <SaveBar onSave={() => void save()} busy={busy} dirty={dirty} />
      </AdminCard>

      <div className="flex justify-end">
        <button type="button" onClick={() => void refreshDashboard()} className="aura-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[11px]">
          <RefreshCw className="h-3.5 w-3.5" />
          تحديث البيانات الحية الآن
        </button>
      </div>
    </div>
  );
}
