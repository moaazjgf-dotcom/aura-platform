"use client";

import { useEffect, useRef, useState } from "react";
import { Bot, Fingerprint, KeyRound, Palette, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  AdminCard,
  DangerButton,
  LabeledInput,
  LabeledArea,
  Notice,
  PrimaryButton,
  SaveBar,
  SwitchRow,
} from "@/components/admin/adminUi";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { createDefaultConfig, type AppConfigData, type FeatureCard } from "@/types";

const ICON_CHOICES = ["zap", "shield", "clock", "layers", "sparkles", "gauge", "users", "badge", "brain", "chart", "star", "crown"];

type BrandingDraft = Pick<AppConfigData, "branding" | "features" | "footer" | "secret">;

export default function TabBrandingFooter() {
  const { dashboard, saveConfig, identity } = usePlatformStore();
  const [draft, setDraft] = useState<BrandingDraft>(() => ({
    branding: dashboard?.config.branding ?? createDefaultConfig().branding,
    features: dashboard?.config.features ?? [],
    footer: dashboard?.config.footer ?? createDefaultConfig().footer,
    secret: dashboard?.config.secret ?? createDefaultConfig().secret,
  }));
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error" | "warning"; text: string } | null>(null);
  const [featureDraft, setFeatureDraft] = useState({ title: "", description: "", icon: "sparkles" });
  const synced = useRef(false);

  useEffect(() => {
    if (dashboard?.config && !synced.current) {
      synced.current = true;
      setDraft({
        branding: dashboard.config.branding,
        features: dashboard.config.features,
        footer: dashboard.config.footer,
        secret: dashboard.config.secret,
      });
    }
  }, [dashboard?.config]);

  const patch = (part: Partial<BrandingDraft>) => {
    setDirty(true);
    setDraft((prev) => ({ ...prev, ...part }));
  };

  const save = async () => {
    setBusy(true);
    setNotice(null);
    await saveConfig(draft);
    setBusy(false);
    setDirty(false);
    setNotice({ tone: "success", text: "تم حفظ كل تعديلات الهوية والدخول السري والفوتر" });
  };

  const addFeature = () => {
    if (!featureDraft.title.trim()) {
      setNotice({ tone: "error", text: "أدخل عنوان الميزة" });
      return;
    }
    const item: FeatureCard = {
      id: `f-${Date.now()}`,
      title: featureDraft.title.trim(),
      description: featureDraft.description.trim(),
      icon: featureDraft.icon,
    };
    patch({ features: [...draft.features, item] });
    setFeatureDraft({ title: "", description: "", icon: "sparkles" });
    setNotice(null);
  };

  return (
    <div className="space-y-6">
      {notice ? <Notice tone={notice.tone}>{notice.text}</Notice> : null}

      <AdminCard title="هوية المنصة" description="كل نص يظهر للطلاب في الواجهة قابل للتعديل من هنا بالكامل.">
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledInput label="اسم المنصة (عربي)" value={draft.branding.platformName} onChange={(next) => patch({ branding: { ...draft.branding, platformName: next } })} />
          <LabeledInput label="اسم المنصة (إنجليزي)" value={draft.branding.platformNameEn} onChange={(next) => patch({ branding: { ...draft.branding, platformNameEn: next } })} dir="ltr" />
          <LabeledInput label="شارة الهيرو" value={draft.branding.heroBadge} onChange={(next) => patch({ branding: { ...draft.branding, heroBadge: next } })} />
          <LabeledInput label="عنوان الهيرو الرئيسي" value={draft.branding.heroTitle} onChange={(next) => patch({ branding: { ...draft.branding, heroTitle: next } })} />
        </div>
        <div className="mt-4">
          <LabeledArea
            label="الوصف التعريفي under العنوان"
            rows={3}
            value={draft.branding.heroSubtitle}
            onChange={(next) => patch({ branding: { ...draft.branding, heroSubtitle: next } })}
          />
        </div>
      </AdminCard>

      <AdminCard title="ألوان الهوية" description="تتحكم في كل التدرجات اللونية للأزرار والبطاقات والعناوين.">
        <div className="grid gap-4 md:grid-cols-3">
          {([
            ["colorFrom", "اللون الأول"],
            ["colorVia", "اللون الأوسط"],
            ["colorTo", "اللون الأخير"],
          ] as const).map(([key, label]) => (
            <div key={key}>
              <p className="mb-2 text-xs font-bold text-slate-300">{label}</p>
              <div className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-2.5">
                <input
                  type="color"
                  value={draft.branding[key]}
                  onChange={(event) => patch({ branding: { ...draft.branding, [key]: event.target.value } })}
                  className="h-9 w-12 cursor-pointer rounded-lg border-0 bg-transparent"
                  aria-label={label}
                />
                <input
                  value={draft.branding[key]}
                  dir="ltr"
                  onChange={(event) => patch({ branding: { ...draft.branding, [key]: event.target.value } })}
                  className="aura-input flex-1 font-mono text-xs"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 h-3 w-full rounded-full" style={{ background: `linear-gradient(100deg, ${draft.branding.colorFrom}, ${draft.branding.colorVia} 45%, ${draft.branding.colorTo})` }} />
      </AdminCard>

      <AdminCard
        title="بطاقات مميزات المنصة"
        description="تظهر في شبكة المميزات بالصفحة الرئيسية — بدون أي رموز تعبيرية، فقط أيقونات متجهية نظيفة."
        action={<span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400"><Sparkles className="h-4 w-4 text-indigo-300" />{draft.features.length} بطاقة</span>}
      >
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto]">
          <LabeledInput label="عنوان الميزة" value={featureDraft.title} onChange={(next) => setFeatureDraft((prev) => ({ ...prev, title: next }))} />
          <LabeledInput label="وصف الميزة" value={featureDraft.description} onChange={(next) => setFeatureDraft((prev) => ({ ...prev, description: next }))} />
          <div>
            <p className="mb-2 text-xs font-bold text-slate-300">الأيقونة</p>
            <select
              value={featureDraft.icon}
              onChange={(event) => setFeatureDraft((prev) => ({ ...prev, icon: event.target.value }))}
              className="aura-input text-sm"
            >
              {ICON_CHOICES.map((choice) => (
                <option key={choice} value={choice} className="bg-[#0b1020]">
                  {choice}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-4">
          <PrimaryButton onClick={addFeature}>
            <Plus className="h-3.5 w-3.5" />
            إضافة ميزة
          </PrimaryButton>
        </div>

        <div className="mt-5 space-y-2">
          {draft.features.length === 0 ? (
            <EmptyState icon={<Sparkles className="h-5 w-5" />} title="لا توجد مميزات بعد" description="أضف أول بطاقة ميزة لتظهر في الصفحة الرئيسية." />
          ) : (
            draft.features.map((feature) => (
              <div key={feature.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-100">{feature.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{feature.description}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 font-mono text-[10px] text-slate-400">{feature.icon}</span>
                  <DangerButton
                    label=""
                    onClick={() => patch({ features: draft.features.filter((item) => item.id !== feature.id) })}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </AdminCard>

      <AdminCard title="الدخول السري والإيماءات الخفية" description="لا يوجد أي رابط أو زر عام للوحة التحكم — الدخول يتم فقط من هنا.">
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledInput
            label="كود الدخول السري للمدير العام"
            value={draft.secret.masterAdminCode}
            onChange={(next) => patch({ secret: { ...draft.secret, masterAdminCode: next.toUpperCase() } })}
            dir="ltr"
            hint="يُدخل في زر «دخول VIP بكود» أو في نافذة الكود السري لفتح لوحة التحكم فوراً."
          />
          <LabeledInput
            label="تسلسل لوحة المفاتيح السري"
            value={draft.secret.keyboardSequence}
            onChange={(next) => patch({ secret: { ...draft.secret, keyboardSequence: next.toUpperCase() } })}
            dir="ltr"
            hint="يُكتب بسرعة في أي مكان خارج حقول الإدخال. اختصار Ctrl+Alt+Shift+K يعمل دائماً."
          />
          <LabeledInput
            label="عدد اللمسات السرية"
            type="number"
            dir="ltr"
            value={draft.secret.tapCount}
            onChange={(next) => patch({ secret: { ...draft.secret, tapCount: Math.max(3, Number(next) || 15) } })}
            hint="عدد اللمسات المتتالية على شعار المنصة أو سطر حقوق النشر."
          />
          <LabeledInput
            label="المهلة الزمنية للّمسات (مللي ثانية)"
            type="number"
            dir="ltr"
            value={draft.secret.tapWindowMs}
            onChange={(next) => patch({ secret: { ...draft.secret, tapWindowMs: Math.max(1000, Number(next) || 5000) } })}
          />
        </div>
        <div className="mt-4">
          <SwitchRow
            label="تفعيل الإيماءة اللمسية السرية"
            hint="عند الإيقاف يبقى الدخول متاحاً فقط عبر الكود السري واختصار لوحة المفاتيح."
            checked={draft.secret.tapTriggerEnabled}
            onChange={(next) => patch({ secret: { ...draft.secret, tapTriggerEnabled: next } })}
          />
        </div>
        {identity?.role === "sub" ? (
          <div className="mt-4">
            <Notice tone="warning">تعديل كود المدير العام والإيماءات السرية متاح للمدير العام فقط — سيتم تجاهل هذا القسم عند الحفظ.</Notice>
          </div>
        ) : null}
      </AdminCard>

      <AdminCard title="الفوتر وبصمة الصنع" description="تحكم كامل في سطر الحقوق وبصمة الصانع وشارة نموذج الذكاء الاصطناعي.">
        <div className="grid gap-4 md:grid-cols-2">
          <LabeledInput label="نص «صنع بواسطة ...»" value={draft.footer.creatorStamp} onChange={(next) => patch({ footer: { ...draft.footer, creatorStamp: next } })} />
          <LabeledInput label="سطر حقوق النشر" value={draft.footer.copyright} onChange={(next) => patch({ footer: { ...draft.footer, copyright: next } })} />
          <LabeledInput label="اسم النموذج الظاهر في الفوتر" value={draft.footer.modelName} onChange={(next) => patch({ footer: { ...draft.footer, modelName: next } })} />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <SwitchRow
            label="إظهار بصمة «صنع بواسطة»"
            checked={draft.footer.showCreatorStamp}
            onChange={(next) => patch({ footer: { ...draft.footer, showCreatorStamp: next } })}
          />
          <SwitchRow
            label="حذف / إخفاء اسم النموذج من الفوتر"
            hint="عند الإيقاف تختفي شارة اسم النموذج نهائياً من أسفل الصفحة."
            checked={draft.footer.showModelBadge}
            onChange={(next) => patch({ footer: { ...draft.footer, showModelBadge: next } })}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-400">
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <Bot className="h-3.5 w-3.5 text-indigo-300" />
            {draft.footer.showModelBadge ? `الشارة ظاهرة: ${draft.footer.modelName}` : "الشارة مخفية تماماً"}
          </span>
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <Fingerprint className="h-3.5 w-3.5 text-emerald-300" />
            {draft.footer.showCreatorStamp && draft.footer.creatorStamp ? `البصمة: صنع بواسطة ${draft.footer.creatorStamp}` : "البصمة مخفية"}
          </span>
          <span className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
            <KeyRound className="h-3.5 w-3.5 text-amber-300" />
            الكود السري الحالي: <span className="font-mono text-white" dir="ltr">{draft.secret.masterAdminCode}</span>
          </span>
        </div>

        <div className="mt-5 flex flex-wrap gap-3">
          <DangerButton
            label="إخفاء اسم النموذج من الفوتر"
            onClick={() => patch({ footer: { ...draft.footer, showModelBadge: false } })}
          />
          <button
            type="button"
            onClick={() => patch({ footer: { ...draft.footer, showModelBadge: false, showCreatorStamp: false, creatorStamp: "" } })}
            className="aura-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[11px]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            تنظيف الفوتر بالكامل
          </button>
        </div>

        <SaveBar onSave={() => void save()} busy={busy} dirty={dirty} />
      </AdminCard>

      <div className="flex items-center justify-center gap-2 pb-4 text-[11px] font-bold text-slate-500">
        <Palette className="h-3.5 w-3.5 text-indigo-300" />
        كل تعديل هنا ينعكس فوراً على واجهة الطلاب بعد الحفظ
      </div>
    </div>
  );
}
