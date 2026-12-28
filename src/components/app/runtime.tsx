"use client";
import { useEffect } from "react";
import { DEFAULT_SETTINGS } from "@/lib/seed";
import { tick } from "@/lib/simulator";
import { LIVE, nameProblem, useStore } from "@/lib/store";
import { streamEvents } from "@/lib/supabase";
import type { Settings } from "@/lib/types";

const KEY = "agentdash.settings.v1";
const NAMES = "agentdash.names.v1";

function loadNames() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(NAMES) ?? "{}");
    for (const [id, name] of Object.entries(saved ?? {})) {
      const s = useStore.getState();
      if (typeof name === "string" && s.agents[id] && !nameProblem(s, name, id)) s.rename(id, name);
    }
  } catch {
    // A damaged save falls back to the default names.
  }
}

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

/** Runs the clock, the simulator or the live stream, and saves settings and agent names. */
export function Runtime() {
  useEffect(() => {
    const saved = loadSettings();
    if (saved) useStore.getState().setSettings(() => saved);
    loadNames();

    const timer = setInterval(() => tick(LIVE), 1000);
    const stop = LIVE ? streamEvents() : undefined;
    const unsub = useStore.subscribe((s, prev) => {
      if (s.settings === prev.settings && s.renamed === prev.renamed) return;
      try {
        localStorage.setItem(KEY, JSON.stringify(s.settings));
        localStorage.setItem(NAMES, JSON.stringify(s.renamed));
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
