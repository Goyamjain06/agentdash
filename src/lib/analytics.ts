import { cost } from "./format";
import { TYPE, TYPES } from "./meta";
import { COMPLETION_RATE, COST_HISTORY, PR_HISTORY } from "./seed";
import type { Agent } from "./types";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function days(count: number) {
  const fmt = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
  return Array.from({ length: count }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (count - 1 - i));
    return fmt.format(d);
  });
}

/** Everything the analytics page shows, computed from one snapshot of the team. */
export function report(agents: Agent[], prsToday: number) {
  const labels = days(30);
  const prs = [...PR_HISTORY.slice(0, -1), prsToday];
  const spend = sum(agents.map(cost));
  const perPr = [...COST_HISTORY, prsToday ? spend / prsToday : 0];
  const lastWeek = sum(prs.slice(-14, -7));
  const best = agents
    .filter((a) => a.acceptance !== undefined)
    .sort((a, b) => b.acceptance! - a.acceptance!)[0] as Agent | undefined;
  const stuck = [...agents].sort((a, b) => b.blockedToday - a.blockedToday)[0] as Agent | undefined;
  return {
    prs: labels.map((day, i) => ({ day, value: prs[i] })),
    costPerPr: labels.map((day, i) => ({ day, value: Math.round(perPr[i] * 100) / 100 })),
    completion: TYPES.map((t) => ({ type: TYPE[t].plural, value: COMPLETION_RATE[t] })).sort((a, b) => b.value - a.value),
    totalPrs: sum(prs),
    spend,
    velocity: Math.round((sum(prs.slice(-7)) / lastWeek - 1) * 100),
    best,
    stuck: stuck?.blockedToday ? stuck : undefined,
  };
}
