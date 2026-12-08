"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, FileJson, FileUp, HardDrive, RefreshCw, Trash2, XCircle } from "lucide-react";
import { AdminCard, DangerButton, Notice } from "@/components/admin/adminUi";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { CURRICULUM_SLOTS, TRACK_LABELS, type CurriculumSlotMeta, type TrackKey } from "@/types";

interface SlotState {
  busy: boolean;
  message: string | null;
  tone: "success" | "error" | "info";
}

function formatBytes(bytes: number) {
  if (!bytes) return "0 ك.ب";
  if (bytes < 1024) return `${bytes} بايت`;
  return `${(bytes / 1024).toFixed(1)} ك.ب`;
}

export default function TabJsonFiles() {
  const { dashboard, identity, mutate, refreshDashboard } = usePlatformStore();
  const [slots, setSlots] = useState<CurriculumSlotMeta[]>(dashboard?.curriculum ?? []);
  const [states, setStates] = useState<Record<string, SlotState>>({});
  const [globalBusy, setGlobalBusy] = useState(false);
  const fileInputs = useRef<Record<string, HTMLInputElement | null>>({});

  const loadStatus = useCallback(async () => {
    setGlobalBusy(true);
    try {
      const res = await fetch("/api/curriculum/status", { cache: "no-store" });
      const data = (await res.json()) as { ok: boolean; slots?: CurriculumSlotMeta[]; error?: string };
      if (res.ok && data.ok && data.slots) setSlots(data.slots);
    } catch {
      /* keep previous */
    } finally {
      setGlobalBusy(false);
    }
  }, []);

  useEffect(() => {
    if (dashboard?.curriculum) setSlots(dashboard.curriculum);
  }, [dashboard?.curriculum]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const setState = (slotKey: string, patch: Partial<SlotState>) =>
    setStates((prev) => {
      const base: SlotState = prev[slotKey] ?? { busy: false, message: null, tone: "info" };
      return { ...prev, [slotKey]: { ...base, ...patch } };
    });

  const upload = async (slotKey: string, file: File) => {
    setState(slotKey, { busy: true, message: "جارٍ رفع الملف إلى الباك إند...", tone: "info" });
    try {
      const text = await file.text();
      let content: unknown;
      try {
        content = JSON.parse(text);
      } catch {
        setState(slotKey, { busy: false, message: "الملف ليس بصيغة JSON صالحة ✕", tone: "error" });
        return;
      }
      const res = await fetch(`/api/curriculum/upload/${slotKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json()) as { ok: boolean; slot?: CurriculumSlotMeta; error?: string };
      if (!res.ok || !data.ok) {
        setState(slotKey, { busy: false, message: data.error ?? "تعذّر رفع الملف ✕", tone: "error" });
        return;
      }
      setSlots((prev) => prev.map((item) => (item.slotKey === slotKey && data.slot ? data.slot : item)));
      setState(slotKey, {
        busy: false,
        message: `تم رفع الملف بنجاح ✓ — ${data.slot?.itemCount ?? 0} عنصر · ${formatBytes(data.slot?.sizeBytes ?? 0)}`,
        tone: "success",
      });
      await refreshDashboard();
    } catch {
      setState(slotKey, { busy: false, message: "تعذّر الاتصال بالسيرفر ✕", tone: "error" });
    }
  };

  const removeSlot = async (slotKey: string) => {
    const result = await mutate(`/api/curriculum/upload/${slotKey}`, "DELETE");
    if (result.ok) {
      setSlots((prev) =>
        prev.map((item) =>
          item.slotKey === slotKey ? { ...item, exists: false, itemCount: 0, sizeBytes: 0, updatedAt: null } : item,
        ),
      );
      setState(slotKey, { message: "تم حذف الملف من الخانة ✓", tone: "success" });
      await refreshDashboard();
    } else {
      setState(slotKey, { message: result.error ?? "تعذّر الحذف ✕", tone: "error" });
    }
  };

  if (identity?.role !== "super") {
    return (
      <AdminCard title="ملفات الدروس والامتحانات">
        <Notice tone="warning">هذا القسم متاح للمدير العام فقط.</Notice>
      </AdminCard>
    );
  }

  const tracks = Object.keys(TRACK_LABELS) as TrackKey[];
  const filled = slots.filter((slot) => slot.exists).length;

  return (
    <div className="space-y-6">
      <AdminCard
        title="ملفات الدروس والامتحانات — 8 خانات مباشرة من الباك إند"
        description="كل خانة تقرأ مباشرة من مجلد curriculum_json في الباك إند. ارفع الملف وسيُفحص عدد العناصر والحجم فوراً."
        action={
          <button type="button" onClick={() => void loadStatus()} className="aura-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[11px]">
            <RefreshCw className={`h-3.5 w-3.5 ${globalBusy ? "animate-spin" : ""}`} />
            فحص الملفات الآن
          </button>
        }
      >
        <Notice tone="info">
          <span className="inline-flex items-center gap-2">
            <HardDrive className="h-3.5 w-3.5" />
            {filled} من {CURRICULUM_SLOTS.length} خانة مملوءة · إجمالي العناصر: {slots.reduce((sum, slot) => sum + slot.itemCount, 0)}
          </span>
        </Notice>

        {tracks.map((track) => (
          <div key={track} className="mt-6">
            <p className="mb-3 flex items-center gap-2 text-sm font-black text-white">
              <FileJson className="h-4 w-4 text-indigo-300" />
              {TRACK_LABELS[track]}
            </p>
            <div className="grid gap-4 md:grid-cols-2">
              {CURRICULUM_SLOTS.filter((slot) => slot.trackKey === track).map((definition) => {
                const meta =
                  slots.find((slot) => slot.slotKey === definition.slotKey) ??
                  ({ ...definition, exists: false, sizeBytes: 0, itemCount: 0, updatedAt: null } as CurriculumSlotMeta);
                const state = states[meta.slotKey];
                return (
                  <div key={meta.slotKey} className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-100">{meta.label}</p>
                        <p className="mt-1 font-mono text-[10px] text-slate-500" dir="ltr">
                          backend/curriculum_json/{meta.fileName}
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-black ${
                          meta.exists
                            ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                            : "border-white/10 bg-white/5 text-slate-500"
                        }`}
                      >
                        {meta.exists ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {meta.exists ? "موجود" : "فارغ"}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
                        <p className="text-[10px] text-slate-500">العناصر</p>
                        <p className="font-mono text-sm font-black text-white">{meta.itemCount}</p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
                        <p className="text-[10px] text-slate-500">الحجم</p>
                        <p className="font-mono text-sm font-black text-white">{formatBytes(meta.sizeBytes)}</p>
                      </div>
                      <div className="rounded-lg border border-white/8 bg-black/25 px-2 py-2">
                        <p className="text-[10px] text-slate-500">النوع</p>
                        <p className="text-sm font-black text-white">{meta.kind === "lessons" ? "دروس" : "امتحانات"}</p>
                      </div>
                    </div>

                    {meta.updatedAt ? (
                      <p className="mt-2 font-mono text-[10px] text-slate-600" dir="ltr">
                        آخر تحديث: {new Date(meta.updatedAt).toLocaleString("ar-EG")}
                      </p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        ref={(node) => {
                          fileInputs.current[meta.slotKey] = node;
                        }}
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void upload(meta.slotKey, file);
                          event.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        disabled={state?.busy}
                        onClick={() => fileInputs.current[meta.slotKey]?.click()}
                        className="aura-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[11px] disabled:opacity-50"
                      >
                        <FileUp className="h-3.5 w-3.5" />
                        {state?.busy ? "جارٍ الرفع..." : "رفع ملف JSON"}
                      </button>
                      <DangerButton label="حذف" onClick={() => void removeSlot(meta.slotKey)} disabled={!meta.exists} />
                    </div>

                    {state?.message ? (
                      <p
                        className={`mt-3 rounded-lg border px-3 py-2 text-[11px] font-bold ${
                          state.tone === "success"
                            ? "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
                            : state.tone === "error"
                              ? "border-rose-400/25 bg-rose-500/10 text-rose-200"
                              : "border-cyan-400/25 bg-cyan-500/10 text-cyan-200"
                        }`}
                      >
                        {state.message}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        <div className="mt-6 flex items-center gap-2 text-[11px] font-bold text-slate-500">
          <Trash2 className="h-3.5 w-3.5" />
          الحذف يفرّغ الخانة فقط ولا يؤثر على باقي المسارات.
        </div>
      </AdminCard>
    </div>
  );
}
