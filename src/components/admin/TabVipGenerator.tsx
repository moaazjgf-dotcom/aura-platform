"use client";

import { useState } from "react";
import { Copy, KeyRound, Link2, Pause, Play, Plus, Shuffle } from "lucide-react";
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
import {
  GRADE_LABELS,
  SUBJECT_LABELS,
  type GradeKey,
  type SubjectKey,
} from "@/types";

function randomVipCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `AURA-VIP-${out}`;
}

export default function TabVipGenerator() {
  const { dashboard, identity, mutate, refreshDashboard } = usePlatformStore();
  const codes = dashboard?.vipCodes ?? [];

  const [clientLabel, setClientLabel] = useState("");
  const [code, setCode] = useState("");
  const [maxAccounts, setMaxAccounts] = useState(10);
  const [expiresAt, setExpiresAt] = useState("");
  const [active, setActive] = useState(true);
  const [subjects, setSubjects] = useState<SubjectKey[]>(["python", "javascript", "finance"]);
  const [grades, setGrades] = useState<GradeKey[]>(["grade1", "grade2"]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const remainingCap = identity?.role === "sub" ? Math.max(0, identity.maxTotalAccounts - identity.distributedAccounts) : null;

  const create = async () => {
    if (!clientLabel.trim()) {
      setNotice({ tone: "error", text: "أدخل اسم العميل أولاً" });
      return;
    }
    setBusy(true);
    setNotice(null);
    const result = await mutate("/api/admin/vip-codes", "POST", {
      clientLabel: clientLabel.trim(),
      code: code.trim() || undefined,
      generate: !code.trim(),
      maxAccounts,
      expiresAt,
      active,
      allowedSubjects: subjects,
      allowedGrades: grades,
    });
    setBusy(false);
    if (!result.ok) {
      setNotice({ tone: "error", text: result.error ?? "تعذّر إنشاء الكود" });
      return;
    }
    const created = (result.data?.vipCode ?? null) as { code?: string } | null;
    setNotice({ tone: "success", text: `تم إنشاء الكود ${created?.code ?? ""} بنجاح` });
    setClientLabel("");
    setCode("");
    setExpiresAt("");
    await refreshDashboard();
  };

  const toggleActive = async (id: number, next: boolean) => {
    await mutate("/api/admin/vip-codes", "PUT", { id, active: next });
    await refreshDashboard();
  };

  const remove = async (id: number) => {
    await mutate(`/api/admin/vip-codes?id=${id}`, "DELETE");
    await refreshDashboard();
  };

  const shareLink = (value: string) =>
    `${typeof window !== "undefined" ? window.location.origin : ""}/?vip=${encodeURIComponent(value)}`;

  const instructions = (value: string, label: string) =>
    `مرحباً ${label || "بك"}، هذا كود الدخول الخاص بك في منصة أورا: ${value}\n` +
    `طريقة الاستخدام: افتح المنصة ثم اضغط زر "دخول VIP بكود" وأدخل الكود، وسيتم فتح مساحة العمل الخاصة بك مع رصيد حساباتك.`;

  const toggleSubject = (key: SubjectKey) =>
    setSubjects((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  const toggleGrade = (key: GradeKey) =>
    setGrades((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));

  return (
    <div className="space-y-6">
      <AdminCard
        title="إنشاء كود VIP جديد"
        description="أنشئ كود دخول مميزاً لكل عميل مع تحديد رصيد الحسابات والمواد المسموحة وتاريخ الانتهاء."
        action={
          remainingCap !== null ? (
            <span className="rounded-full border border-amber-400/25 bg-amber-500/10 px-3 py-1 text-[11px] font-bold text-amber-200">
              المتاح لك: {remainingCap} حساب
            </span>
          ) : null
        }
      >
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <LabeledInput label="اسم العميل / الجهة" value={clientLabel} onChange={setClientLabel} placeholder="مثال: مركز النخبة" />
          <div>
            <LabeledInput
              label="كود الدخول VIP"
              value={code}
              onChange={(next) => setCode(next.toUpperCase())}
              dir="ltr"
              placeholder="اتركه فارغاً للتوليد التلقائي"
              hint="يُستخدم في زر «دخول VIP بكود» في الواجهة العامة."
            />
            <div className="mt-2 flex gap-2">
              <GhostButton onClick={() => setCode(randomVipCode())}>
                <Shuffle className="h-3.5 w-3.5" />
                توليد كود عشوائي
              </GhostButton>
            </div>
          </div>
          <LabeledInput
            label="الحد الأقصى لعدد الحسابات"
            type="number"
            dir="ltr"
            value={maxAccounts}
            onChange={(next) => setMaxAccounts(Math.max(1, Number(next) || 1))}
          />
          <LabeledInput
            label="تاريخ الانتهاء (اختياري)"
            type="date"
            dir="ltr"
            value={expiresAt}
            onChange={setExpiresAt}
          />
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <p className="mb-2 text-xs font-bold text-slate-300">المواد المسموحة</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(SUBJECT_LABELS) as SubjectKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleSubject(key)}
                  className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition ${
                    subjects.includes(key)
                      ? "border-cyan-400/45 bg-cyan-500/12 text-cyan-100"
                      : "border-white/10 bg-white/[0.02] text-slate-500"
                  }`}
                >
                  {SUBJECT_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-bold text-slate-300">المراحل المسموحة</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(GRADE_LABELS) as GradeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleGrade(key)}
                  className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition ${
                    grades.includes(key)
                      ? "border-violet-400/45 bg-violet-500/12 text-violet-100"
                      : "border-white/10 bg-white/[0.02] text-slate-500"
                  }`}
                >
                  {GRADE_LABELS[key]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5">
          <SwitchRow label="الكود مفعّل" hint="يمكن إيقاف الكود مؤقتاً دون حذفه." checked={active} onChange={setActive} />
        </div>

        <div className="mt-5">
          <PrimaryButton onClick={() => void create()} disabled={busy}>
            <Plus className="h-3.5 w-3.5" />
            {busy ? "جارٍ الإنشاء..." : "إنشاء الكود"}
          </PrimaryButton>
        </div>
      </AdminCard>

      <AdminCard title="أكواد VIP الصادرة" description="إدارة كاملة لكل الأكواد: إيقاف، تفعيل، نسخ، وحذف.">
        {codes.length === 0 ? (
          <EmptyState icon={<KeyRound className="h-5 w-5" />} title="لا توجد أكواد VIP بعد" description="ابدأ بإنشاء أول كود من النموذج بالأعلى." />
        ) : (
          <TableShell
            head={
              <tr>
                <Th>الكود</Th>
                <Th>العميل</Th>
                <Th>الرصيد</Th>
                <Th>المواد</Th>
                <Th>الانتهاء</Th>
                <Th>الحالة</Th>
                <Th>إجراءات</Th>
              </tr>
            }
          >
            {codes.map((item) => (
              <tr key={item.id} className="transition hover:bg-white/[0.02]">
                <Td>
                  <span className="font-mono font-black text-white" dir="ltr">{item.code}</span>
                </Td>
                <Td className="font-bold text-slate-200">{item.clientLabel || "—"}</Td>
                <Td>
                  <span className="font-mono text-emerald-200">
                    {Math.max(0, item.maxAccounts - item.usedAccounts)} / {item.maxAccounts}
                  </span>
                </Td>
                <Td className="max-w-[220px]">
                  <div className="flex flex-wrap gap-1">
                    {(item.allowedSubjects.length ? item.allowedSubjects : (Object.keys(SUBJECT_LABELS) as SubjectKey[])).map((key) => (
                      <span key={key} className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {SUBJECT_LABELS[key]}
                      </span>
                    ))}
                  </div>
                </Td>
                <Td className="font-mono text-[10px] text-slate-500">
                  {item.expiresAt ? <span dir="ltr">{new Date(item.expiresAt).toLocaleDateString("ar-EG")}</span> : "بدون انتهاء"}
                </Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${item.active ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}`}>
                    {item.active ? "مفعّل" : "موقوف"}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CopyButton value={item.code} label="نسخ الكود" />
                    <CopyButton value={instructions(item.code, item.clientLabel)} label="نسخ التعليمات" />
                    <CopyButton value={shareLink(item.code)} label="نسخ الرابط" />
                    <button
                      type="button"
                      onClick={() => void toggleActive(item.id, !item.active)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-bold text-slate-300 transition hover:bg-white/10"
                    >
                      {item.active ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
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

      <AdminCard title="رابط المشاركة المباشر" description="رابط يفتح المنصة ويقبل كود الدخول تلقائياً.">
        <div className="flex flex-wrap items-center gap-3">
          <code dir="ltr" className="aura-glass-soft flex-1 overflow-x-auto rounded-xl px-4 py-3 font-mono text-[11px] text-cyan-200">
            {typeof window !== "undefined" ? `${window.location.origin}/?vip=AURA-VIP-XXXXXX` : "/?vip=AURA-VIP-XXXXXX"}
          </code>
          <span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
            <Link2 className="h-3.5 w-3.5" />
            <Copy className="h-3.5 w-3.5" />
            استبدل XXXXXX بالكود الفعلي
          </span>
        </div>
      </AdminCard>
    </div>
  );
}
