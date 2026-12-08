"use client";

import { Wrench } from "lucide-react";

export default function MaintenanceScreen({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#05070f] px-4">
      <div className="grid-noise pointer-events-none absolute inset-0 opacity-60" />
      <div className="aura-glass aura-border-glow animate-fade-up relative w-full max-w-lg rounded-3xl p-10 text-center">
        <span className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10">
          <Wrench className="h-7 w-7 text-amber-300" />
        </span>
        <h1 className="text-2xl font-black text-white">المنصة في وضع الصيانة</h1>
        <p className="mt-4 text-sm leading-8 text-slate-300">{message}</p>
      </div>
    </div>
  );
}
