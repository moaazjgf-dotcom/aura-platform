"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SolverRequest, TerminalLine, Tone } from "@/types";

export type SolverPhase = "idle" | "connecting" | "queued" | "running" | "done" | "failed" | "halted";

export interface SolverSummary {
  lessons: number;
  exams: number;
  duration_seconds: number;
}

export interface SolverMeta {
  gradeLabel?: string;
  systemLabel?: string;
  subjectLabel?: string;
  isVip?: boolean;
  vipRemaining?: number;
  vipTotal?: number;
  clientLabel?: string;
}

let lineCounter = 0;

function makeLine(text: string, tone: Tone): TerminalLine {
  lineCounter += 1;
  return {
    id: `ln-${Date.now()}-${lineCounter}`,
    text,
    tone,
    time: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
  };
}

export function useSolverStream() {
  const [lines, setLines] = useState<TerminalLine[]>([]);
  const [phase, setPhase] = useState<SolverPhase>("idle");
  const [queueAhead, setQueueAhead] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [summary, setSummary] = useState<SolverSummary | null>(null);
  const [meta, setMeta] = useState<SolverMeta>({});
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedRef = useRef<number>(0);

  const stopTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const push = useCallback((text: string, tone: Tone = "info") => {
    setLines((prev) => [...prev.slice(-240), makeLine(text, tone)]);
  }, []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopTimer();
    setLines([]);
    setPhase("idle");
    setQueueAhead(null);
    setCountdown(null);
    setSummary(null);
    setMeta({});
    setElapsed(0);
  }, [stopTimer]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopTimer();
    setPhase((current) => (current === "done" || current === "failed" ? current : "halted"));
  }, [stopTimer]);

  useEffect(() => () => {
    abortRef.current?.abort();
    stopTimer();
  }, [stopTimer]);

  const start = useCallback(
    async (payload: SolverRequest) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLines([]);
      setSummary(null);
      setQueueAhead(null);
      setCountdown(null);
      setElapsed(0);
      setPhase("connecting");
      startedRef.current = Date.now();
      stopTimer();
      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startedRef.current) / 1000));
      }, 500);

      push("جاري الاتصال بالمنصة وتأمين الجلسة...", "info");

      try {
        const res = await fetch("/api/solver/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          setPhase("failed");
          push("تعذّر بدء عملية الحل، برجاء المحاولة مرة أخرى ✕", "error");
          stopTimer();
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        for (;;) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            const eventName = frame.split("\n").find((l) => l.startsWith("event:"))?.slice(6).trim() ?? "message";
            const dataLine = frame.split("\n").find((l) => l.startsWith("data:"));
            if (!dataLine) continue;
            let data: Record<string, unknown> = {};
            try {
              data = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventName === "line") {
              const tone = (data.tone as Tone) ?? "info";
              push(String(data.text ?? ""), tone);
              setPhase((current) => (current === "queued" ? current : "running"));
            } else if (eventName === "start") {
              setMeta((prev) => ({
                ...prev,
                gradeLabel: String(data.gradeLabel ?? ""),
                systemLabel: String(data.systemLabel ?? ""),
                subjectLabel: String(data.subjectLabel ?? ""),
                isVip: Boolean(data.isVip),
              }));
              setPhase("running");
            } else if (eventName === "vip") {
              setMeta((prev) => ({
                ...prev,
                clientLabel: String(data.clientLabel ?? ""),
                vipRemaining: Number(data.remaining ?? 0),
                vipTotal: Number(data.total ?? 0),
              }));
            } else if (eventName === "queue") {
              const state = String(data.state ?? "waiting");
              if (state === "active") {
                setQueueAhead(0);
                setPhase("running");
              } else {
                setQueueAhead(Number(data.ahead ?? 0));
                setPhase("queued");
              }
            } else if (eventName === "countdown") {
              setCountdown(Number(data.seconds ?? 0));
            } else if (eventName === "failed") {
              setPhase("failed");
            } else if (eventName === "halted") {
              setPhase("halted");
            } else if (eventName === "done") {
              setSummary({
                lessons: Number(data.lessons ?? 0),
                exams: Number(data.exams ?? 0),
                duration_seconds: Number(data.duration_seconds ?? 0),
              });
              setPhase("done");
            } else if (eventName === "end") {
              stopTimer();
              setPhase((current) => (current === "done" || current === "failed" ? current : current));
            }
          }
        }
        stopTimer();
      } catch (error) {
        stopTimer();
        if ((error as Error)?.name === "AbortError") {
          setPhase("halted");
          return;
        }
        setPhase("failed");
        push("انقطع الاتصال أثناء التنفيذ، برجاء إعادة المحاولة ✕", "error");
      }
    },
    [push, stopTimer],
  );

  return { lines, phase, queueAhead, countdown, summary, meta, elapsed, start, stop, reset };
}
