"use client";

import { Bot, MessageCircle, Send } from "lucide-react";
import type { PublicConfig } from "@/types";
import { buildLink } from "@/lib/links";

export default function Footer({ config }: { config: PublicConfig }) {
  const telegram = buildLink("telegram", config.contact.telegramUsername, config.contact.telegramLink);
  const whatsapp = buildLink("whatsapp", config.contact.whatsappNumber, config.contact.whatsappLink);
  const year = new Date().getFullYear();

  return (
    <footer className="relative mt-24 border-t border-white/5 bg-[#04060d]/80">
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-6">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <div className="text-xl font-black text-white">
              {config.branding.platformName}
              <span className="mx-1.5 text-slate-600">|</span>
              <span className="aura-gradient-text font-alt">{config.branding.platformNameEn}</span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-7 text-slate-400">{config.branding.heroSubtitle}</p>
          </div>

          <div>
            <h4 className="mb-4 text-sm font-extrabold text-slate-200">تواصل مباشر مع الدعم</h4>
            <div className="flex flex-wrap gap-3">
              <a
                href={telegram || "#"}
                target="_blank"
                rel="noreferrer noopener"
                aria-disabled={!telegram}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                  telegram
                    ? "border-sky-400/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20"
                    : "cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-600"
                }`}
              >
                <Send className="h-4 w-4" />
                تليجرام
              </a>
              <a
                href={whatsapp || "#"}
                target="_blank"
                rel="noreferrer noopener"
                aria-disabled={!whatsapp}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition ${
                  whatsapp
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                    : "cursor-not-allowed border-white/5 bg-white/[0.02] text-slate-600"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                واتساب
              </a>
            </div>
            {config.contact.vodafoneCash ? (
              <p className="mt-4 text-xs text-slate-500">
                فودافون كاش: <span className="font-mono text-slate-300" dir="ltr">{config.contact.vodafoneCash}</span>
              </p>
            ) : null}
            {config.contact.instapay ? (
              <p className="mt-1 text-xs text-slate-500">
                انستاباي: <span className="font-mono text-slate-300" dir="ltr">{config.contact.instapay}</span>
              </p>
            ) : null}
          </div>

          <div className="md:text-left">
            {config.footer.showCreatorStamp && config.footer.creatorStamp ? (
              <p className="text-sm font-bold text-slate-300">صنع بواسطة {config.footer.creatorStamp}</p>
            ) : null}
            {config.footer.showModelBadge && config.footer.modelName ? (
              <p className="mt-3 inline-flex items-center gap-2 rounded-xl border border-white/8 bg-white/[0.03] px-3 py-2 text-[11px] font-semibold text-slate-400">
                <Bot className="h-3.5 w-3.5 text-indigo-300" />
                تم بناء هذه المنصة بواسطة نموذج {config.footer.modelName}
              </p>
            ) : null}
          </div>
        </div>

        <div
          data-aura-stealth="copyright"
          className="mt-10 select-none border-t border-white/5 pt-6 text-center text-xs text-slate-500"
        >
          © {year} {config.branding.platformName} | {config.branding.platformNameEn} — {config.footer.copyright}
        </div>
      </div>
    </footer>
  );
}
