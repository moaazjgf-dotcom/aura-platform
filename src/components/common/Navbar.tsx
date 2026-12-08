"use client";

import { useEffect, useState } from "react";
import { Crown, MessageCircle, Send, Sparkles } from "lucide-react";
import type { PublicConfig } from "@/types";
import { buildLink } from "@/lib/links";

interface NavbarProps {
  config: PublicConfig;
  onOpenVip: () => void;
  onNavigateHome: () => void;
}

export default function Navbar({ config, onOpenVip, onNavigateHome }: NavbarProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const telegram = buildLink("telegram", config.contact.telegramUsername, config.contact.telegramLink);
  const whatsapp = buildLink("whatsapp", config.contact.whatsappNumber, config.contact.whatsappLink);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-300 ${
        scrolled ? "aura-glass border-b border-white/5 py-2.5" : "bg-transparent py-4"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 md:px-6">
        <button
          type="button"
          onClick={onNavigateHome}
          data-aura-stealth="brand"
          className="group flex select-none items-center gap-3 text-right"
          aria-label={config.branding.heroTitle}
        >
          <span className="relative flex h-11 w-11 items-center justify-center rounded-2xl aura-gradient-bg shadow-[0_10px_30px_-12px_rgba(139,92,246,0.95)]">
            <Sparkles className="h-5 w-5 text-white" strokeWidth={2.4} />
            <span className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/25" />
          </span>
          <span className="leading-tight">
            <span className="block text-lg font-black tracking-tight text-white md:text-xl">
              {config.branding.platformName}
              <span className="mx-1.5 text-slate-500">|</span>
              <span className="aura-gradient-text font-alt">{config.branding.platformNameEn}</span>
            </span>
            <span className="block text-[11px] font-semibold text-slate-400">{config.branding.heroBadge}</span>
          </span>
        </button>

        <div className="flex items-center gap-2">
          {telegram ? (
            <a
              href={telegram}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="الدعم عبر تليجرام"
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/10 text-sky-200 transition hover:bg-sky-500/20 sm:flex"
            >
              <Send className="h-4 w-4" />
            </a>
          ) : null}
          {whatsapp ? (
            <a
              href={whatsapp}
              target="_blank"
              rel="noreferrer noopener"
              aria-label="الدعم عبر واتساب"
              className="hidden h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-200 transition hover:bg-emerald-500/20 sm:flex"
            >
              <MessageCircle className="h-4 w-4" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={onOpenVip}
            className="aura-btn-primary inline-flex items-center gap-2 px-4 py-2.5 text-sm"
          >
            <Crown className="h-4 w-4" strokeWidth={2.4} />
            دخول VIP بكود
          </button>
        </div>
      </div>
    </header>
  );
}
