"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ArrowRight,
  Braces,
  Code2,
  Coins,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Languages,
  Lock,
  Phone,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import TiltCard3D from "@/components/three/TiltCard3D";
import LiveTerminal from "@/components/solver/LiveTerminal";
import { useSolverStream } from "@/hooks/useSolverStream";
import type { VipSession } from "@/hooks/usePlatformStore";
import {
  EGYPT_PHONE_REGEX,
} from "@/lib/validation";
import {
  GRADE_LABELS,
  SUBJECT_LABELS,
  SYSTEM_LABELS,
  type GradeKey,
  type PublicConfig,
  type SubjectKey,
  type SystemKey,
  type ToggleEntry,
} from "@/types";

interface SelectionCard {
  key: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  toggle: ToggleEntry;
}

interface ProgressiveCardWizardProps {
  config: PublicConfig;
  vipSession: VipSession | null;
}

const SUBJECT_META: Record<SubjectKey, { icon: React.ReactNode; subtitle: string }> = {
  python: { icon: <Code2 className="h-8 w-8" strokeWidth={1.8} />, subtitle: "إنهاء كل دروس وتمارين مسار البايثون" },
  javascript: { icon: <Braces className="h-8 w-8" strokeWidth={1.8} />, subtitle: "إنهاء كل دروس وتمارين مسار الجافا سكريبت" },
  finance: { icon: <Coins className="h-8 w-8" strokeWidth={1.8} />, subtitle: "إنهاء كل دروس واختبارات الثقافة المالية" },
};

export default function ProgressiveCardWizard({ config, vipSession }: ProgressiveCardWizardProps) {
  const [step, setStep] = useState(1);
  const [exiting, setExiting] = useState(false);
  const [grade, setGrade] = useState<GradeKey | null>(null);
  const [system, setSystem] = useState<SystemKey | null>(null);
  const [subject, setSubject] = useState<SubjectKey | null>(null);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const solver = useSolverStream();

  const goTo = useCallback((next: number) => {
    setExiting(true);
    window.setTimeout(() => {
      setStep(next);
      setExiting(false);
    }, 240);
  }, []);

  const allowedGrades = vipSession?.vip.allowedGrades?.length ? vipSession.vip.allowedGrades : null;
  const allowedSubjects = vipSession?.vip.allowedSubjects?.length ? vipSession.vip.allowedSubjects : null;

  const gradeCards: SelectionCard[] = useMemo(
    () => [
      {
        key: "grade1",
        title: GRADE_LABELS.grade1,
        subtitle: "مسار واحد متاح: حل الجافا سكريبت",
        icon: <GraduationCap className="h-8 w-8" strokeWidth={1.8} />,
        toggle: config.toggles.grade1,
      },
      {
        key: "grade2",
        title: GRADE_LABELS.grade2,
        subtitle: "ثلاثة مسارات: بايثون، جافا سكريبت، ثقافة مالية",
        icon: <Sparkles className="h-8 w-8" strokeWidth={1.8} />,
        toggle: config.toggles.grade2,
      },
    ],
    [config.toggles],
  );

  const systemCards: SelectionCard[] = useMemo(
    () => [
      {
        key: "ar",
        title: SYSTEM_LABELS.ar,
        subtitle: "نظام الدراسة باللغة العربية",
        icon: <Languages className="h-8 w-8" strokeWidth={1.8} />,
        toggle: config.toggles.systemAr,
      },
      {
        key: "lang",
        title: SYSTEM_LABELS.lang,
        subtitle: "نظام الدراسة باللغات",
        icon: <Languages className="h-8 w-8" strokeWidth={1.8} />,
        toggle: config.toggles.systemLang,
      },
    ],
    [config.toggles],
  );

  const subjectCards: SelectionCard[] = useMemo(() => {
    const list: SubjectKey[] = grade === "grade1" ? ["javascript"] : ["python", "javascript", "finance"];
    return list
      .map((key) => ({
        key,
        title: SUBJECT_LABELS[key],
        subtitle: SUBJECT_META[key].subtitle,
        icon: SUBJECT_META[key].icon,
        toggle:
          key === "python"
            ? config.toggles.subjectPython
            : key === "javascript"
              ? config.toggles.subjectJavascript
              : config.toggles.subjectFinance,
      }))
      .filter((card) => (allowedSubjects ? allowedSubjects.includes(card.key as SubjectKey) : true));
  }, [grade, config.toggles, allowedSubjects]);

  const visibleGradeCards = gradeCards.filter(
    (card) =>
      card.toggle.state !== "hidden" && (!allowedGrades || allowedGrades.includes(card.key as GradeKey)),
  );
  const visibleSystemCards = systemCards.filter((card) => card.toggle.state !== "hidden");

  const pickGrade = (card: SelectionCard) => {
    if (card.toggle.state === "locked") return;
    setGrade(card.key as GradeKey);
    setSubject(null);
    goTo(2);
  };
  const pickSystem = (card: SelectionCard) => {
    if (card.toggle.state === "locked") return;
    setSystem(card.key as SystemKey);
    goTo(3);
  };
  const pickSubject = (card: SelectionCard) => {
    if (card.toggle.state === "locked") return;
    setSubject(card.key as SubjectKey);
    goTo(4);
  };

  const validate = () => {
    const next: Record<string, string> = {};
    if (!EGYPT_PHONE_REGEX.test(phone.trim())) next.phone = "أدخل رقم هاتف مصري صحيح من 11 رقماً (010 / 011 / 012 / 015)";
    if (!code.trim()) next.code = "أدخل كود الطالب في المنصة";
    if (!password) next.password = "أدخل كلمة السر";
    else if (password.length < 4) next.password = "كلمة السر قصيرة جداً";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const startSolving = () => {
    if (!grade || !system || !subject) return;
    if (!validate()) return;
    goTo(5);
    window.setTimeout(() => {
      void solver.start({
        grade,
        system,
        subject,
        phone: phone.trim(),
        code: code.trim(),
        password,
        vipCode: vipSession?.vip.code ?? null,
      });
    }, 260);
  };

  const restart = () => {
    solver.reset();
    setStep(1);
    setGrade(null);
    setSystem(null);
    setSubject(null);
    setPhone("");
    setCode("");
    setPassword("");
    setErrors({});
  };

  const steps = ["الصف الدراسي", "نظام الدراسة", "المادة", "بيانات الطالب", "التنفيذ المباشر"];

  return (
    <div className="w-full">
      {/* stepper */}
      <div className="mb-8 flex flex-wrap items-center justify-center gap-2">
        {steps.map((label, index) => {
          const active = step === index + 1;
          const passed = step > index + 1;
          return (
            <div key={label} className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-all duration-300 ${
                  active
                    ? "aura-gradient-bg border-transparent text-white shadow-[0_10px_28px_-14px_rgba(139,92,246,1)]"
                    : passed
                      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                      : "border-white/10 bg-white/[0.03] text-slate-400"
                }`}
              >
                <span className="font-mono">{index + 1}</span>
                {label}
              </span>
              {index < steps.length - 1 ? <span className="h-px w-4 bg-white/10" /> : null}
            </div>
          );
        })}
      </div>

      {step > 1 && step < 5 ? (
        <button
          type="button"
          onClick={() => goTo(step - 1)}
          className="aura-btn-ghost mb-6 inline-flex items-center gap-2 px-4 py-2 text-xs"
        >
          <ArrowRight className="h-3.5 w-3.5" />
          رجوع للخطوة السابقة
        </button>
      ) : null}

      <div className={exiting ? "animate-fade-out" : "animate-fade-up"}>
        {step === 1 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {visibleGradeCards.map((card) => (
              <CardTile key={card.key} card={card} onClick={() => pickGrade(card)} accent="indigo" />
            ))}
            {visibleGradeCards.length === 0 ? <NoOptionsNotice /> : null}
          </div>
        ) : null}

        {step === 2 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {visibleSystemCards.map((card) => (
              <CardTile key={card.key} card={card} onClick={() => pickSystem(card)} accent="violet" />
            ))}
            {visibleSystemCards.length === 0 ? <NoOptionsNotice /> : null}
          </div>
        ) : null}

        {step === 3 ? (
          <div
            className={`grid gap-6 ${
              subjectCards.length === 1 ? "grid-cols-1 md:mx-auto md:max-w-xl" : "grid-cols-1 md:grid-cols-3"
            }`}
          >
            {subjectCards.map((card) => (
              <CardTile key={card.key} card={card} onClick={() => pickSubject(card)} accent="cyan" />
            ))}
            {subjectCards.length === 0 ? <NoOptionsNotice /> : null}
          </div>
        ) : null}

        {step === 4 ? (
          <div className="mx-auto max-w-2xl">
            <div className="aura-glass aura-border-glow rounded-3xl p-6 md:p-8">
              <div className="mb-6 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-3 py-1.5 text-indigo-200">
                  {grade ? GRADE_LABELS[grade] : ""}
                </span>
                <span className="rounded-lg border border-violet-400/25 bg-violet-500/10 px-3 py-1.5 text-violet-200">
                  {system ? SYSTEM_LABELS[system] : ""}
                </span>
                <span className="rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-3 py-1.5 text-cyan-200">
                  {subject ? SUBJECT_LABELS[subject] : ""}
                </span>
                {vipSession ? (
                  <span className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-emerald-200">
                    المتبقي: {vipSession.vip.maxAccounts - vipSession.vip.usedAccounts} من أصل {vipSession.vip.maxAccounts} حسابات
                  </span>
                ) : null}
              </div>

              <div className="space-y-5">
                <FormRow label="رقم الهاتف الأصلي للطالب" error={errors.phone} icon={<Phone className="h-4 w-4" />}>
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value.replace(/[^0-9]/g, "").slice(0, 11))}
                    inputMode="numeric"
                    dir="ltr"
                    placeholder="01XXXXXXXXX"
                    className="aura-input pl-10 text-left font-mono"
                  />
                </FormRow>

                <FormRow label="كود الطالب في المنصة" error={errors.code} icon={<KeyRound className="h-4 w-4" />}>
                  <input
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    dir="ltr"
                    placeholder="student-code"
                    className="aura-input pl-10 text-left font-mono"
                  />
                </FormRow>

                <FormRow label="كلمة السر" error={errors.password} icon={<ShieldCheck className="h-4 w-4" />}>
                  <div className="relative">
                    <input
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      type={showPassword ? "text" : "password"}
                      dir="ltr"
                      placeholder="••••••••"
                      className="aura-input pl-20 text-left font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
                      className="absolute inset-y-0 left-3 flex items-center text-slate-400 transition hover:text-indigo-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </FormRow>

                <button type="button" onClick={startSolving} className="aura-btn-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-base">
                  <Play className="h-5 w-5" strokeWidth={2.4} />
                  ابدأ الحل الآن
                </button>
                <p className="text-center text-[11px] leading-6 text-slate-500">
                  بياناتك تُستخدم لتنفيذ الحل مرة واحدة فقط ولا يتم الاحتفاظ بكلمة السر نهائياً.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <LiveTerminal
              lines={solver.lines}
              phase={solver.phase}
              elapsed={solver.elapsed}
              queueAhead={solver.queueAhead}
              countdown={solver.countdown}
              meta={solver.meta}
              summary={solver.summary}
              onStop={solver.stop}
            />
            {solver.phase === "done" || solver.phase === "failed" || solver.phase === "halted" ? (
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" onClick={restart} className="aura-btn-primary px-6 py-3 text-sm">
                  حل حساب آخر
                </button>
                <button type="button" onClick={() => goTo(4)} className="aura-btn-ghost px-6 py-3 text-sm">
                  تعديل بيانات الطالب
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CardTile({
  card,
  onClick,
  accent,
}: {
  card: SelectionCard;
  onClick: () => void;
  accent: "indigo" | "violet" | "cyan";
}) {
  const locked = card.toggle.state === "locked";
  const accents = {
    indigo: { ring: "border-indigo-400/25", chip: "bg-indigo-500/12 text-indigo-200", glow: "rgba(99,102,241,0.45)" },
    violet: { ring: "border-violet-400/25", chip: "bg-violet-500/12 text-violet-200", glow: "rgba(139,92,246,0.45)" },
    cyan: { ring: "border-cyan-400/25", chip: "bg-cyan-500/12 text-cyan-200", glow: "rgba(6,182,212,0.45)" },
  }[accent];

  return (
    <TiltCard3D onClick={onClick} disabled={locked} glowColor={accents.glow} className="p-7 md:p-9">
      <div className="flex min-h-[190px] flex-col items-start justify-between gap-6">
        <span className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${accents.ring} ${accents.chip}`}>
          {locked ? <Lock className="h-7 w-7" strokeWidth={1.9} /> : card.icon}
        </span>
        <div className="w-full">
          <h3 className="text-2xl font-black text-white md:text-[26px]">{card.title}</h3>
          <p className="mt-2 text-sm leading-7 text-slate-400">
            {locked ? card.toggle.lockNotice || "هذا القسم مقفل مؤقتاً من إدارة المنصة" : card.subtitle}
          </p>
          <div className="mt-5 flex items-center justify-between">
            {locked ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                <Lock className="h-3 w-3" />
                مقفل حالياً
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 text-sm font-extrabold text-indigo-200">
                اختيار
                <ArrowRight className="h-4 w-4 flip-x" />
              </span>
            )}
          </div>
        </div>
      </div>
    </TiltCard3D>
  );
}

function FormRow({
  label,
  error,
  icon,
  children,
}: {
  label: string;
  error?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-200">
        <span className="text-indigo-300">{icon}</span>
        {label}
      </span>
      <span className="relative block">{children}</span>
      {error ? <span className="mt-1.5 block text-xs font-semibold text-rose-300">{error}</span> : null}
    </label>
  );
}

function NoOptionsNotice() {
  return (
    <div className="aura-glass-soft col-span-full rounded-2xl border border-dashed border-white/10 px-6 py-10 text-center">
      <p className="text-sm font-bold text-slate-300">لا توجد خيارات متاحة في هذه الخطوة حالياً</p>
      <p className="mt-2 text-xs text-slate-500">تواصل مع الدعم لمعرفة المواعيد المتاحة.</p>
    </div>
  );
}
