"use client";

import { CheckCircle2, Crown, Layers, LogOut, ShieldCheck } from "lucide-react";
import ProgressiveCardWizard from "@/components/solver/ProgressiveCardWizard";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { GRADE_LABELS, SUBJECT_LABELS, type PublicConfig } from "@/types";

export default function VipWorkspace({ config }: { config: PublicConfig }) {
  const { vipSession, setVipSession } = usePlatformStore();
  if (!vipSession) return null;
  const vip = vipSession.vip;
  const remaining = Math.max(0, vip.maxAccounts - vip.usedAccounts);
  const expired = vip.expiresAt ? new Date(vip.expiresAt).getTime() < Date.now() : false;

  return (
    <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-24 pt-8 md:px-6">
      <div className="aura-glass aura-border-glow mb-8 rounded-3xl p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/12 text-emerald-200">
              <Crown className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-2xl font-black text-white md:text-3xl">مساحة عمل VIP</h1>
              <p className="mt-1 text-sm text-slate-400">
                {vip.clientLabel ? `العميل: ${vip.clientLabel}` : "حساب دخول مميز"}
                {vip.expiresAt ? ` — صالح حتى ${new Date(vip.expiresAt).toLocaleDateString("ar-EG")}` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setVipSession(null)}
            className="aura-btn-ghost inline-flex items-center gap-2 px-4 py-2.5 text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            خروج من مساحة VIP
          </button>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <div className="aura-glass-soft rounded-2xl p-4">
            <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <Layers className="h-3.5 w-3.5 text-indigo-300" />
              الرصيد المتاح
            </p>
            <p className="mt-2 text-xl font-black text-white">
              المتبقي: {remaining} من أصل {vip.maxAccounts} حسابات
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/8">
              <div
                className="aura-gradient-bg h-full rounded-full transition-all duration-500"
                style={{ width: `${vip.maxAccounts ? (remaining / vip.maxAccounts) * 100 : 0}%` }}
              />
            </div>
          </div>

          <div className="aura-glass-soft rounded-2xl p-4">
            <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
              المواد المسموحة
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(vip.allowedSubjects.length ? vip.allowedSubjects : ["python", "javascript", "finance"] as const).map((key) => (
                <span key={key} className="rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-100">
                  {SUBJECT_LABELS[key as keyof typeof SUBJECT_LABELS]}
                </span>
              ))}
            </div>
          </div>

          <div className="aura-glass-soft rounded-2xl p-4">
            <p className="flex items-center gap-2 text-xs font-bold text-slate-400">
              <CheckCircle2 className="h-3.5 w-3.5 text-violet-300" />
              المراحل المسموحة
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(vip.allowedGrades.length ? vip.allowedGrades : ["grade1", "grade2"] as const).map((key) => (
                <span key={key} className="rounded-lg border border-violet-400/25 bg-violet-500/10 px-2.5 py-1 text-[11px] font-bold text-violet-100">
                  {GRADE_LABELS[key as keyof typeof GRADE_LABELS]}
                </span>
              ))}
            </div>
          </div>
        </div>

        {expired ? (
          <p className="mt-5 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-4 py-3 text-xs font-bold text-rose-200">
            انتهت صلاحية هذا الكود — تواصل مع الدعم للتجديد.
          </p>
        ) : null}
      </div>

      <div className="mb-6 text-center">
        <h2 className="text-2xl font-black text-white md:text-3xl">{config.freeSection.title}</h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm leading-7 text-slate-400">{config.freeSection.subtitle}</p>
      </div>

      <ProgressiveCardWizard config={config} vipSession={vipSession} />
    </div>
  );
}
