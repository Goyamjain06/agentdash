import type { Agent, Human } from "./types";

export interface Point {
  x: number;
  y: number;
}

const at = (deg: number, rx: number, ry: number): Point => {
  const r = (deg * Math.PI) / 180;
  // Rounded so server and browser agree to the last digit.
  return { x: Math.round(Math.cos(r) * rx * 10) / 10, y: Math.round(Math.sin(r) * ry * 10) / 10 };
};

/** Three rings: humans in the middle, their lead agents around them, specialists outside. */
export function layout(humans: Human[], agents: Agent[], portrait = false): Record<string, Point> {
  const out: Record<string, Point> = {};
  const r = portrait
    ? { human: [92, 120], lead: [180, 255], rest: [292, 420] }
    : { human: [134, 96], lead: [290, 206], rest: [470, 330] };
  const sector = 360 / humans.length;
  humans.forEach((h, i) => {
    const mid = -90 + sector * i;
    out[h.id] = at(mid, r.human[0], r.human[1]);
    const crew = agents.filter((a) => a.humanId === h.id);
    const leads = crew.filter((a) => a.type === "lead");
    leads.forEach((a, j) => (out[a.id] = at(mid + (j - (leads.length - 1) / 2) * 22, r.lead[0], r.lead[1])));
    const rest = crew.filter((a) => a.type !== "lead");
    const step = Math.min(13.4, (sector - 14) / Math.max(1, rest.length - 1));
    rest.forEach((a, j) => (out[a.id] = at(mid + (j - (rest.length - 1) / 2) * step, r.rest[0], r.rest[1])));
  });
  return out;
}
