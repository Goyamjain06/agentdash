import type { Agent } from "./types";

/** Blended example rates in USD per million tokens. Change them to match your model. */
export const PRICE_IN = 3;
export const PRICE_OUT = 15;

export const cost = (a: Pick<Agent, "tokensIn" | "tokensOut">) =>
  (a.tokensIn * PRICE_IN + a.tokensOut * PRICE_OUT) / 1e6;

export const usd = (n: number) => `$${n.toFixed(2)}`;

export const tokens = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : `${(n / 1e3).toFixed(1)}K`;

export function ago(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  if (s < 1) return "now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, "0")}m`;
  return `${m}:${String(r).padStart(2, "0")}`;
}

export const number = (n: number) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
