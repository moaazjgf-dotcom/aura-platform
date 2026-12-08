"use client";

import { useState } from "react";
import { Crown, KeyRound, Loader2, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/common/ui";
import { usePlatformStore } from "@/hooks/usePlatformStore";

export default function VipAccessModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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
      setError("أدخل كود الدخول الخاص بك");
      return;
    }
    setBusy(true);
    setError("");
    const result = await submitEntryCode(code);
    setBusy(false);
    if (result.ok) {
      setCode("");
      onClose();
      return;
    }
    setError(result.error ?? "تعذّر التحقق من الكود");
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="دخول VIP بكود"
      footer={
        <>
          <button type="button" onClick={close} className="aura-btn-ghost px-5 py-2.5 text-sm">
            إلغاء
          </button>
          <button type="button" onClick={onSubmit} disabled={busy} className="aura-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            تفعيل الدخول
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl border border-violet-400/20 bg-violet-500/[0.07] p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-violet-400/25 bg-violet-500/12 text-violet-200">
            <Crown className="h-5 w-5" />
          </span>
          <p className="text-xs leading-6 text-slate-300">
            أدخل الكود الذي استلمته من إدارة المنصة لفتح مساحة العمل الخاصة بك ومتابعة رصيد حساباتك.
          </p>
        </div>

        <label className="block">
          <span className="mb-2 block text-sm font-bold text-slate-200">أدخل كود الدخول الخاص بك</span>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            onKeyDown={(event) => {
              if (event.key === "Enter") void onSubmit();
            }}
            dir="ltr"
            autoFocus
            placeholder="AURA-VIP-XXXXXX"
            className="aura-input text-center font-mono text-base tracking-[0.18em]"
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
