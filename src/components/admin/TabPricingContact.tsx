"use client";

import { useEffect, useRef, useState } from "react";
import { MessageCircle, Plus, Send, ShoppingBag, Star, Tags } from "lucide-react";
import {
  AdminCard,
  DangerButton,
  GhostButton,
  LabeledArea,
  LabeledInput,
  Notice,
  PrimaryButton,
  SaveBar,
  SwitchRow,
  TableShell,
  Td,
  Th,
} from "@/components/admin/adminUi";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { createDefaultConfig, type AppConfigData, type PricingPackage } from "@/types";

const EMPTY_PACKAGE = {
  id: null as number | null,
  name: "",
  description: "",
  price: 0,
  accounts: 1,
  durationLabel: "",
  highlights: "",
  featured: false,
  active: true,
  sortOrder: 0,
};

type PackageDraft = typeof EMPTY_PACKAGE;

export default function TabPricingContact() {
  const { dashboard, saveConfig, mutate, refreshDashboard } = usePlatformStore();
  const [contact, setContact] = useState<AppConfigData["contact"]>(dashboard?.config.contact ?? createDefaultConfig().contact);
  const [draft, setDraft] = useState<PackageDraft>(EMPTY_PACKAGE);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const synced = useRef(false);

  useEffect(() => {
    if (dashboard?.config && !synced.current) {
      synced.current = true;
      setContact(dashboard.config.contact);
    }
  }, [dashboard?.config]);

  const packages = dashboard?.packages ?? [];
  const orders = dashboard?.orders ?? [];

  const saveContact = async () => {
    setBusy(true);
    await saveConfig({ contact });
    setBusy(false);
    setDirty(false);
  };

  const editPackage = (pkg: PricingPackage) =>
    setDraft({
      id: pkg.id,
      name: pkg.name,
      description: pkg.description,
      price: pkg.price,
      accounts: pkg.accounts,
      durationLabel: pkg.durationLabel,
      highlights: pkg.highlights.join("\n"),
      featured: pkg.featured,
      active: pkg.active,
      sortOrder: pkg.sortOrder,
    });

  const submitPackage = async () => {
    if (!draft.name.trim()) {
      setNotice({ tone: "error", text: "اسم الباقة مطلوب" });
      return;
    }
    setBusy(true);
    setNotice(null);
    const payload = {
      name: draft.name.trim(),
      description: draft.description,
      price: Number(draft.price) || 0,
      accounts: Number(draft.accounts) || 1,
      durationLabel: draft.durationLabel,
      highlights: draft.highlights,
      featured: draft.featured,
      active: draft.active,
      sortOrder: Number(draft.sortOrder) || 0,
    };
    const result = draft.id
      ? await mutate("/api/admin/packages", "PUT", { id: draft.id, ...payload })
      : await mutate("/api/admin/packages", "POST", payload);
    setBusy(false);
    if (!result.ok) {
      setNotice({ tone: "error", text: result.error ?? "تعذّر حفظ الباقة" });
      return;
    }
    setNotice({ tone: "success", text: draft.id ? "تم تحديث الباقة بنجاح" : "تمت إضافة الباقة بنجاح" });
    setDraft(EMPTY_PACKAGE);
    await refreshDashboard();
  };

  const removePackage = async (id: number) => {
    await mutate(`/api/admin/packages?id=${id}`, "DELETE");
    if (draft.id === id) setDraft(EMPTY_PACKAGE);
    await refreshDashboard();
  };

  const setOrderStatus = async (id: number, status: string) => {
    await mutate("/api/admin/orders", "PUT", { id, status });
    await refreshDashboard();
  };

  return (
    <div className="space-y-6">
      <AdminCard title="روابط التواصل المباشر" description="تُستخدم في أزرار الدعم وفي رسائل إتمام الطلبات تلقائياً.">
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledInput
            label="اسم مستخدم تليجرام"
            value={contact.telegramUsername}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, telegramUsername: next }));
            }}
            dir="ltr"
            placeholder="aura_support"
            hint="سيتم تحويله إلى https://t.me/aura_support"
          />
          <LabeledInput
            label="رابط تليجرام مخصص (اختياري)"
            value={contact.telegramLink}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, telegramLink: next }));
            }}
            dir="ltr"
            placeholder="https://t.me/your_channel"
          />
          <LabeledInput
            label="رقم واتساب (بالكود الدولي)"
            value={contact.whatsappNumber}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, whatsappNumber: next }));
            }}
            dir="ltr"
            placeholder="201000000000"
            hint="سيتم تحويله إلى https://wa.me/201000000000"
          />
          <LabeledInput
            label="رابط واتساب مخصص (اختياري)"
            value={contact.whatsappLink}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, whatsappLink: next }));
            }}
            dir="ltr"
            placeholder="https://wa.me/201000000000"
          />
          <LabeledInput
            label="فودافون كاش (اختياري)"
            value={contact.vodafoneCash}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, vodafoneCash: next }));
            }}
            dir="ltr"
            placeholder="01000000000"
          />
          <LabeledInput
            label="انستاباي (اختياري)"
            value={contact.instapay}
            onChange={(next) => {
              setDirty(true);
              setContact((prev) => ({ ...prev, instapay: next }));
            }}
            dir="ltr"
            placeholder="aura@instapay"
          />
        </div>
        <SaveBar onSave={() => void saveContact()} busy={busy} dirty={dirty} />
      </AdminCard>

      <AdminCard
        title={draft.id ? "تعديل باقة" : "إضافة باقة جديدة"}
        description="كل سطر في خانة المزايا يظهر كنقطة مستقلة داخل بطاقة الباقة."
        action={
          draft.id ? (
            <GhostButton onClick={() => setDraft(EMPTY_PACKAGE)}>إلغاء التعديل</GhostButton>
          ) : (
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
              <Tags className="h-4 w-4 text-violet-300" />
              {packages.length} باقة
            </span>
          )
        }
      >
        {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <LabeledInput label="اسم الباقة" value={draft.name} onChange={(next) => setDraft((prev) => ({ ...prev, name: next }))} />
          <LabeledInput
            label="السعر (جنيه)"
            type="number"
            dir="ltr"
            value={draft.price}
            onChange={(next) => setDraft((prev) => ({ ...prev, price: Number(next) || 0 }))}
          />
          <LabeledInput
            label="عدد الحسابات"
            type="number"
            dir="ltr"
            value={draft.accounts}
            onChange={(next) => setDraft((prev) => ({ ...prev, accounts: Number(next) || 1 }))}
          />
          <LabeledInput
            label="وصف المدة"
            value={draft.durationLabel}
            onChange={(next) => setDraft((prev) => ({ ...prev, durationLabel: next }))}
            placeholder="مثال: شهر كامل"
          />
          <LabeledInput
            label="ترتيب العرض"
            type="number"
            dir="ltr"
            value={draft.sortOrder}
            onChange={(next) => setDraft((prev) => ({ ...prev, sortOrder: Number(next) || 0 }))}
          />
        </div>
        <div className="mt-4">
          <LabeledArea
            label="وصف الباقة"
            rows={2}
            value={draft.description}
            onChange={(next) => setDraft((prev) => ({ ...prev, description: next }))}
          />
        </div>
        <div className="mt-4">
          <LabeledArea
            label="المزايا (كل ميزة في سطر)"
            rows={4}
            value={draft.highlights}
            onChange={(next) => setDraft((prev) => ({ ...prev, highlights: next }))}
            placeholder={"تفعيل فوري\nدعم مباشر على مدار اليوم"}
          />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <SwitchRow label="باقة مميزة" checked={draft.featured} onChange={(next) => setDraft((prev) => ({ ...prev, featured: next }))} />
          <SwitchRow label="ظاهرة للطلاب" checked={draft.active} onChange={(next) => setDraft((prev) => ({ ...prev, active: next }))} />
        </div>
        <div className="mt-5">
          <PrimaryButton onClick={() => void submitPackage()} disabled={busy}>
            <Plus className="h-3.5 w-3.5" />
            {draft.id ? "حفظ التعديلات" : "إضافة الباقة"}
          </PrimaryButton>
        </div>
      </AdminCard>

      <AdminCard title="الباقات الحالية" description="ابدأ دائماً بقائمة فارغة تماماً — لا توجد أي باقات افتراضية.">
        {packages.length === 0 ? (
          <EmptyState icon={<Star className="h-5 w-5" />} title="لا توجد باقات" description="أضف أول باقة من النموذج بالأعلى لتظهر مباشرة في الصفحة الرئيسية." />
        ) : (
          <TableShell
            head={
              <tr>
                <Th>الباقة</Th>
                <Th>السعر</Th>
                <Th>الحسابات</Th>
                <Th>المدة</Th>
                <Th>الحالة</Th>
                <Th>إجراءات</Th>
              </tr>
            }
          >
            {packages.map((pkg) => (
              <tr key={pkg.id} className="transition hover:bg-white/[0.02]">
                <Td className="font-bold text-slate-100">
                  {pkg.name}
                  {pkg.featured ? <span className="mr-2 rounded-md border border-violet-400/25 bg-violet-500/10 px-1.5 py-0.5 text-[10px] text-violet-200">مميزة</span> : null}
                </Td>
                <Td className="font-mono text-emerald-200">{pkg.price} ج</Td>
                <Td className="font-mono">{pkg.accounts}</Td>
                <Td>{pkg.durationLabel || "—"}</Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${pkg.active ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : "border-slate-400/25 bg-white/5 text-slate-400"}`}>
                    {pkg.active ? "منشورة" : "مخفية"}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <GhostButton onClick={() => editPackage(pkg)}>تعديل</GhostButton>
                    <DangerButton onClick={() => void removePackage(pkg.id)} />
                  </div>
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </AdminCard>

      <AdminCard
        title="طلبات الاشتراك الواردة"
        description="كل طلب يُحفظ برقم ORD-XXXX ثم يُفتح مباشرة في تليجرام أو واتساب للتفعيل الفوري."
        action={
          <span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
            <ShoppingBag className="h-4 w-4 text-cyan-300" />
            {orders.length} طلب
          </span>
        }
      >
        {orders.length === 0 ? (
          <EmptyState icon={<ShoppingBag className="h-5 w-5" />} title="لا توجد طلبات بعد" description="ستظهر هنا كل الطلبات الواردة من صفحة الاشتراك." />
        ) : (
          <TableShell
            head={
              <tr>
                <Th>رقم الطلب</Th>
                <Th>الباقة</Th>
                <Th>الطالب</Th>
                <Th>الهاتف</Th>
                <Th>الوسيلة</Th>
                <Th>الحالة</Th>
                <Th>إجراءات</Th>
              </tr>
            }
          >
            {orders.map((order) => (
              <tr key={order.id} className="transition hover:bg-white/[0.02]">
                <Td className="font-mono font-black text-white" ><span dir="ltr">{order.orderCode}</span></Td>
                <Td className="font-bold text-slate-200">{order.packageName}</Td>
                <Td>{order.studentName || "—"}</Td>
                <Td className="font-mono" ><span dir="ltr">{order.phone}</span></Td>
                <Td>
                  <span className="inline-flex items-center gap-1.5 text-[11px]">
                    {order.channel === "telegram" ? <Send className="h-3 w-3 text-sky-300" /> : <MessageCircle className="h-3 w-3 text-emerald-300" />}
                    {order.channel === "telegram" ? "تليجرام" : "واتساب"}
                  </span>
                </Td>
                <Td>
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-black ${order.status === "activated" ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200" : order.status === "cancelled" ? "border-rose-400/25 bg-rose-500/10 text-rose-200" : "border-amber-400/25 bg-amber-500/10 text-amber-200"}`}>
                    {order.status === "activated" ? "مفعّل" : order.status === "cancelled" ? "ملغي" : "جديد"}
                  </span>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {order.status !== "activated" ? (
                      <GhostButton onClick={() => void setOrderStatus(order.id, "activated")}>تفعيل</GhostButton>
                    ) : null}
                    {order.status !== "cancelled" ? (
                      <GhostButton onClick={() => void setOrderStatus(order.id, "cancelled")}>إلغاء</GhostButton>
                    ) : null}
                  </div>
                </Td>
              </tr>
            ))}
          </TableShell>
        )}
      </AdminCard>
    </div>
  );
}
