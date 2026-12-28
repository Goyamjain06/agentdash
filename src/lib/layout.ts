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

/** Node sizes. Phones get smaller nodes so that labels can stay at full size. */
export const SIZE = {
  wide: { human: 66, lead: 50, rest: 38 },
  narrow: { human: 44, lead: 38, rest: 32 },
};

const COLUMNS = 3;
const GAP = { x: 70, y: 55 };

/** One row per crew for phones: human, then lead, then specialists in a small grid. */
export function layoutRows(humans: Human[], agents: Agent[]): Record<string, Point> {
  const out: Record<string, Point> = {};
  let top = 0;
  for (const h of humans) {
    const crew = agents.filter((a) => a.humanId === h.id);
    const leads = crew.filter((a) => a.type === "lead");
    const rest = crew.filter((a) => a.type !== "lead");
    const rows = Math.max(2, leads.length, Math.ceil(rest.length / COLUMNS));
    const middle = top + ((rows - 1) * GAP.y) / 2;
    out[h.id] = { x: 0, y: middle };
    leads.forEach((a, i) => (out[a.id] = { x: 72, y: middle + (i - (leads.length - 1) / 2) * GAP.y }));
    rest.forEach((a, i) => (out[a.id] = { x: 146 + (i % COLUMNS) * GAP.x, y: top + Math.floor(i / COLUMNS) * GAP.y }));
    top += rows * GAP.y + 12;
  }
  return out;
}

/** Three rings: humans in the middle, their lead agents around them, specialists outside. */
export function layout(humans: Human[], agents: Agent[]): Record<string, Point> {
  const out: Record<string, Point> = {};
  const r = { human: [134, 96], lead: [290, 206], rest: [470, 330] };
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
