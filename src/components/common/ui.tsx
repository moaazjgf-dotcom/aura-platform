"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy, Loader2, X } from "lucide-react";

export function Panel({
  children,
  className = "",
  glow = false,
}: {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}) {
  return (
    <div className={`aura-glass rounded-3xl ${glow ? "aura-border-glow" : ""} ${className}`}>{children}</div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  center = true,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  center?: boolean;
}) {
  return (
    <div className={`mb-10 ${center ? "text-center" : ""}`}>
      {eyebrow ? (
        <span className="mb-3 inline-block rounded-full border border-indigo-400/25 bg-indigo-500/10 px-4 py-1 text-xs font-bold tracking-wide text-indigo-200">
          {eyebrow}
        </span>
      ) : null}
      <h2 className="text-3xl font-extrabold text-white md:text-4xl">{title}</h2>
      {subtitle ? <p className="mx-auto mt-3 max-w-2xl text-sm leading-7 text-slate-300/80 md:text-base">{subtitle}</p> : null}
    </div>
  );
}

export function Pill({
  tone = "info",
  children,
  className = "",
}: {
  tone?: "info" | "success" | "warning" | "error" | "violet";
  children: ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    info: "border-cyan-400/30 bg-cyan-500/10 text-cyan-200",
    success: "border-emerald-400/30 bg-emerald-500/10 text-emerald-200",
    warning: "border-amber-400/30 bg-amber-500/10 text-amber-200",
    error: "border-rose-400/30 bg-rose-500/10 text-rose-200",
    violet: "border-violet-400/30 bg-violet-500/10 text-violet-200",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full border transition-all duration-300 ${
        checked
          ? "border-emerald-400/50 bg-emerald-500/25 shadow-[0_0_18px_-4px_rgba(16,185,129,0.75)]"
          : "border-slate-500/30 bg-slate-700/30"
      } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
      style={{ width: "3.25rem" }}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full transition-all duration-300 ${
          checked ? "translate-x-[-1.65rem] bg-emerald-400" : "translate-x-[-0.35rem] bg-slate-400"
        }`}
      />
    </button>
  );
}

export function Field({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hint,
  error,
  icon,
  dir,
  maxLength,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  type?: string;
  placeholder?: string;
  hint?: string;
  error?: string;
  icon?: ReactNode;
  dir?: "rtl" | "ltr";
  maxLength?: number;
}) {
  return (
    <label className="block">
      {label ? <span className="mb-2 block text-sm font-bold text-slate-200">{label}</span> : null}
      <span className="relative block">
        {icon ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-indigo-300/70">{icon}</span> : null}
        <input
          type={type}
          value={value}
          dir={dir}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`aura-input ${icon ? "pr-10" : ""} ${error ? "border-rose-400/60" : ""}`}
        />
      </span>
      {error ? <span className="mt-1.5 block text-xs font-semibold text-rose-300">{error}</span> : null}
      {!error && hint ? <span className="mt-1.5 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  hint,
}: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  hint?: string;
}) {
  return (
    <label className="block">
      {label ? <span className="mb-2 block text-sm font-bold text-slate-200">{label}</span> : null}
      <textarea
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="aura-input aura-scroll resize-y leading-7"
      />
      {hint ? <span className="mt-1.5 block text-xs text-slate-400">{hint}</span> : null}
    </label>
  );
}

export function CopyButton({ value, label = "نسخ" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
        } catch {
          const area = document.createElement("textarea");
          area.value = value;
          document.body.appendChild(area);
          area.select();
          document.execCommand("copy");
          document.body.removeChild(area);
        }
        setCopied(true);
      }}
      className="aura-btn-ghost inline-flex items-center gap-2 px-3 py-2 text-xs"
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "تم النسخ" : label}
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  width = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#03050c]/85 backdrop-blur-md" onClick={onClose} />
      <div className={`aura-glass aura-border-glow animate-fade-up relative w-full ${width} rounded-3xl p-6 shadow-2xl`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h3 className="text-xl font-extrabold text-white">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="rounded-xl border border-white/10 p-2 text-slate-300 transition hover:border-rose-400/40 hover:text-rose-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="aura-scroll max-h-[70vh] overflow-y-auto pl-1">{children}</div>
        {footer ? <div className="mt-6 flex flex-wrap items-center justify-end gap-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} />;
}

export function StatTile({
  label,
  value,
  icon,
  tone = "violet",
}: {
  label: string;
  value: string | number;
  icon?: ReactNode;
  tone?: "violet" | "cyan" | "emerald" | "amber" | "rose";
}) {
  const tones: Record<string, string> = {
    violet: "from-indigo-500/20 to-violet-500/10 text-violet-200",
    cyan: "from-cyan-500/20 to-sky-500/10 text-cyan-200",
    emerald: "from-emerald-500/20 to-teal-500/10 text-emerald-200",
    amber: "from-amber-500/20 to-orange-500/10 text-amber-200",
    rose: "from-rose-500/20 to-pink-500/10 text-rose-200",
  };
  return (
    <div className={`aura-glass-soft rounded-2xl bg-gradient-to-br p-4 ${tones[tone]}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-300/85">{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-black text-white">{value}</div>
    </div>
  );
}
