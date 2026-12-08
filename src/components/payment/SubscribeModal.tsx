"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Loader2, MessageCircle, Send, ShieldAlert } from "lucide-react";
import { Modal } from "@/components/common/ui";
import { EGYPT_PHONE_REGEX } from "@/lib/validation";
import type { PricingPackage, PublicConfig } from "@/types";

interface SubscribeModalProps {
  open: boolean;
  onClose: () => void;
  pkg: PricingPackage | null;
  config: PublicConfig;
}

export default function SubscribeModal({ open, onClose, pkg, config }: SubscribeModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState<"telegram" | "whatsapp">("telegram");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ orderCode: string; link: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setName("");
      setPhone("");
      setError("");
      setResult(null);
      setBusy(false);
      setChannel("telegram");
    }
  }, [open]);

  const hasTelegram = Boolean(config.contact.telegramUsername.trim() || config.contact.telegramLink.trim());
  const hasWhatsapp = Boolean(config.contact.whatsappNumber.replace(/[^0-9]/g, "") || config.contact.whatsappLink.trim());

  const submit = async () => {
    if (!pkg) return;
    if (!name.trim()) {
      setError("برجاء إدخال الاسم بالكامل");
      return;
    }
    if (!EGYPT_PHONE_REGEX.test(phone.trim())) {
      setError("برجاء إدخال رقم هاتف مصري صحيح من 11 رقماً");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageId: pkg.id, studentName: name.trim(), phone: phone.trim(), channel }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string; order?: { orderCode: string }; link?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "تعذّر إنشاء الطلب");
        setBusy(false);
        return;
      }
      const orderCode = data.order?.orderCode ?? "";
      const link = data.link ?? "";
      setResult({ orderCode, link });
      if (link) window.open(link, "_blank", "noopener,noreferrer");
    } catch {
      setError("تعذّر الاتصال بالمنصة، حاول مرة أخرى");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={result ? "تم إنشاء طلبك بنجاح" : `اشترك في ${pkg?.name ?? "الباقة"}`}
      width="max-w-xl"
      footer={
        result ? (
          <button type="button" onClick={onClose} className="aura-btn-primary px-6 py-2.5 text-sm">
            تم
          </button>
        ) : (
          <>
            <button type="button" onClick={onClose} className="aura-btn-ghost px-5 py-2.5 text-sm">
              إلغاء
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={busy || (channel === "telegram" && !hasTelegram) || (channel === "whatsapp" && !hasWhatsapp)}
              className="aura-btn-primary inline-flex items-center gap-2 px-6 py-2.5 text-sm"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : channel === "telegram" ? <Send className="h-4 w-4" /> : <MessageCircle className="h-4 w-4" />}
              {channel === "telegram" ? "إرسال الطلب عبر تليجرام للتفعيل الفوري" : "إرسال الطلب عبر واتساب للتفعيل الفوري"}
            </button>
          </>
        )
      }
    >
      {!pkg ? null : result ? (
        <div className="space-y-4 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-400/30 bg-emerald-500/12">
            <CheckCircle2 className="h-7 w-7 text-emerald-300" />
          </span>
          <p className="text-sm leading-8 text-slate-300">
            تم حفظ طلبك برقم <span className="font-mono font-black text-white" dir="ltr">{result.orderCode}</span>
            <br />
            {result.link
              ? "تم فتح محادثة الدعم في نافذة جديدة لإتمام التفعيل الفوري."
              : "تواصل مع الدعم لإتمام التفعيل — لم يتم ضبط وسيلة التواصل بعد."}
          </p>
          {result.link ? (
            <a
              href={result.link}
              target="_blank"
              rel="noreferrer noopener"
              className="aura-btn-ghost inline-flex items-center gap-2 px-5 py-2.5 text-xs"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              إعادة فتح محادثة الدعم
            </a>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="aura-glass-soft rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-extrabold text-white">{pkg.name}</span>
              <span className="aura-gradient-text text-xl font-black">{pkg.price} جنيه</span>
            </div>
            <p className="mt-1.5 text-xs leading-6 text-slate-400">
              {pkg.description || `${pkg.accounts} حساب — ${pkg.durationLabel || "تفعيل فوري"}`}
            </p>
          </div>

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-slate-200">الاسم بالكامل</span>
            <input value={name} onChange={(event) => setName(event.target.value)} className="aura-input" placeholder="مثال: أحمد محمد" />
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-bold text-slate-200">رقم الهاتف</span>
            <input
              value={phone}
              onChange={(event) => setPhone(event.target.value.replace(/[^0-9]/g, "").slice(0, 11))}
              dir="ltr"
              inputMode="numeric"
              className="aura-input text-left font-mono"
              placeholder="01XXXXXXXXX"
            />
          </label>

          <div>
            <span className="mb-2 block text-sm font-bold text-slate-200">وسيلة إرسال الطلب</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setChannel("telegram")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  channel === "telegram"
                    ? "border-sky-400/50 bg-sky-500/12 text-sky-100"
                    : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20"
                }`}
              >
                <Send className="h-4 w-4" />
                تليجرام
                {!hasTelegram ? <span className="text-[10px] text-amber-300">(غير مفعّل)</span> : null}
              </button>
              <button
                type="button"
                onClick={() => setChannel("whatsapp")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  channel === "whatsapp"
                    ? "border-emerald-400/50 bg-emerald-500/12 text-emerald-100"
                    : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                واتساب
                {!hasWhatsapp ? <span className="text-[10px] text-amber-300">(غير مفعّل)</span> : null}
              </button>
            </div>
          </div>

          {config.contact.vodafoneCash || config.contact.instapay ? (
            <div className="rounded-2xl border border-white/8 bg-white/[0.02] p-4 text-xs leading-7 text-slate-400">
              {config.contact.vodafoneCash ? (
                <p>
                  فودافون كاش: <span className="font-mono text-slate-200" dir="ltr">{config.contact.vodafoneCash}</span>
                </p>
              ) : null}
              {config.contact.instapay ? (
                <p>
                  انستاباي: <span className="font-mono text-slate-200" dir="ltr">{config.contact.instapay}</span>
                </p>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p className="flex items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-4 py-3 text-xs font-bold text-rose-200">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
