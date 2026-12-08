"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  BadgeCheck,
  CheckCircle2,
  CircleSlash,
  Hourglass,
  Square,
  Timer,
  XCircle,
} from "lucide-react";
import type { SolverMeta, SolverPhase, SolverSummary } from "@/hooks/useSolverStream";
import type { TerminalLine } from "@/types";

interface LiveTerminalProps {
  lines: TerminalLine[];
  phase: SolverPhase;
  elapsed: number;
  queueAhead: number | null;
  countdown: number | null;
  meta: SolverMeta;
  summary: SolverSummary | null;
  onStop: () => void;
}

const PHASE_LABEL: Record<SolverPhase, string> = {
  idle: "في الانتظار",
  connecting: "جارٍ الاتصال",
  queued: "في قائمة الدور",
  running: "جارٍ التنفيذ",
  done: "اكتمل بنجاح",
  failed: "توقف التنفيذ",
  halted: "تم الإيقاف",
};

const PHASE_TONE: Record<SolverPhase, string> = {
  idle: "text-slate-300 border-white/15 bg-white/5",
  connecting: "text-cyan-200 border-cyan-400/30 bg-cyan-500/10",
  queued: "text-amber-200 border-amber-400/30 bg-amber-500/10",
  running: "text-indigo-200 border-indigo-400/30 bg-indigo-500/10",
  done: "text-emerald-200 border-emerald-400/35 bg-emerald-500/10",
  failed: "text-rose-200 border-rose-400/35 bg-rose-500/10",
  halted: "text-slate-300 border-white/15 bg-white/5",
};

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/** Normalises any incoming backend marker into one unified glowing symbol. */
function splitMarker(text: string): { body: string; marker: "check" | "cross" | null } {
  const trimmed = text.replace(/\s+$/g, "");
  if (/(✓|✅|✔️|✔)$/.test(trimmed)) return { body: trimmed.replace(/(✓|✅|✔️|✔)$/, "").trim(), marker: "check" };
  if (/(✕|✖️|❌|✗)$/.test(trimmed)) return { body: trimmed.replace(/(✕|✖️|❌|✗)$/, "").trim(), marker: "cross" };
  return { body: trimmed, marker: null };
}

function TerminalRow({ line }: { line: TerminalLine }) {
  const { body, marker } = splitMarker(line.text);
  const toneClass =
    line.tone === "success"
      ? "text-emerald-200"
      : line.tone === "warning"
        ? "text-amber-200"
        : line.tone === "error"
          ? "text-rose-200"
          : "text-slate-300";

  return (
    <div className="animate-fade-up flex items-start gap-3 py-[3px] leading-7">
      <span className="mt-[3px] shrink-0 font-mono text-[10px] text-slate-600" dir="ltr">
        {line.time}
      </span>
      {marker === "check" ? (
        <span className="mt-[3px] shrink-0">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.9)]" strokeWidth={2.4} />
        </span>
      ) : marker === "cross" ? (
        <span className="mt-[3px] shrink-0">
          <XCircle className="h-4 w-4 text-rose-400 drop-shadow-[0_0_8px_rgba(244,63,94,0.9)]" strokeWidth={2.4} />
        </span>
      ) : (
        <span className="mt-[3px] shrink-0">
          <span className="block h-4 w-4 rounded-full border border-indigo-400/30 bg-indigo-500/10" />
        </span>
      )}
      <span className={`flex-1 text-[13px] md:text-sm ${toneClass}`}>
        {body}
        {marker === "check" ? <span className="aura-check mr-2 font-mono text-base">✓</span> : null}
        {marker === "cross" ? <span className="aura-cross mr-2 font-mono text-base">✕</span> : null}
      </span>
    </div>
  );
}

export default function LiveTerminal({
  lines,
  phase,
  elapsed,
  queueAhead,
  countdown,
  meta,
  summary,
  onStop,
}: LiveTerminalProps) {
  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = bodyRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [lines.length, phase]);

  const successCount = useMemo(() => lines.filter((line) => line.tone === "success").length, [lines]);
  const running = phase === "running" || phase === "connecting" || phase === "queued";

  return (
    <div className="aura-glass aura-border-glow overflow-hidden rounded-3xl">
      {/* window bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#070b16]/90 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5" dir="ltr">
            <span className="h-3 w-3 rounded-full bg-rose-400/80 shadow-[0_0_10px_rgba(244,63,94,0.8)]" />
            <span className="h-3 w-3 rounded-full bg-amber-400/80 shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
            <span className="h-3 w-3 rounded-full bg-emerald-400/80 shadow-[0_0_10px_rgba(16,185,129,0.8)]" />
          </span>
          <span className="text-sm font-extrabold text-slate-200">سجل التنفيذ المباشر</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${PHASE_TONE[phase]}`}>
            {phase === "done" ? (
              <BadgeCheck className="h-3.5 w-3.5" />
            ) : phase === "failed" ? (
              <XCircle className="h-3.5 w-3.5" />
            ) : phase === "queued" ? (
              <Hourglass className="h-3.5 w-3.5" />
            ) : phase === "halted" ? (
              <CircleSlash className="h-3.5 w-3.5" />
            ) : (
              <Timer className="h-3.5 w-3.5" />
            )}
            {PHASE_LABEL[phase]}
          </span>
          <span className="rounded-lg border border-white/10 bg-black/40 px-2.5 py-1 font-mono text-[11px] text-cyan-200" dir="ltr">
            {formatDuration(elapsed)}
          </span>
          {running ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/20"
            >
              <Square className="h-3 w-3" />
              إيقاف
            </button>
          ) : null}
        </div>
      </div>

      {/* meta strip */}
      {meta.subjectLabel ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-white/5 bg-white/[0.02] px-4 py-2.5 text-[11px] font-semibold text-slate-400">
          <span className="rounded-md border border-indigo-400/20 bg-indigo-500/10 px-2 py-0.5 text-indigo-200">{meta.gradeLabel}</span>
          <span className="rounded-md border border-violet-400/20 bg-violet-500/10 px-2 py-0.5 text-violet-200">{meta.systemLabel}</span>
          <span className="rounded-md border border-cyan-400/20 bg-cyan-500/10 px-2 py-0.5 text-cyan-200">{meta.subjectLabel}</span>
          {meta.isVip ? (
            <span className="rounded-md border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
              حساب VIP{meta.vipTotal ? ` — المتبقي: ${meta.vipRemaining} من أصل ${meta.vipTotal}` : ""}
            </span>
          ) : null}
          <span className="mr-auto font-mono text-slate-500">خطوات مكتملة: {successCount}</span>
        </div>
      ) : null}

      {/* queue status */}
      {phase === "queued" && queueAhead !== null ? (
        <div className="animate-pulse-ring border-b border-amber-400/20 bg-amber-500/[0.07] px-4 py-3">
          <p className="text-sm font-bold leading-7 text-amber-100">
            أنت الآن في قائمة الانتظار — عدد الطلاب قبلك في الدور: {queueAhead} — سيبدأ حل حسابك تلقائياً فور انتهاء الطالب الحالي
          </p>
        </div>
      ) : null}

      {countdown !== null && countdown > 0 && phase !== "queued" ? (
        <div className="border-b border-cyan-400/20 bg-cyan-500/[0.06] px-4 py-2.5 text-center">
          <p className="text-sm font-bold text-cyan-100">
            سيبدأ تسجيل الدخول خلال <span className="font-mono text-base text-white">{countdown}</span> ثوانٍ
          </p>
        </div>
      ) : null}

      {/* log body */}
      <div
        ref={bodyRef}
        className="aura-scroll relative h-[380px] overflow-y-auto bg-[#04060e]/85 px-4 py-4 md:h-[440px]"
        dir="rtl"
      >
        <div className="grid-noise pointer-events-none absolute inset-0 opacity-40" />
        {running ? (
          <div className="animate-scan pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-indigo-500/12 to-transparent" />
        ) : null}
        <div className="relative font-mono">
          {lines.length === 0 ? (
            <p className="text-sm text-slate-500">
              في انتظار بدء التنفيذ<span className="animate-blink mr-1 text-indigo-300">▌</span>
            </p>
          ) : (
            lines.map((line) => <TerminalRow key={line.id} line={line} />)
          )}
          {running ? <span className="animate-blink mr-1 inline-block h-4 w-2 translate-y-1 bg-emerald-400/80" /> : null}
        </div>
      </div>

      {/* completion summary */}
      {phase === "done" && summary ? (
        <div className="border-t border-emerald-400/20 bg-emerald-500/[0.07] px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm font-black text-emerald-200">
              <CheckCircle2 className="h-5 w-5 drop-shadow-[0_0_10px_rgba(16,185,129,0.9)]" />
              اكتمل حل المنهج بالكامل بنجاح <span className="aura-check font-mono">✓</span>
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-1.5 text-emerald-100">
                الدروس والمستويات: {summary.lessons}
              </span>
              <span className="rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-3 py-1.5 text-cyan-100">
                الامتحانات: {summary.exams}
              </span>
              <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-slate-200">
                الزمن: {formatDuration(summary.duration_seconds)}
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {phase === "failed" || phase === "halted" ? (
        <div className="border-t border-rose-400/20 bg-rose-500/[0.06] px-5 py-3.5">
          <p className="flex items-center gap-2 text-sm font-bold text-rose-200">
            <XCircle className="h-4 w-4" />
            {phase === "failed"
              ? "توقف التنفيذ — لم يتم خصم أي رصيد من حسابك."
              : "تم إيقاف العملية."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
