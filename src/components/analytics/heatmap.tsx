"use client";
import { Fragment, memo, useState } from "react";
import { averageUtilization } from "@/lib/seed";
import { useStore } from "@/lib/store";
import type { Agent } from "@/lib/types";
import { ChartCard } from "./card";

const HOURS = Array.from({ length: 24 }, (_, i) => 23 - i);
// One hue, dark to light, so brighter always means busier.
const STEPS = ["#1B1B22", "#2A2B52", "#3B3D85", "#5053BE", "#6F73F0", "#A5B0FC"];
const shade = (v: number) => STEPS[Math.min(STEPS.length - 1, Math.floor(v * STEPS.length))];

const hourLabel = (hoursAgo: number) => {
  const d = new Date();
  d.setHours(d.getHours() - hoursAgo, 0, 0, 0);
  return `${String(d.getHours()).padStart(2, "0")}:00`;
};

const Grid = memo(function Grid({ agents, days, onHover }: { agents: Agent[]; days: number; onHover: (s: string | null) => void }) {
  const select = useStore((s) => s.select);
  return (
    <div className="scroll overflow-x-auto">
      <div
        className="grid min-w-[680px] gap-[2px]"
        style={{ gridTemplateColumns: "118px repeat(24, minmax(0, 1fr))" }}
        onMouseLeave={() => onHover(null)}
      >
        {agents.map((a) => (
          <Fragment key={a.id}>
            <button type="button" onClick={() => select({ kind: "agent", id: a.id })} className="truncate pr-2 text-left text-[11px] leading-[15px] text-soft hover:text-ink">
              {a.name}
            </button>
            {HOURS.map((h) => {
              const v = averageUtilization(a, h, days);
              return (
                <span
                  key={h}
                  className="h-[15px] rounded-[2px] hover:ring-1 hover:ring-white"
                  style={{ background: shade(v) }}
                  onMouseEnter={() => onHover(`${a.name} at ${hourLabel(h)}: ${Math.round(v * 100)}% busy`)}
                />
              );
            })}
          </Fragment>
        ))}
        <span />
        {HOURS.map((h) => (
          <span key={h} className="whitespace-nowrap pt-1 text-[10px] tabular-nums text-faint">{h % 4 === 3 ? hourLabel(h) : ""}</span>
        ))}
      </div>
    </div>
  );
}, (a, b) => a.days === b.days && a.agents.length === b.agents.length && a.agents.every((x, i) => x.id === b.agents[i].id && x.name === b.agents[i].name && x.tasks === b.agents[i].tasks));

export function Heatmap({ agents, days }: { agents: Agent[]; days: number }) {
  const [hover, setHover] = useState<string | null>(null);
  const average = (a: Agent) => Math.round((HOURS.reduce((n, h) => n + averageUtilization(a, h, days), 0) / 24) * 100);
  return (
    <ChartCard
      className="lg:col-span-3"
      title="Agent utilization"
      note={`Average share of each hour of the day spent working, last ${days} days`}
      head={["Agent", "Average"]}
      rows={agents.map((a) => [a.name, `${average(a)}%`])}
    >
      <Grid agents={agents} days={days} onHover={setHover} />
      <div className="mt-3 flex min-h-5 flex-wrap items-center justify-between gap-3 text-xs text-soft">
        <span className="tabular-nums">{hover ?? "Point at a cell to read it."}</span>
        <span className="flex items-center gap-1.5 text-faint">
          0%
          {STEPS.map((c) => <span key={c} className="h-3 w-4 rounded-[2px]" style={{ background: c }} />)}
          100%
        </span>
      </div>
    </ChartCard>
  );
}
