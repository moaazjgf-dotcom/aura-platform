"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Blocks,
  Cable,
  FileJson,
  KeyRound,
  LayoutGrid,
  ListOrdered,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Tags,
  Users,
} from "lucide-react";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import TabOverviewLogs from "@/components/admin/TabOverviewLogs";
import TabCurriculumToggles from "@/components/admin/TabCurriculumToggles";
import TabFreeQueueControls from "@/components/admin/TabFreeQueueControls";
import TabVipGenerator from "@/components/admin/TabVipGenerator";
import TabSubAdmins from "@/components/admin/TabSubAdmins";
import TabPricingContact from "@/components/admin/TabPricingContact";
import TabBrandingFooter from "@/components/admin/TabBrandingFooter";
import TabEndpointsConfig from "@/components/admin/TabEndpointsConfig";
import TabJsonFiles from "@/components/admin/TabJsonFiles";
import type { PermissionKey } from "@/types";

interface TabDefinition {
  key: PermissionKey;
  label: string;
  icon: React.ReactNode;
  superOnly?: boolean;
}

const TABS: TabDefinition[] = [
  { key: "overview", label: "نظرة عامة وسجل العمليات", icon: <Activity className="h-4 w-4" /> },
  { key: "curriculum", label: "التحكم في المراحل والمواد", icon: <Blocks className="h-4 w-4" /> },
  { key: "freeQueue", label: "القسم المجاني ونظام الدور", icon: <ListOrdered className="h-4 w-4" /> },
  { key: "vipGenerator", label: "مولد أكواد وروابط VIP", icon: <KeyRound className="h-4 w-4" /> },
  { key: "subAdmins", label: "المشرفون والصلاحيات", icon: <Users className="h-4 w-4" />, superOnly: true },
  { key: "pricing", label: "الباقات والتليجرام والواتساب", icon: <Tags className="h-4 w-4" /> },
  { key: "branding", label: "الهوية والدخول السري والفوتر", icon: <Palette className="h-4 w-4" /> },
  { key: "endpoints", label: "السيرفر والروابط والتأخير", icon: <Cable className="h-4 w-4" />, superOnly: true },
  { key: "jsonFiles", label: "ملفات الدروس والامتحانات", icon: <FileJson className="h-4 w-4" />, superOnly: true },
];

export default function AdminDashboardPage() {
  const { identity, dashboard, dashboardLoading, refreshDashboard, logoutAdmin, config } = usePlatformStore();
  const [active, setActive] = useState<PermissionKey>("overview");

  const allowedTabs = useMemo(
    () =>
      TABS.filter((tab) => {
        if (!identity) return false;
        if (tab.superOnly) return identity.role === "super";
        return identity.role === "super" || identity.permissions.includes(tab.key);
      }),
    [identity],
  );

  useEffect(() => {
    if (allowedTabs.length > 0 && !allowedTabs.some((tab) => tab.key === active)) {
      setActive(allowedTabs[0].key);
    }
  }, [allowedTabs, active]);

  useEffect(() => {
    const timer = setInterval(() => {
      void refreshDashboard();
    }, 15000);
    return () => clearInterval(timer);
  }, [refreshDashboard]);

  if (!identity) return null;

  return (
    <div className="fixed inset-0 z-[100] overflow-y-auto bg-[#05070f]">
      <div className="grid-noise pointer-events-none fixed inset-0 opacity-40" />

      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#060912]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 md:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl aura-gradient-bg">
              <LayoutGrid className="h-5 w-5 text-white" strokeWidth={2.3} />
            </span>
            <div>
              <p className="text-sm font-black text-white">
                لوحة التحكم الداخلية — {config.branding.platformName} | {config.branding.platformNameEn}
              </p>
              <p className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-slate-400">
                <ShieldCheck className={`h-3.5 w-3.5 ${identity.role === "super" ? "text-emerald-300" : "text-cyan-300"}`} />
                {identity.role === "super" ? "المدير العام — صلاحيات كاملة" : `مشرف فرعي — ${identity.name}`}
                {identity.role === "sub" ? (
                  <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px]">
                    حد الحسابات: {identity.distributedAccounts} / {identity.maxTotalAccounts}
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshDashboard()}
              className="aura-btn-ghost inline-flex items-center gap-2 px-3.5 py-2 text-[11px]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${dashboardLoading ? "animate-spin" : ""}`} />
              تحديث
            </button>
            <button
              type="button"
              onClick={() => void logoutAdmin()}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-[11px] font-bold text-rose-200 transition hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              الخروج من لوحة التحكم والعودة للمنصة
            </button>
          </div>
        </div>
      </header>

      <div className="relative mx-auto flex max-w-[1500px] flex-col gap-6 px-4 py-6 lg:flex-row md:px-6">
        <nav className="aura-scroll lg:sticky lg:top-24 lg:h-fit lg:w-72 lg:shrink-0">
          <div className="aura-glass flex gap-2 overflow-x-auto rounded-2xl p-2 lg:flex-col lg:overflow-visible">
            {allowedTabs.map((tab, index) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActive(tab.key)}
                className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-right text-xs font-bold transition-all duration-200 ${
                  active === tab.key
                    ? "aura-gradient-bg text-white shadow-[0_12px_30px_-16px_rgba(139,92,246,1)]"
                    : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100"
                }`}
              >
                <span className="shrink-0">{tab.icon}</span>
                <span className="whitespace-nowrap lg:whitespace-normal">
                  <span className="mr-1 font-mono text-[10px] opacity-60">{index + 1}.</span>
                  {tab.label}
                </span>
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 flex-1">
          {!dashboard ? (
            <div className="aura-glass flex items-center justify-center gap-3 rounded-2xl px-6 py-16 text-sm text-slate-400">
              <RefreshCw className="h-4 w-4 animate-spin" />
              جارٍ تحميل بيانات لوحة التحكم...
            </div>
          ) : (
            <>
              {active === "overview" ? <TabOverviewLogs /> : null}
              {active === "curriculum" ? <TabCurriculumToggles /> : null}
              {active === "freeQueue" ? <TabFreeQueueControls /> : null}
              {active === "vipGenerator" ? <TabVipGenerator /> : null}
              {active === "subAdmins" ? <TabSubAdmins /> : null}
              {active === "pricing" ? <TabPricingContact /> : null}
              {active === "branding" ? <TabBrandingFooter /> : null}
              {active === "endpoints" ? <TabEndpointsConfig /> : null}
              {active === "jsonFiles" ? <TabJsonFiles /> : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
