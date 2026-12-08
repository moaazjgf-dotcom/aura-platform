"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  createDefaultConfig,
  toPublicConfig,
  type AdminIdentity,
  type AppConfigData,
  type DashboardData,
  type PricingPackage,
  type PublicConfig,
  type VipCode,
} from "@/types";

const ADMIN_SESSION_KEY = "aura_internal_admin_session";
const VIP_SESSION_KEY = "aura_vip_session";

export interface VipSession {
  vip: VipCode;
  activatedAt: number;
}

interface PlatformStoreValue {
  ready: boolean;
  config: PublicConfig;
  packages: PricingPackage[];
  refresh: () => Promise<void>;

  identity: AdminIdentity | null;
  adminOpen: boolean;
  setAdminOpen: (open: boolean) => void;
  dashboard: DashboardData | null;
  dashboardLoading: boolean;
  refreshDashboard: () => Promise<void>;
  submitEntryCode: (code: string) => Promise<EntryResult>;
  logoutAdmin: () => Promise<void>;
  saveConfig: (patch: Partial<AppConfigData>) => Promise<void>;
  mutate: (path: string, method: "POST" | "PUT" | "DELETE", body?: unknown) => Promise<MutationResult>;

  vipSession: VipSession | null;
  setVipSession: (session: VipSession | null) => void;
}

export interface EntryResult {
  ok: boolean;
  kind?: "admin" | "vip";
  identity?: AdminIdentity;
  vip?: VipCode;
  error?: string;
}

export interface MutationResult {
  ok: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

const PlatformStoreContext = createContext<PlatformStoreValue | null>(null);

export function PlatformProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<PublicConfig>(() => toPublicConfig(createDefaultConfig()));
  const [packages, setPackages] = useState<PricingPackage[]>([]);
  const [identity, setIdentity] = useState<AdminIdentity | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [vipSession, setVipSessionState] = useState<VipSession | null>(null);
  const requestedDashboard = useRef(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; config?: PublicConfig; packages?: PricingPackage[] };
      if (data.ok && data.config) {
        setConfig(data.config);
        setPackages(data.packages ?? []);
      }
    } catch {
      /* offline-safe: keep last known state */
    } finally {
      setReady(true);
    }
  }, []);

  const refreshDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await fetch("/api/admin/data", { cache: "no-store" });
      const data = (await res.json()) as DashboardData & { ok: boolean };
      if (res.ok && data.ok) {
        setDashboard({
          config: data.config,
          kpis: data.kpis ?? {},
          packages: data.packages ?? [],
          orders: data.orders ?? [],
          vipCodes: data.vipCodes ?? [],
          subAdmins: data.subAdmins ?? [],
          logs: data.logs ?? [],
          queue: data.queue ?? [],
          curriculum: data.curriculum ?? [],
        });
      }
    } catch {
      /* keep previous snapshot */
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  // Restore persisted sessions (sessionStorage only — never localStorage).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refresh();
      try {
        const rawVip = window.sessionStorage.getItem(VIP_SESSION_KEY);
        if (rawVip && !cancelled) setVipSessionState(JSON.parse(rawVip) as VipSession);
      } catch {
        /* ignore */
      }
      try {
        const rawAdmin = window.sessionStorage.getItem(ADMIN_SESSION_KEY);
        if (rawAdmin && !cancelled) {
          const res = await fetch("/api/admin/session", { cache: "no-store" });
          const data = (await res.json()) as { ok: boolean; identity: AdminIdentity | null };
          if (!cancelled && data.ok && data.identity) {
            setIdentity(data.identity);
            setAdminOpen(true);
          } else if (!cancelled) {
            window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
          }
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (adminOpen && identity && !requestedDashboard.current) {
      requestedDashboard.current = true;
      void refreshDashboard();
    }
    if (!adminOpen) requestedDashboard.current = false;
  }, [adminOpen, identity, refreshDashboard]);

  const setVipSession = useCallback((session: VipSession | null) => {
    setVipSessionState(session);
    try {
      if (session) window.sessionStorage.setItem(VIP_SESSION_KEY, JSON.stringify(session));
      else window.sessionStorage.removeItem(VIP_SESSION_KEY);
    } catch {
      /* storage disabled */
    }
  }, []);

  const submitEntryCode = useCallback(
    async (code: string): Promise<EntryResult> => {
      const clean = code.trim();
      if (!clean) return { ok: false, error: "أدخل كود الدخول الخاص بك" };
      try {
        const res = await fetch("/api/admin/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: clean }),
        });
        const data = (await res.json()) as EntryResult & { token?: string };
        if (!res.ok || !data.ok) return { ok: false, error: data.error ?? "تعذّر التحقق من الكود" };
        if (data.kind === "admin" && data.identity) {
          setIdentity(data.identity);
          setAdminOpen(true);
          try {
            window.sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify({ at: Date.now() }));
          } catch {
            /* ignore */
          }
          requestedDashboard.current = false;
          return { ok: true, kind: "admin", identity: data.identity };
        }
        if (data.kind === "vip" && data.vip) {
          setVipSession({ vip: data.vip, activatedAt: Date.now() });
          return { ok: true, kind: "vip", vip: data.vip };
        }
        return { ok: false, error: "كود الدخول غير صحيح أو غير مفعّل" };
      } catch {
        return { ok: false, error: "تعذّر الاتصال بالمنصة، حاول مرة أخرى" };
      }
    },
    [setVipSession],
  );

  const logoutAdmin = useCallback(async () => {
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } catch {
      /* ignore */
    }
    setIdentity(null);
    setAdminOpen(false);
    setDashboard(null);
    requestedDashboard.current = false;
    try {
      window.sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const saveConfig = useCallback(
    async (patch: Partial<AppConfigData>) => {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as { ok: boolean; config?: AppConfigData };
      if (res.ok && data.ok && data.config) {
        setDashboard((prev) => (prev ? { ...prev, config: data.config as AppConfigData } : prev));
        setConfig(toPublicConfig(data.config));
      }
    },
    [],
  );

  const mutate = useCallback(async (path: string, method: "POST" | "PUT" | "DELETE", body?: unknown): Promise<MutationResult> => {
    try {
      const res = await fetch(path, {
        method,
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
      });
      const data = (await res.json()) as MutationResult & Record<string, unknown>;
      if (!res.ok || !data.ok) return { ok: false, error: data.error ?? "تعذّر تنفيذ العملية" };
      return { ok: true, data: data as Record<string, unknown> };
    } catch {
      return { ok: false, error: "تعذّر الاتصال بالمنصة" };
    }
  }, []);

  const value = useMemo<PlatformStoreValue>(
    () => ({
      ready,
      config,
      packages,
      refresh,
      identity,
      adminOpen,
      setAdminOpen,
      dashboard,
      dashboardLoading,
      refreshDashboard,
      submitEntryCode,
      logoutAdmin,
      saveConfig,
      mutate,
      vipSession,
      setVipSession,
    }),
    [
      ready,
      config,
      packages,
      refresh,
      identity,
      adminOpen,
      dashboard,
      dashboardLoading,
      refreshDashboard,
      submitEntryCode,
      logoutAdmin,
      saveConfig,
      mutate,
      vipSession,
      setVipSession,
    ],
  );

  return <PlatformStoreContext.Provider value={value}>{children}</PlatformStoreContext.Provider>;
}

export function usePlatformStore(): PlatformStoreValue {
  const ctx = useContext(PlatformStoreContext);
  if (!ctx) throw new Error("usePlatformStore must be used inside <PlatformProvider>");
  return ctx;
}
