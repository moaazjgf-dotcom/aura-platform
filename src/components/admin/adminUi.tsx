"use client";

import { useState, type ReactNode } from "react";
import { Check, Loader2, Save, Trash2 } from "lucide-react";

export function AdminCard({
  title,
  description,
  action,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`aura-glass rounded-2xl p-5 md:p-6 ${className}`}>
      {(title || action) && (
        <header className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-white/8 pb-4">
          <div>
            {title ? <h3 className="text-base font-black text-white">{title}</h3> : null}
            {description ? <p className="mt-1 text-xs leading-6 text-slate-400">{description}</p> : null}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold text-slate-100">{label}</p>
        {hint ? <p className="mt-0.5 text-[11px] leading-5 text-slate-500">{hint}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        style={{ width: "3.25rem" }}
        className={`relative inline-flex h-7 shrink-0 items-center rounded-full border transition-all duration-300 ${
          checked
            ? "border-emerald-400/50 bg-emerald-500/25 shadow-[0_0_18px_-4px_rgba(16,185,129,0.8)]"
            : "border-slate-500/30 bg-slate-700/30"
        } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
      >
        <span
          className={`inline-block h-5 w-5 transform rounded-full transition-all duration-300 ${
            checked ? "translate-x-[-1.65rem] bg-emerald-400" : "translate-x-[-0.35rem] bg-slate-400"
          }`}
        />
      </button>
    </div>
  );
}

export function LabeledInput({
  label,
  value,
  onChange,
  placeholder,
  dir,
  type = "text",
  hint,
  className = "",
}: {
  label: string;
  value: string | number;
  onChange: (next: string) => void;
  placeholder?: string;
  dir?: "rtl" | "ltr";
  type?: string;
  hint?: string;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-2 block text-xs font-bold text-slate-300">{label}</span>
      <input
        type={type}
        dir={dir}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="aura-input text-sm"
      />
      {hint ? <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function LabeledArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  hint,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-bold text-slate-300">{label}</span>
      <textarea rows={rows} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} className="aura-input aura-scroll text-sm leading-7" />
      {hint ? <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function SaveBar({
  onSave,
  busy = false,
  dirty = false,
  savedLabel = "تم الحفظ",
}: {
  onSave: () => void;
  busy?: boolean;
  dirty?: boolean;
  savedLabel?: string;
}) {
  const [flash, setFlash] = useState(false);
  return (
    <div className="sticky bottom-0 z-20 mt-6 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#070b16]/95 px-4 py-3 backdrop-blur">
      <span className="text-[11px] font-semibold text-slate-500">
        {flash ? savedLabel : dirty ? "لديك تغييرات غير محفوظة" : "كل التغييرات محفوظة"}
      </span>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          onSave();
          setFlash(true);
          setTimeout(() => setFlash(false), 1800);
        }}
        className="aura-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : flash ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
        {busy ? "جارٍ الحفظ..." : "حفظ التغييرات"}
      </button>
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "success" | "warning" | "error"; children: ReactNode }) {
  const tones = {
    info: "border-cyan-400/25 bg-cyan-500/[0.07] text-cyan-100",
    success: "border-emerald-400/25 bg-emerald-500/[0.07] text-emerald-100",
    warning: "border-amber-400/25 bg-amber-500/[0.07] text-amber-100",
    error: "border-rose-400/25 bg-rose-500/[0.07] text-rose-100",
  };
  return <p className={`rounded-xl border px-4 py-3 text-xs font-bold leading-6 ${tones[tone]}`}>{children}</p>;
}

export function DangerButton({ onClick, label = "حذف", disabled = false }: { onClick: () => void; label?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/25 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-40"
    >
      <Trash2 className="h-3 w-3" />
      {label}
    </button>
  );
}

export function GhostButton({ onClick, children, disabled = false }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="aura-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-xs disabled:opacity-40">
      {children}
    </button>
  );
}

export function PrimaryButton({ onClick, children, disabled = false }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="aura-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-xs disabled:opacity-50">
      {children}
    </button>
  );
}

export function Th({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <th className={`whitespace-nowrap px-3 py-2.5 text-right text-[11px] font-black text-slate-400 ${className}`}>{children}</th>;
}

export function Td({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return <td className={`px-3 py-3 align-middle text-xs text-slate-300 ${className}`}>{children}</td>;
}

export function TableShell({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="aura-scroll overflow-x-auto rounded-xl border border-white/8">
      <table className="w-full min-w-[640px] border-collapse">
        <thead className="bg-white/[0.03]">{head}</thead>
        <tbody className="divide-y divide-white/5">{children}</tbody>
      </table>
    </div>
  );
}
