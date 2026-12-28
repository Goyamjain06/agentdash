"use client";
import { useEffect } from "react";
import { DEFAULT_SETTINGS } from "@/lib/seed";
import { tick } from "@/lib/simulator";
import { LIVE, useStore } from "@/lib/store";
import { streamEvents } from "@/lib/supabase";
import type { Settings } from "@/lib/types";

const KEY = "agentdash.settings.v1";

function loadSettings(): Settings | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!saved) return null;
    return {
      guardrails: { ...DEFAULT_SETTINGS.guardrails, ...saved.guardrails },
      triggers: { ...DEFAULT_SETTINGS.triggers, ...saved.triggers },
      notify: { ...DEFAULT_SETTINGS.notify, ...saved.notify },
    };
  } catch {
    return null;
  }
}

/** Runs the clock, the simulator or the live stream, and saves settings. */
export function Runtime() {
  useEffect(() => {
    const saved = loadSettings();
    if (saved) useStore.getState().setSettings(() => saved);

    const timer = setInterval(() => tick(LIVE), 1000);
    const stop = LIVE ? streamEvents() : undefined;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.settings === prev.settings) return;
      try {
        localStorage.setItem(KEY, JSON.stringify(s.settings));
      } catch {
        // Private browsing can refuse storage. Settings then last for the session.
      }
    });
    return () => {
      clearInterval(timer);
      stop?.();
      unsub();
    };
  }, []);
  return null;
}
