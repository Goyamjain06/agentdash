"use client";
import { cost, usd } from "@/lib/format";
import { HUMANS } from "@/lib/seed";
import { isWaiting, useStore } from "@/lib/store";
import { Avatar } from "../ui/avatar";
import { StatusPill } from "../ui/bits";
import { Section, Stat } from "./agent-detail";

export function HumanDetail({ id }: { id: string }) {
  const s = useStore();
  const h = HUMANS.find((x) => x.id === id)!;
  const crew = s.order.map((x) => s.agents[x]).filter((a) => a.humanId === id);
  const waiting = s.approvals.filter((a) => isWaiting(a) && s.agents[a.agentId]?.humanId === id).length;
  return (
    <div>
      <div className="flex items-center gap-3 p-5 pr-14">
        <Avatar id={id} size={44} />
        <div>
          <h2 className="text-base font-semibold">{h.name}</h2>
          <p className="text-[13px] text-soft">{h.role}</p>
        </div>
      </div>
      <Section title="Crew today">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="PRs raised" value={crew.reduce((n, a) => n + a.prs, 0)} />
          <Stat label="Decisions waiting" value={waiting} />
          <Stat label="Est. cost" value={usd(crew.reduce((n, a) => n + cost(a), 0))} />
        </div>
      </Section>
      <Section title={`Agents (${crew.length})`}>
        <ul className="-mx-2 space-y-0.5">
          {crew.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => s.select({ kind: "agent", id: a.id })}
                className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-raised"
              >
                <Avatar id={a.id} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">{a.name}</span>
                  <span className="block truncate text-xs text-faint">{a.task}</span>
                </span>
                <StatusPill status={a.status} paused={a.paused} />
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
