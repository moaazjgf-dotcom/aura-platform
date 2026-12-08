"use client";

import { useState } from "react";
import { KeyRound, Loader2, ShieldAlert, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/common/ui";
import { usePlatformStore } from "@/hooks/usePlatformStore";

/**
 * Internal stealth gate — opened only by the 15-tap gesture or the keyboard sequence.
 * Never referenced by any public link, button or URL route.
 */
export default function StealthAdminModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { submitEntryCode } = usePlatformStore();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const close = () => {
    setCode("");
    setError("");
    onClose();
  };

  const onSubmit = async () => {
    if (!code.trim()) {
      setError("أدخل كود الدخول السري");
      return;
    }
    setBusy(true);
    setError("");
    const result = await submitEntryCode(code);
    setBusy(false);
    if (result.ok && result.kind === "admin") {
      setCode("");
      onClose();
      return;
    }
    if (result.ok && result.kind === "vip") {
      setCode("");
      onClose();
      return;
    }
    setError(result.error ?? "كود الدخول السري غير صحيح");
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="كود الدخول السري"
      width="max-w-md"
      footer={
        <>
          <button type="button" onClick={close} className="aura-btn-ghost px-5 py-2.5 text-sm">
            إلغاء
          </button>
          <button type="button" onClick={onSubmit} disabled={busy} className="aura-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            دخول
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <label className="block">
          <span className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-200">
            <KeyRound className="h-4 w-4 text-indigo-300" />
            أدخل كود الدخول السري للمتابعة
          </span>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            onKeyDown={(event) => {
              if (event.key === "Enter") void onSubmit();
            }}
            type="password"
            dir="ltr"
            autoFocus
            autoComplete="off"
            placeholder="••••••••••••"
            className="aura-input text-center font-mono text-base tracking-[0.2em]"
          />
        </label>
        {error ? (
          <p className="flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-4 py-3 text-xs font-bold text-rose-200">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
