"use client";
import clsx from "clsx";
import { ArrowLeftRight, Gavel, Pause, Play } from "lucide-react";
import { useState } from "react";
import { ago, cost, tokens, usd } from "@/lib/format";
import { TYPE, isSerious } from "@/lib/meta";
import { fill, nameOf, useStore } from "@/lib/store";
import { Avatar } from "../ui/avatar";
import { EvidenceView } from "./evidence";
import { RiskBadge, StatusPill } from "../ui/bits";
import { DiffView } from "../ui/diff";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line px-5 py-4">
      <h3 className="mb-3 text-[13px] font-medium text-soft">{title}</h3>
      {children}
    </section>
  );
}

export function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-faint">{label}</p>
    </div>
  );
}

export function AgentDetail({ id }: { id: string }) {
  const s = useStore();
  const a = s.agents[id];
  const [mode, setMode] = useState<"reassign" | "override" | null>(null);
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");
  if (!a) return <p className="p-5 text-sm text-soft">This agent was removed from the team.</p>;

  const pending = s.approvals.find((p) => p.agentId === id && p.state === "pending");
  const peers = s.order.map((x) => s.agents[x]).filter((x) => x.type === a.type && x.id !== id && x.status !== "blocked");
  const actions = s.feed.filter((f) => f.actorId === id || f.targetId === id).slice(0, 8);
  const budget = s.settings.guardrails[a.type].dailyBudget;
  const spent = cost(a);
  const share = budget > 0 ? Math.min(100, (spent / budget) * 100) : 100;
  const holding = !!pending?.holding;
  const canMove = !pending && a.progress > 0 && peers.length > 0;

  return (
    <div>
      <div className="flex items-center gap-3 p-5 pr-14">
        <Avatar id={id} size={44} />
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold">{a.name}</h2>
          <p className="text-[13px] text-soft">
            {TYPE[a.type].label} agent, works with {nameOf(s, a.humanId)}
          </p>
        </div>
      </div>

      <Section title="Current task">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm">{a.task}</p>
          <StatusPill status={a.status} paused={a.paused} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div
            role="progressbar"
            aria-label="Task progress"
            aria-valuenow={Math.round(a.progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#27272B]"
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${a.progress}%` }} />
          </div>
          <span className="w-9 text-right text-xs tabular-nums text-soft">{Math.round(a.progress)}%</span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn"
            disabled={!canMove}
            title={pending ? "Decide the blocked change first" : canMove ? undefined : "There is no task to move"}
            onClick={() => setMode(mode === "reassign" ? null : "reassign")}
          >
            <ArrowLeftRight size={14} /> Reassign task
          </button>
          <button
            type="button"
            className="btn"
            disabled={a.status === "blocked"}
            title={a.status === "blocked" ? "Blocked agents are already stopped" : undefined}
            onClick={() => s.togglePause(id)}
          >
            {a.paused ? <Play size={14} /> : <Pause size={14} />} {a.paused ? "Resume agent" : "Pause agent"}
          </button>
          <button
            type="button"
            className="btn col-span-2"
            disabled={!pending || holding}
            title={holding ? "This decision is about to go through" : pending ? undefined : "This agent has no decision waiting"}
            onClick={() => setMode(mode === "override" ? null : "override")}
          >
            <Gavel size={14} /> Override decision
          </button>
        </div>

        {mode === "reassign" && canMove && (
          <div className="mt-3 rounded-lg border border-line bg-bg p-3">
            <label className="text-xs text-soft" htmlFor="target">Move this task to</label>
            <select id="target" className="field mt-1.5" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Choose an agent</option>
              {peers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.paused ? "paused" : p.status})
                </option>
              ))}
            </select>
            <p className="mt-2 text-xs text-faint">This replaces whatever that agent is doing now.</p>
            <button
              type="button"
              className="btn btn-primary mt-3 w-full"
              disabled={!target}
              onClick={() => {
                s.reassign(id, target);
                setMode(null);
                setTarget("");
              }}
            >
              Move task
            </button>
          </div>
        )}

        {mode === "override" && pending && !holding && (
          <div className="mt-3 rounded-lg border border-line bg-bg p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13px] font-medium">{pending.title}</p>
              <RiskBadge risk={pending.risk} />
            </div>
            <p className="mt-1.5 text-xs text-soft">{pending.reason}</p>
            <EvidenceView evidence={pending.evidence} className="mt-3" />
            <DiffView file={pending.file} diff={pending.diff} className="mt-3" />
            <label className="mt-3 block text-xs text-soft" htmlFor="reason">Reason, kept with the decision</label>
            <textarea id="reason" rows={2} className="field mt-1.5" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              {(["rejected", "approved"] as const).map((state) => (
                <button
                  key={state}
                  type="button"
                  className={clsx("btn", isSerious(pending.risk) ? (state === "approved" ? "" : "btn-reject") : state === "approved" ? "btn-primary" : "btn-danger")}
                  disabled={!reason.trim()}
                  onClick={() => {
                    s.hold([pending.id], state, reason.trim());
                    setMode(null);
                    setReason("");
                  }}
                >
                  {state === "approved" ? "Allow change" : "Drop change"}
                </button>
              ))}
            </div>
          </div>
        )}
      </Section>

      <Section title="Today">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="PRs raised" value={a.prs} />
          <Stat label="Reviews done" value={a.reviews} />
          <Stat label="Tasks completed" value={a.tasks} />
        </div>
      </Section>

      <Section title="Token usage">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Est. cost" value={usd(spent)} />
          <Stat label="Tokens in" value={tokens(a.tokensIn)} />
          <Stat label="Tokens out" value={tokens(a.tokensOut)} />
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#27272B]">
          <div className={share >= 90 ? "h-full bg-warn" : "h-full bg-primary"} style={{ width: `${share}%` }} />
        </div>
        <p className="mt-2 text-xs text-faint">
          {spent > budget ? `Over the ${usd(budget)} daily budget` : `${Math.round(share)}% of the ${usd(budget)} daily budget`}
        </p>
      </Section>

      <Section title="Recent actions">
        {actions.length === 0 && <p className="text-[13px] text-faint">Nothing in the last few minutes.</p>}
        <ul className="space-y-1">
          {actions.map((f) => (
            <li key={f.id}>
              <button
                type="button"
                onClick={() => s.select({ kind: "event", id: f.id })}
                className="flex w-full justify-between gap-3 rounded-md px-2 py-1.5 text-left text-[13px] text-soft hover:bg-raised hover:text-ink"
              >
                <span className="min-w-0">
                  {f.actorId !== id && <span className="text-ink">{nameOf(s, f.actorId)} </span>}
                  <span className={f.actorId === id ? "first-letter:uppercase inline-block" : undefined}>{fill(s, f.text)}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-faint">{ago(s.now - f.t)}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
