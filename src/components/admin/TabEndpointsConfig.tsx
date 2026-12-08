"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, Cable, Server, Timer, Zap } from "lucide-react";
import { AdminCard, LabeledInput, Notice, PrimaryButton, SaveBar } from "@/components/admin/adminUi";
import { usePlatformStore } from "@/hooks/usePlatformStore";
import { createDefaultConfig, TRACK_LABELS, type AppConfigData, type TrackKey } from "@/types";

const TRACK_KEYS: TrackKey[] = ["python_grade2", "javascript_grade2", "javascript_grade1", "finance_grade2"];
const DELAY_PRESETS = [0, 5, 10];

export default function TabEndpointsConfig() {
  const { dashboard, saveConfig, identity } = usePlatformStore();
  const [endpoints, setEndpoints] = useState<AppConfigData["endpoints"]>(
    dashboard?.config.endpoints ?? createDefaultConfig().endpoints,
  );
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [testUrl, setTestUrl] = useState("");
  const [testState, setTestState] = useState<{ busy: boolean; tone: "success" | "error" | "info"; text: string } | null>(null);
  const synced = useRef(false);

  useEffect(() => {
    if (dashboard?.config && !synced.current) {
      synced.current = true;
      setEndpoints(dashboard.config.endpoints);
    }
  }, [dashboard?.config]);

  const patchTrack = (track: TrackKey, key: "loginUrl" | "apiBase", value: string) => {
    setDirty(true);
    setEndpoints((prev) => ({ ...prev, tracks: { ...prev.tracks, [track]: { ...prev.tracks[track], [key]: value } } }));
  };

  const save = async () => {
    setBusy(true);
    await saveConfig({ endpoints });
    setBusy(false);
    setDirty(false);
  };

  const testConnection = async () => {
    setTestState({ busy: true, tone: "info", text: "جارٍ التحقق من الاتصال بالسيرفر..." });
    try {
      const res = await fetch("/api/admin/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: testUrl || endpoints.backendApiUrl }),
      });
      const data = (await res.json()) as { ok: boolean; connected: boolean; latency_ms: number; message: string };
      setTestState({
        busy: false,
        tone: data.connected ? "success" : "error",
        text: data.connected ? `${data.message} — زمن الاستجابة ${data.latency_ms} مللي ثانية` : data.message,
      });
    } catch {
      setTestState({ busy: false, tone: "error", text: "تعذّر تنفيذ اختبار الاتصال" });
    }
  };

  if (identity?.role !== "super") {
    return (
      <AdminCard title="إعدادات السيرفر">
        <Notice tone="warning">هذا القسم متاح للمدير العام فقط.</Notice>
      </AdminCard>
    );
  }

  return (
    <div className="space-y-6">
      <AdminCard
        title="رابط سيرفر التنفيذ"
        description="الرابط الأساسي لسيرفر الباك إند الذي ينفّذ عمليات الحل الفعلية."
        action={
          <span className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-400">
            <Server className="h-4 w-4 text-cyan-300" />
            Backend API
          </span>
        }
      >
        <LabeledInput
          label="Backend Server API URL"
          value={endpoints.backendApiUrl}
          onChange={(next) => {
            setDirty(true);
            setEndpoints((prev) => ({ ...prev, backendApiUrl: next }));
            setTestUrl(next);
          }}
          dir="ltr"
          placeholder="https://solver.example.com"
          hint="اتركه فارغاً لتشغيل محرك التنفيذ المدمج داخل المنصة مباشرة."
        />
        <div className="mt-4">
          <LabeledInput label="رابط مخصص للاختبار (اختياري)" value={testUrl} onChange={setTestUrl} dir="ltr" placeholder="https://solver.example.com" />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <PrimaryButton onClick={() => void testConnection()} disabled={testState?.busy}>
            <Activity className="h-3.5 w-3.5" />
            زر التحقق من الاتصال بالسيرفر
          </PrimaryButton>
          {testState ? (
            <span
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold ${
                testState.tone === "success"
                  ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                  : testState.tone === "error"
                    ? "border-rose-400/30 bg-rose-500/10 text-rose-200"
                    : "border-cyan-400/30 bg-cyan-500/10 text-cyan-200"
              }`}
            >
              {testState.busy ? <Zap className="h-3.5 w-3.5 animate-pulse" /> : <Cable className="h-3.5 w-3.5" />}
              {testState.text}
            </span>
          ) : null}
        </div>
      </AdminCard>

      <AdminCard title="روابط الدخول لكل مسار" description="رابط تسجيل الدخول ورابط قاعدة العمليات لكل مسار من المسارات الأربعة بشكل منفصل.">
        <div className="space-y-5">
          {TRACK_KEYS.map((track) => (
            <div key={track} className="rounded-2xl border border-white/8 bg-white/[0.02] p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-black text-white">
                <Cable className="h-4 w-4 text-indigo-300" />
                {TRACK_LABELS[track]}
              </p>
              <div className="grid gap-3 md:grid-cols-2">
                <LabeledInput
                  label="رابط تسجيل الدخول"
                  value={endpoints.tracks[track].loginUrl}
                  onChange={(next) => patchTrack(track, "loginUrl", next)}
                  dir="ltr"
                  placeholder="https://portal.example.com/login"
                />
                <LabeledInput
                  label="رابط قاعدة العمليات"
                  value={endpoints.tracks[track].apiBase}
                  onChange={(next) => patchTrack(track, "apiBase", next)}
                  dir="ltr"
                  placeholder="https://portal.example.com/api/v1"
                />
              </div>
            </div>
          ))}
        </div>
      </AdminCard>

      <AdminCard title="إعدادات التأخير" description="كل القيم بالثواني وتُحوَّل تلقائياً إلى مللي ثانية عند إرسالها لمحرّك التنفيذ.">
        <div>
          <p className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-300">
            <Timer className="h-4 w-4 text-amber-300" />
            التأخير قبل بدء تسجيل الدخول
          </p>
          <div className="flex flex-wrap items-center gap-3">
            {DELAY_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setDirty(true);
                  setEndpoints((prev) => ({ ...prev, loginStartDelaySeconds: preset }));
                }}
                className={`rounded-xl border px-5 py-2.5 text-sm font-black transition ${
                  endpoints.loginStartDelaySeconds === preset
                    ? "border-amber-400/50 bg-amber-500/15 text-amber-100"
                    : "border-white/10 bg-white/[0.02] text-slate-400 hover:border-white/20"
                }`}
              >
                {preset === 0 ? "بدون تأخير" : `${preset} ثوانٍ`}
              </button>
            ))}
            <div className="w-40">
              <LabeledInput
                label="قيمة مخصصة"
                type="number"
                dir="ltr"
                value={endpoints.loginStartDelaySeconds}
                onChange={(next) => {
                  setDirty(true);
                  setEndpoints((prev) => ({ ...prev, loginStartDelaySeconds: Math.max(0, Number(next) || 0) }));
                }}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <LabeledInput
            label="التأخير بين كل خطوة والأخرى (ثواني)"
            type="number"
            dir="ltr"
            value={endpoints.stepDelaySeconds}
            onChange={(next) => {
              setDirty(true);
              setEndpoints((prev) => ({ ...prev, stepDelaySeconds: Math.max(0.1, Number(next) || 0.5) }));
            }}
            hint={`سيُحوَّل تلقائياً إلى ${Math.round((Number(endpoints.stepDelaySeconds) || 0.5) * 1000)} مللي ثانية (step_delay_ms).`}
          />
        </div>

        <div className="mt-5">
          <Notice tone="info">
            عند تشغيل أي عملية حل، يظهر للطالب عدّاد تنازلي نظيف: «جاري تجهيز الجلسة... سيبدأ تسجيل الدخول خلال {endpoints.loginStartDelaySeconds} ثوانٍ».
          </Notice>
        </div>

        <SaveBar onSave={() => void save()} busy={busy} dirty={dirty} />
      </AdminCard>
    </div>
  );
}
