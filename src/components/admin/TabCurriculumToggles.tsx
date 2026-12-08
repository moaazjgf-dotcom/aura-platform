"use client";

import { useEffect, useRef, useState } from "react";
import { Blocks, Eye, EyeOff, Lock, Power } from "lucide-react";
import { AdminCard, Notice, PrimaryButton, SaveBar } from "@/components/admin/adminUi";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { createDefaultConfig, type AppConfigData, type ToggleEntry, type ToggleState } from "@/types";

type ToggleKey = keyof AppConfigData["toggles"];

const ROWS: { key: ToggleKey; label: string; hint: string }[] = [
  { key: "grade1", label: "الصف الأول الثانوي", hint: "بطاقة المرحلة الأولى في الخطوة الأولى من المعالج" },
  { key: "grade2", label: "الثاني البكالوريا", hint: "بطاقة المرحلة الثانية في الخطوة الأولى من المعالج" },
  { key: "systemAr", label: "عربي", hint: "نظام الدراسة العربي في الخطوة الثانية" },
  { key: "systemLang", label: "لغات", hint: "نظام الدراسة باللغات في الخطوة الثانية" },
  { key: "subjectPython", label: "حل البايثون", hint: "مادة البايثون — الثاني البكالوريا" },
  { key: "subjectJavascript", label: "حل الجافا سكريبت", hint: "مادة الجافا سكريبت — الأول الثانوي والثاني البكالوريا" },
  { key: "subjectFinance", label: "حل الثقافة المالية", hint: "مادة الثقافة المالية — الثاني البكالوريا" },
];

const STATES: { value: ToggleState; label: string; icon: React.ReactNode; active: string }[] = [
  { value: "on", label: "مفعل", icon: <Power className="h-3.5 w-3.5" />, active: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
  { value: "locked", label: "مقفول", icon: <Lock className="h-3.5 w-3.5" />, active: "border-amber-400/50 bg-amber-500/15 text-amber-200" },
  { value: "hidden", label: "مخفي", icon: <EyeOff className="h-3.5 w-3.5" />, active: "border-rose-400/50 bg-rose-500/15 text-rose-200" },
];

export default function TabCurriculumToggles() {
  const { dashboard, saveConfig } = usePlatformStore();
  const [toggles, setToggles] = useState<AppConfigData["toggles"]>(dashboard?.config.toggles ?? createDefaultConfig().toggles);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const synced = useRef(false);

  useEffect(() => {
    if (dashboard?.config && !synced.current) {
      synced.current = true;
      setToggles(dashboard.config.toggles);
    }
  }, [dashboard?.config]);

  const update = (key: ToggleKey, patch: Partial<ToggleEntry>) => {
    setDirty(true);
    setToggles((prev) => ({ ...prev, [key]: { ...prev[key], ...patch } }));
  };

  const save = async () => {
    setBusy(true);
    await saveConfig({ toggles });
    setBusy(false);
    setDirty(false);
  };

  const lockedCount = Object.values(toggles).filter((entry) => entry.state === "locked").length;
  const hiddenCount = Object.values(toggles).filter((entry) => entry.state === "hidden").length;

  return (
    <div className="space-y-6">
      <AdminCard
        title="التحكم في المراحل والمواد"
        description="تحكم فردي كامل في كل بطاقة يراها الطالب: تفعيل، قفل مع رسالة مخصصة، أو إخفاء تام."
        action={
          <span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
            <Blocks className="h-4 w-4 text-indigo-300" />
            {ROWS.length} عنصر · {lockedCount} مقفول · {hiddenCount} مخفي
          </span>
        }
      >
        <Notice tone="info">
          القفل يعرض البطاقة للطالب مع رسالتك المخصصة ويمنع الاختيار، أما الإخفاء فيزيل البطاقة نهائياً من الواجهة.
        </Notice>

        <div className="mt-5 space-y-3">
          {ROWS.map((row) => {
            const entry = toggles[row.key];
            return (
              <div key={row.key} className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-black text-white">
                      {entry.state === "on" ? (
                        <Eye className="h-4 w-4 text-emerald-300" />
                      ) : entry.state === "locked" ? (
                        <Lock className="h-4 w-4 text-amber-300" />
                      ) : (
                        <EyeOff className="h-4 w-4 text-rose-300" />
                      )}
                      {row.label}
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-slate-500">{row.hint}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    {STATES.map((state) => (
                      <button
                        key={state.value}
                        type="button"
                        onClick={() => update(row.key, { state: state.value })}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-black transition ${
                          entry.state === state.value
                            ? state.active
                            : "border-white/10 bg-white/[0.02] text-slate-500 hover:border-white/20 hover:text-slate-300"
                        }`}
                      >
                        {state.icon}
                        {state.label}
                      </button>
                    ))}
                  </div>
                </div>

                {entry.state === "locked" ? (
                  <label className="mt-4 block">
                    <span className="mb-2 block text-[11px] font-bold text-amber-200">رسالة القفل المخصصة التي يراها الطالب</span>
                    <input
                      value={entry.lockNotice}
                      onChange={(event) => update(row.key, { lockNotice: event.target.value })}
                      placeholder="مثال: هذا المسار متاح بدءاً من الأسبوع القادم"
                      className="aura-input text-sm"
                    />
                  </label>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <PrimaryButton
            onClick={() => {
              setDirty(true);
              setToggles(
                Object.fromEntries(ROWS.map((row) => [row.key, { state: "on", lockNotice: "" }])) as AppConfigData["toggles"],
              );
            }}
          >
            <Power className="h-3.5 w-3.5" />
            تفعيل الكل
          </PrimaryButton>
          <PrimaryButton
            onClick={() => {
              setDirty(true);
              setToggles(
                Object.fromEntries(
                  ROWS.map((row) => [row.key, { state: "locked", lockNotice: "هذا القسم مقفل مؤقتاً من إدارة المنصة" }]),
                ) as AppConfigData["toggles"],
              );
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            قفل الكل
          </PrimaryButton>
        </div>

        <SaveBar onSave={() => void save()} busy={busy} dirty={dirty} />
      </AdminCard>
    </div>
  );
}
