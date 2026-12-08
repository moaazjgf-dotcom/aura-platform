"use client";

import { useMemo, useState } from "react";
import {
  ArrowDown,
  BadgeCheck,
  Brain,
  Check,
  Clock,
  Crown,
  Gauge,
  Layers,
  LineChart,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  Zap,
} from "lucide-react";
import HeroScene3D from "@/components/three/HeroScene3D";
import TiltCard3D from "@/components/three/TiltCard3D";
import ProgressiveCardWizard from "@/components/solver/ProgressiveCardWizard";
import SubscribeModal from "@/components/payment/SubscribeModal";
import EmptyState from "@/components/common/EmptyState";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { buildLink } from "@/lib/links";
import type { PricingPackage } from "@/types";

const ICONS: Record<string, React.ReactNode> = {
  zap: <Zap className="h-6 w-6" strokeWidth={1.9} />,
  shield: <ShieldCheck className="h-6 w-6" strokeWidth={1.9} />,
  clock: <Clock className="h-6 w-6" strokeWidth={1.9} />,
  layers: <Layers className="h-6 w-6" strokeWidth={1.9} />,
  sparkles: <Sparkles className="h-6 w-6" strokeWidth={1.9} />,
  gauge: <Gauge className="h-6 w-6" strokeWidth={1.9} />,
  users: <Users className="h-6 w-6" strokeWidth={1.9} />,
  badge: <BadgeCheck className="h-6 w-6" strokeWidth={1.9} />,
  brain: <Brain className="h-6 w-6" strokeWidth={1.9} />,
  chart: <LineChart className="h-6 w-6" strokeWidth={1.9} />,
  star: <Star className="h-6 w-6" strokeWidth={1.9} />,
  crown: <Crown className="h-6 w-6" strokeWidth={1.9} />,
};

export default function HomePage({ onOpenVip }: { onOpenVip: () => void }) {
  const { config, packages } = usePlatformStore();
  const [selected, setSelected] = useState<PricingPackage | null>(null);
  const [subscribeOpen, setSubscribeOpen] = useState(false);

  const telegram = buildLink("telegram", config.contact.telegramUsername, config.contact.telegramLink);
  const whatsapp = buildLink("whatsapp", config.contact.whatsappNumber, config.contact.whatsappLink);

  const scrollToWizard = useMemo(
    () => () => {
      const node = document.getElementById("solver");
      if (node) node.scrollIntoView({ behavior: "smooth", block: "start" });
      else window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [],
  );

  return (
    <main className="relative">
      {/* ================= HERO ================= */}
      <section className="relative overflow-hidden">
        <div className="grid-noise pointer-events-none absolute inset-0 opacity-70" />
        <HeroScene3D />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#05070f] to-transparent" />

        <div className="relative z-10 mx-auto flex max-w-5xl flex-col items-center px-4 pb-16 pt-16 text-center md:pt-24">
          <span className="animate-fade-up mb-6 inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/[0.08] px-4 py-1.5 text-xs font-bold text-indigo-200 backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            {config.branding.heroBadge}
          </span>

          <h1 className="animate-fade-up text-5xl font-black leading-[1.15] tracking-tight text-white md:text-7xl lg:text-8xl">
            {config.branding.platformName}
            <span className="mx-3 text-slate-600">|</span>
            <span className="aura-gradient-text font-alt">{config.branding.platformNameEn}</span>
          </h1>

          <p className="animate-fade-up mt-7 max-w-2xl text-base leading-9 text-slate-300/85 md:text-lg">
            {config.branding.heroSubtitle}
          </p>

          <div className="animate-fade-up mt-9 flex flex-wrap items-center justify-center gap-3">
            <button type="button" onClick={scrollToWizard} className="aura-btn-primary inline-flex items-center gap-2 px-7 py-3.5 text-sm md:text-base">
              ابدأ الحل الآن
              <ArrowDown className="h-4 w-4" />
            </button>
            <button type="button" onClick={onOpenVip} className="aura-btn-ghost inline-flex items-center gap-2 px-7 py-3.5 text-sm md:text-base">
              <Crown className="h-4 w-4 text-amber-300" />
              دخول VIP بكود
            </button>
          </div>

          <div className="animate-fade-up mt-12 grid w-full max-w-3xl grid-cols-2 gap-3 md:grid-cols-4">
            {[
              { label: "المرحلة الأولى", value: "جافا سكريبت" },
              { label: "الثاني البكالوريا", value: "٣ مسارات" },
              { label: "متابعة لحظية", value: "خطوة بخطوة" },
              { label: "نظام الدور", value: "منظّم وعادل" },
            ].map((item) => (
              <div key={item.label} className="aura-glass-soft rounded-2xl px-4 py-3">
                <p className="text-[11px] font-bold text-slate-400">{item.label}</p>
                <p className="mt-1 text-sm font-black text-white">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= FEATURES ================= */}
      {config.features.length > 0 ? (
        <section className="relative z-10 mx-auto max-w-7xl px-4 py-16 md:px-6">
          <div className="mb-10 text-center">
            <h2 className="text-3xl font-black text-white md:text-4xl">لماذا أورا؟</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-400">
              كل ما تحتاجه لإنهاء منهجك بأمان ومتابعة كاملة من أول خطوة حتى اكتمال المنهج.
            </p>
          </div>
          <div className={`grid gap-6 ${config.features.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
            {config.features.map((feature) => (
              <TiltCard3D key={feature.id} intensity={8} className="p-7" disabled={false}>
                <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/25 bg-indigo-500/10 text-indigo-200">
                  {ICONS[feature.icon] ?? ICONS.sparkles}
                </span>
                <h3 className="text-lg font-black text-white">{feature.title}</h3>
                <p className="mt-2.5 text-sm leading-7 text-slate-400">{feature.description}</p>
              </TiltCard3D>
            ))}
          </div>
        </section>
      ) : null}

      {/* ================= FREE SOLVER WIZARD ================= */}
      {config.freeSection.enabled ? (
        <section id="solver" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16 md:px-6">
          <div className="mb-10 text-center">
            <span className="mb-3 inline-block rounded-full border border-cyan-400/25 bg-cyan-500/10 px-4 py-1 text-xs font-bold text-cyan-200">
              القسم المجاني
            </span>
            <h2 className="text-3xl font-black text-white md:text-4xl">{config.freeSection.title}</h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-400">{config.freeSection.subtitle}</p>
          </div>
          <ProgressiveCardWizard config={config} vipSession={null} />
        </section>
      ) : null}

      {/* ================= PRICING ================= */}
      <section id="pricing" className="relative z-10 mx-auto max-w-7xl scroll-mt-24 px-4 py-16 md:px-6">
        <div className="mb-10 text-center">
          <h2 className="text-3xl font-black text-white md:text-4xl">باقات الاشتراك</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-slate-400">
            اختر الباقة المناسبة لك وأرسل طلبك مباشرة للتفعيل الفوري.
          </p>
        </div>

        {packages.length === 0 ? (
          <EmptyState
            icon={<Star className="h-5 w-5" />}
            title="لا توجد باقات متاحة حالياً"
            description="لم تقم إدارة المنصة بإضافة أي باقات اشتراك بعد. تواصل مع الدعم لمعرفة أقرب موعد لإتاحة الباقات."
            action={
              telegram || whatsapp ? (
                <a
                  href={telegram || whatsapp}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="aura-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs"
                >
                  {telegram ? <Send className="h-3.5 w-3.5" /> : <MessageCircle className="h-3.5 w-3.5" />}
                  تواصل مع الدعم
                </a>
              ) : null
            }
          />
        ) : (
          <div className={`grid gap-6 ${packages.length >= 3 ? "md:grid-cols-3" : packages.length === 2 ? "md:grid-cols-2" : "md:grid-cols-1 md:mx-auto md:max-w-md"}`}>
            {packages.map((pkg) => (
              <TiltCard3D key={pkg.id} intensity={9} className={`p-7 ${pkg.featured ? "ring-1 ring-violet-400/40" : ""}`}>
                {pkg.featured ? (
                  <span className="absolute right-6 top-6 rounded-full aura-gradient-bg px-3 py-1 text-[10px] font-black text-white">
                    الأكثر طلباً
                  </span>
                ) : null}
                <h3 className="text-xl font-black text-white">{pkg.name}</h3>
                <p className="mt-2 min-h-[42px] text-xs leading-6 text-slate-400">{pkg.description}</p>
                <div className="mt-4 flex items-end gap-2">
                  <span className="aura-gradient-text text-4xl font-black">{pkg.price}</span>
                  <span className="pb-1.5 text-sm font-bold text-slate-400">جنيه</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold">
                  <span className="rounded-lg border border-indigo-400/20 bg-indigo-500/10 px-2.5 py-1 text-indigo-200">
                    {pkg.accounts} حساب
                  </span>
                  {pkg.durationLabel ? (
                    <span className="rounded-lg border border-cyan-400/20 bg-cyan-500/10 px-2.5 py-1 text-cyan-200">
                      {pkg.durationLabel}
                    </span>
                  ) : null}
                </div>
                <ul className="mt-5 space-y-2.5">
                  {pkg.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-xs leading-6 text-slate-300">
                      <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-400" strokeWidth={3} />
                      {item}
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(pkg);
                    setSubscribeOpen(true);
                  }}
                  className="aura-btn-primary mt-6 w-full px-5 py-3 text-sm"
                >
                  اشترك الآن
                </button>
              </TiltCard3D>
            ))}
          </div>
        )}
      </section>

      <SubscribeModal open={subscribeOpen} onClose={() => setSubscribeOpen(false)} pkg={selected} config={config} />
    </main>
  );
}
