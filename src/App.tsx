"use client";

import { useEffect, useState } from "react";
import Navbar from "@/components/common/Navbar";
import Footer from "@/components/common/Footer";
import MaintenanceScreen from "@/components/common/MaintenanceScreen";
import StealthAdminModal from "@/components/admin/StealthAdminModal";
import VipAccessModal from "@/components/vip/VipAccessModal";
import VipWorkspace from "@/components/vip/VipWorkspace";
import HomePage from "@/views/HomePage";
import AdminDashboardPage from "@/views/AdminDashboardPage";
import { PlatformProvider, usePlatformStore } from "@/hooks/usePlatformStore";
import { useStealthAdminTriggers } from "@/hooks/useStealthAdminTriggers";

function AppInner() {
  const store = usePlatformStore();
  const [vipModalOpen, setVipModalOpen] = useState(false);

  const stealth = useStealthAdminTriggers({
    config: store.config,
    enabled: !store.adminOpen,
    onUnlockRequest: () => setVipModalOpen(false),
  });

  // Live theme injection — admin colour edits apply instantly across every surface.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--aura-from", store.config.branding.colorFrom);
    root.style.setProperty("--aura-via", store.config.branding.colorVia);
    root.style.setProperty("--aura-to", store.config.branding.colorTo);
  }, [store.config.branding.colorFrom, store.config.branding.colorVia, store.config.branding.colorTo]);

  // Shareable VIP deep link (/?vip=CODE) — cleaned from the address bar immediately.
  useEffect(() => {
    if (!store.ready) return;
    const params = new URLSearchParams(window.location.search);
    const incoming = params.get("vip");
    if (!incoming) return;
    params.delete("vip");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
    void store.submitEntryCode(incoming).then((result) => {
      if (!result.ok) setVipModalOpen(true);
    });
  }, [store.ready, store.submitEntryCode]);

  useEffect(() => {
    if (store.adminOpen) window.scrollTo({ top: 0 });
  }, [store.adminOpen]);

  // 1) Internal stealth admin dashboard — rendered as a full-screen app state, never a route.
  if (store.adminOpen && store.identity) {
    return <AdminDashboardPage />;
  }

  // 2) Maintenance mode gates the public platform only.
  if (store.config.maintenance.enabled) {
    return <MaintenanceScreen message={store.config.maintenance.message} />;
  }

  return (
    <div className="relative min-h-screen">
      <Navbar
        config={store.config}
        onOpenVip={() => setVipModalOpen(true)}
        onNavigateHome={() => {
          store.setVipSession(null);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {store.vipSession ? <VipWorkspace config={store.config} /> : <HomePage onOpenVip={() => setVipModalOpen(true)} />}

      <Footer config={store.config} />

      <VipAccessModal open={vipModalOpen} onClose={() => setVipModalOpen(false)} />
      <StealthAdminModal open={stealth.gateOpen} onClose={stealth.closeGate} />
    </div>
  );
}

export default function App() {
  return (
    <PlatformProvider>
      <AppInner />
    </PlatformProvider>
  );
}
