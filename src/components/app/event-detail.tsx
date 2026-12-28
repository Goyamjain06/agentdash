"use client";
import Link from "next/link";
import { ago } from "@/lib/format";
import { CATEGORY } from "@/lib/meta";
import { fill, isHuman, nameOf, useStore } from "@/lib/store";
import { Avatar } from "../ui/avatar";
import { RiskBadge } from "../ui/bits";
import { DiffView } from "../ui/diff";
import { Section } from "./agent-detail";

export function EventDetail({ id }: { id: string }) {
  const s = useStore();
  const e = s.feed.find((f) => f.id === id);
  if (!e) return <p className="p-5 pr-14 text-sm text-soft">This event is no longer in the feed.</p>;

  const pr = e.pr ? s.prs.find((p) => p.num === e.pr) : undefined;
  const approval = s.approvals.find((a) => a.id === e.approvalId);
  const thread = e.threadId ? s.chat.filter((m) => m.id === e.threadId || m.threadId === e.threadId) : [];
  const related = s.feed.filter((f) => f.id !== id && e.pr && f.pr === e.pr);
  const people = [e.actorId, e.targetId].filter((x): x is string => !!x && (isHuman(x) || !!s.agents[x]));

  return (
    <div>
      <div className="p-5 pr-14">
        <p className="text-xs text-faint">{ago(s.now - e.t)}</p>
        <h2 className="mt-1 text-base font-semibold">
          {nameOf(s, e.actorId)} {fill(s, e.text)}
        </h2>
        {(pr?.title ?? e.prTitle) && <p className="mt-1.5 text-sm text-soft">{pr?.title ?? e.prTitle}</p>}
      </div>

      {approval && (
        <Section title="Why it needs a person">
          <div className="mb-2 flex items-center gap-2">
            <RiskBadge risk={approval.risk} />
            <span className="text-xs text-faint">{CATEGORY[approval.category].label}</span>
          </div>
          <p className="text-[13px] text-soft">{approval.reason}</p>
          <DiffView file={approval.file} diff={approval.diff} className="mt-3" />
          {approval.holding ? (
            <p className="mt-3 text-[13px] text-soft">This was just decided. You can undo it for a few seconds.</p>
          ) : approval.state === "pending" ? (
            <Link href="/approvals" className="btn btn-primary mt-3 w-full">Open in approvals</Link>
          ) : (
            <p className="mt-3 text-[13px]">This was {approval.state}.</p>
          )}
        </Section>
      )}

      {!approval && thread.length === 0 && e.detail && (
        <Section title="Details">
          <p className="text-sm text-soft">{e.detail}</p>
        </Section>
      )}

      {thread.length > 0 && (
        <Section title="Conversation">
          <ul className="space-y-4">
            {thread.map((m) => (
              <li key={m.id} className="flex gap-3">
                <Avatar id={m.authorId} />
                <div>
                  <p className="text-[13px] font-medium">{nameOf(s, m.authorId)}</p>
                  <p className="text-[13px] text-soft">{fill(s, m.text)}</p>
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {pr && (
        <Section title={`PR #${pr.num}`}>
          <p className="text-[13px] text-soft">
            {{ open: "Open, waiting for a review.", approved: "Approved, waiting to merge.", merged: "Merged." }[pr.state]}
          </p>
          {related.map((r) => (
            <p key={r.id} className="mt-2 flex justify-between text-[13px] text-soft">
              <span>{nameOf(s, r.actorId)} {fill(s, r.text)}</span>
              <span className="text-xs text-faint">{ago(s.now - r.t)}</span>
            </p>
          ))}
        </Section>
      )}

      <Section title="Involved">
        {people.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => s.select({ kind: isHuman(p) ? "human" : "agent", id: p })}
            className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left text-[13px] font-medium hover:bg-raised"
          >
            <Avatar id={p} /> {nameOf(s, p)}
          </button>
        ))}
      </Section>
    </div>
  );
}
