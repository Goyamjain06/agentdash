"use client";
import clsx from "clsx";
import { CircleCheck, CircleX, Scale } from "lucide-react";
import { disagree } from "@/lib/evidence";
import { LIVE, nameOf, useStore } from "@/lib/store";
import type { Evidence, Opinion } from "@/lib/types";
import { Avatar } from "../ui/avatar";

function Mark({ ok }: { ok: boolean }) {
  const Icon = ok ? CircleCheck : CircleX;
  return <Icon size={15} aria-hidden className={clsx("mt-0.5 shrink-0", ok ? "text-green-400" : "text-red-400")} />;
}

function View({ role, opinion, yes, no }: { role: string; opinion: Opinion; yes: string; no: string }) {
  const agents = useStore((s) => s.agents);
  return (
    <div className="min-w-0 bg-bg p-3">
      <p className="flex items-center gap-2 text-[13px]">
        <Avatar id={opinion.agentId ?? ""} size={20} />
        <span className="min-w-0 truncate font-medium">{nameOf({ agents }, opinion.agentId ?? "")}</span>
        <span className="shrink-0 text-xs text-faint">{role}</span>
      </p>
      <p className={clsx("mt-2 flex gap-1.5 text-[13px] font-medium", opinion.approve ? "text-green-400" : "text-red-400")}>
        <Mark ok={opinion.approve} /> {opinion.approve ? yes : no}
      </p>
      <p className="mt-1 text-[13px] text-soft">{opinion.text}</p>
    </div>
  );
}

/** What the agents found before asking: test results, the review, and the lead's advice. */
export function EvidenceView({ evidence, className }: { evidence?: Evidence; className?: string }) {
  if (!evidence) return null;
  const { checks, review, lead } = evidence;
  return (
    <section aria-label="Evidence" className={className}>
      <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h3 className="text-[13px] font-medium">Evidence</h3>
        {!LIVE && <span className="rounded border border-line px-1.5 text-[11px] leading-[18px] text-faint">Simulated</span>}
        {disagree(evidence) && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warn"><Scale size={13} aria-hidden /> Reviewer and lead disagree</span>
        )}
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        <ul aria-label="Test results" className="space-y-2 bg-bg p-3">
          {checks.map((c) => (
            <li key={c.name} className="flex gap-2 text-[13px]">
              <Mark ok={!c.failed} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap justify-between gap-x-3">
                  <span>{c.name}</span>
                  <span className={clsx("tabular-nums", c.failed ? "text-red-400" : "text-soft")}>
                    {c.failed ? `${c.failed} of ${c.passed + c.failed} failed` : `${c.passed} passed`}
                  </span>
                </p>
                {c.note && <p className="mt-0.5 text-xs text-soft">{c.note}</p>}
              </div>
            </li>
          ))}
        </ul>
        {(review || lead) && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] gap-px border-t border-line bg-line">
            {review && <View role="Reviewer" opinion={review} yes="Approved" no="Changes requested" />}
            {lead && <View role="Lead" opinion={lead} yes="Recommends approving" no="Recommends rejecting" />}
          </div>
        )}
      </div>
    </section>
  );
}
