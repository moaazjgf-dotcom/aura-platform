"use client";

import { useState } from "react";
import { Plus, ShieldCheck, Shuffle, UserCog, Users } from "lucide-react";
import {
  AdminCard,
  DangerButton,
  GhostButton,
  LabeledInput,
  Notice,
  PrimaryButton,
  SwitchRow,
  TableShell,
  Td,
  Th,
} from "@/components/admin/adminUi";
import { CopyButton } from "@/components/common/ui";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import type { PermissionKey } from "@/types";

const PERMISSION_LABELS: { key: PermissionKey; label: string }[] = [
  { key: "overview", label: "النظرة العامة وسجل العمليات" },
  { key: "curriculum", label: "التحكم في المراحل والمواد" },
  { key: "freeQueue", label: "القسم المجاني ونظام الدور" },
  { key: "vipGenerator", label: "مولد أكواد وروابط VIP" },
  { key: "pricing", label: "الباقات وروابط التليجرام والواتساب" },
  { key: "branding", label: "الهوية والفوتر" },
];

function randomSecret() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `AURA-SUB-${out}`;
}

export default function TabSubAdmins() {
  const { dashboard, identity, mutate, refreshDashboard } = usePlatformStore();
  const list = dashboard?.subAdmins ?? [];

  const [name, setName] = useState("");
  const [secretCode, setSecretCode] = useState("");
  const [maxTotalAccounts, setMaxTotalAccounts] = useState(50);
  const [permissions, setPermissions] = useState<PermissionKey[]>(["overview", "vipGenerator"]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const isSuper = identity?.role === "super";

  const togglePermission = (key: PermissionKey) =>
    setPermissions((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));

  const create = async () => {
    if (!name.trim()) {
      setNotice({ tone: "error", text: "أدخل اسم المشرف" });
      return;
    }
    setBusy(true);
    setNotice(null);
    const result = await mutate("/api/admin/sub-admins", "POST", {
      name: name.trim(),
      secretCode: secretCode.trim() || undefined,
      generate: !secretCode.trim(),
      maxTotalAccounts,
      permissions,
    });
    setBusy(false);
    if (!result.ok) {
      setNotice({ tone: "error", text: result.error ?? "تعذّر إنشاء المشرف" });
      return;
    }
    const created = result.data?.subAdmin as { secretCode?: string } | undefined;
    setNotice({ tone: "success", text: `تم إنشاء المشرف — كود الدخول السري: ${created?.secretCode ?? secretCode}` });
    setName("");
    setSecretCode("");
    await refreshDashboard();
  };

  const toggleActive = async (id: number, next: boolean) => {
    await mutate("/api/admin/sub-admins", "PUT", { id, active: next });
    await refreshDashboard();
  };

  const remove = async (id: number) => {
    await mutate(`/api/admin/sub-admins?id=${id}`, "DELETE");
    await refreshDashboard();
  };

  if (!isSuper) {
    return (
      <AdminCard title="إدارة المشرفين">
        <Notice tone="warning">هذا القسم متاح للمدير العام فقط.</Notice>
      </AdminCard>
    );
  }

  return (
    <div className="space-y-6">
      <AdminCard
        title="إضافة مشرف / موزّع جديد"
        description="أنشئ حساب مشرف فرعي بكود دخول سري مستقل، وحدد سقف الحسابات التي يمكنه توزيعها وصلاحياته بدقة."
      >
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <LabeledInput label="اسم المشرف" value={name} onChange={setName} placeholder="مثال: موزّع القاهرة" />
          <div>
            <LabeledInput
              label="كود الدخول السري للمشرف"
              value={secretCode}
              onChange={(next) => setSecretCode(next.toUpperCase())}
              dir="ltr"
              placeholder="اتركه فارغاً للتوليد التلقائي"
              hint="يُدخله المشرف في زر «دخول VIP بكود» للدخول مباشرة إلى لوحته."
            />
            <div className="mt-2">
              <GhostButton onClick={() => setSecretCode(randomSecret())}>
                <Shuffle className="h-3.5 w-3.5" />
                توليد كود سري
              </GhostButton>
            </div>
          </div>
          <LabeledInput
            label="إجمالي الحسابات القابلة للتوزيع"
            type="number"
            dir="ltr"
            value={maxTotalAccounts}
            onChange={(next) => setMaxTotalAccounts(Math.max(0, Number(next) || 0))}
            hint="سقف صارم لا يمكن للمشرف تجاوزه عند إنشاء أكواد VIP."
          />
        </div>

        <div className="mt-5">
          <p className="mb-3 text-xs font-bold text-slate-300">الصلاحيات</p>
          <div className="grid gap-3 md:grid-cols-2">
            {PERMISSION_LABELS.map((permission) => (
              <SwitchRow
                key={permission.key}
                label={permission.label}
                checked={permissions.includes(permission.key)}
                onChange={() => togglePermission(permission.key)}
              />
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-6 text-slate-500">
            أقسام «المشرفون»، «السيرفر والروابط»، و«ملفات الدروس والامتحانات» تبقى حصرية للمدير العام دائماً.
          </p>
        </div>

        <div className="mt-5">
          <PrimaryButton onClick={() => void create()} disabled={busy}>
            <Plus className="h-3.5 w-3.5" />
            {busy ? "جارٍ الإنشاء..." : "إنشاء المشرف"}
          </PrimaryButton>
        </div>
      </AdminCard>

      <AdminCard title="المشرفون والموزّعون" description="كل الحسابات الفرعية مع سقف التوزيع والصلاحيات الممنوحة.">
        {list.length === 0 ? (
          <EmptyState icon={<Users className="h-5 w-5" />} title="لا يوجد مشرفون بعد" description="أضف أول مشرف فرعي من النموذج بالأعلى." />
        ) : (
          <TableShell
            head={
              <tr>
                <Th>الاسم</Th>
                <Th>كود الدخول السري</Th>
                <Th>الحسابات الموزّعة</Th>
                <Th>الصلاحيات</Th>
                <Th>الحالة</Th>
                <Th>إجراءات</Th>
              </tr>
            }
          >
            {list.map((item) => (
              <tr key={item.id} className="transition hover:bg-white/[0.02]">
                <Td className="font-bold text-slate-100">{item.name}</Td>
                <Td>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-cyan-200" dir="ltr">{item.secretCode}</span>
                    <CopyButton value={item.secretCode} label="" />
                  </div>
                </Td>
                <Td>
                  <span className="font-mono text-emerald-200">{item.distributedAccounts}</span>
                  <span className="font-mono text-slate-500"> / {item.maxTotalAccounts}</span>
                </Td>
                <Td className="max-w-[240px]">
                  <div className="flex flex-wrap gap-1">
                    {item.permissions.map((permission) => (
                      <span key={permission} className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {PERMISSION_LABELS.find((entry) => entry.key === permission)?.label ?? permission}
                      </span>
                    ))}
                  </div>
                </Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${item.active ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}`}>
                    {item.active ? "نشط" : "موقوف"}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void toggleActive(item.id, !item.active)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/10"
                    >
                      <UserCog className="h-3 w-3" />
                      {item.active ? "إيقاف" : "تفعيل"}
                    </button>
                    <DangerButton onClick={() => void remove(item.id)} />
                  </div>
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </AdminCard>

      <AdminCard title="ملاحظة أمنية">
        <Notice tone="info">
          <span className="inline-flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            لا يوجد أي رابط أو زر عام للوحة التحكم. الدخول يتم فقط عبر كود الدخول السري من زر «دخول VIP بكود»، أو الإيماءة السرية، أو اختصار لوحة المفاتيح.
          </span>
        </Notice>
      </AdminCard>
    </div>
  );
}
