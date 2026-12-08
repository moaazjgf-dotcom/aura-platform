"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PublicConfig } from "@/types";

export interface StealthTriggerOptions {
  config: PublicConfig | null;
  enabled: boolean;
  onUnlockRequest: () => void;
}

/**
 * Three invisible stealth triggers — zero public hints, zero admin routes:
 *  1. Dual-purpose VIP code box (handled by the store's submitEntryCode)
 *  2. 15 consecutive taps on any [data-aura-stealth] emblem within the time window
 *  3. Ctrl+Alt+Shift+K  OR  typing the secret sequence outside text inputs
 */
export function useStealthAdminTriggers({ config, enabled, onUnlockRequest }: StealthTriggerOptions) {
  const [gateOpen, setGateOpen] = useState(false);
  const taps = useRef<number[]>([]);
  const typed = useRef<string>("");
  const typedAt = useRef(0);

  const openGate = useCallback(() => {
    if (!enabled) return;
    setGateOpen(true);
    onUnlockRequest();
  }, [enabled, onUnlockRequest]);

  const closeGate = useCallback(() => setGateOpen(false), []);

  // Trigger #2 — silent tap/click gesture.
  const registerTap = useCallback(() => {
    if (!enabled) return;
    const required = Math.max(3, config?.secret.tapCount ?? 15);
    const windowMs = Math.max(1000, config?.secret.tapWindowMs ?? 5000);
    const tapEnabled = config?.secret.tapTriggerEnabled ?? true;
    if (!tapEnabled) return;
    const now = Date.now();
    taps.current = [...taps.current.filter((at) => now - at <= windowMs), now];
    if (taps.current.length >= required) {
      taps.current = [];
      openGate();
    }
  }, [config, enabled, openGate]);

  useEffect(() => {
    if (!enabled) return;
    const handler = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest("[data-aura-stealth]")) registerTap();
    };
    document.addEventListener("click", handler, true);
    return () => document.removeEventListener("click", handler, true);
  }, [enabled, registerTap]);

  // Trigger #3 — hardcore keyboard shortcut / rapid sequence.
  useEffect(() => {
    if (!enabled) return;
    const sequence = (config?.secret.keyboardSequence ?? "AURA99").toUpperCase();

    const isTypingTarget = (el: EventTarget | null) => {
      const node = el as HTMLElement | null;
      if (!node) return false;
      const tag = node.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || node.isContentEditable;
    };

    const handler = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.altKey && event.shiftKey && event.key.toUpperCase() === "K") {
        event.preventDefault();
        typed.current = "";
        openGate();
        return;
      }
      if (isTypingTarget(event.target)) {
        typed.current = "";
        return;
      }
      if (event.key.length !== 1) return;
      const now = Date.now();
      if (now - typedAt.current > 2200) typed.current = "";
      typedAt.current = now;
      typed.current = (typed.current + event.key.toUpperCase()).slice(-Math.max(4, sequence.length));
      if (typed.current.endsWith(sequence)) {
        typed.current = "";
        openGate();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [config, enabled, openGate]);

  return { gateOpen, openGate, closeGate, registerTap };
}
