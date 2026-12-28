"use client";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { Check, HelpCircle, Timer, X } from "lucide-react";
import { useState } from "react";
import { ago, clock } from "@/lib/format";
import { CATEGORY, RISK } from "@/lib/meta";
import { answerApproval } from "@/lib/simulator";
import { LIVE, nameOf, useStore } from "@/lib/store";
import type { Approval, Category } from "@/lib/types";
import { Avatar } from "../ui/avatar";
import { Empty, PageHeader, RiskBadge, Tabs } from "../ui/bits";
import { DiffView } from "../ui/diff";

function Sla({ a }: { a: Approval }) {
  const now = useStore((s) => s.now);
  const limit = RISK[a.risk].slaSeconds;
  const waited = now - a.createdAt;
  const late = waited > limit;
  const close = !late && waited > limit * 0.7;
  return (
    <div className="text-right">
      <p className={clsx("inline-flex items-center gap-1.5 text-[13px] font-medium tabular-nums", late ? "text-red-400" : close ? "text-warn" : "text-ink")}>
        <Timer size={14} aria-hidden /> {clock(waited)}
      </p>
      <p className="text-xs tabular-nums text-faint">{late ? `${clock(waited - limit)} late` : `due in ${clock(limit - waited)}`}</p>
    </div>
  );
}

function Card({ a }: { a: Approval }) {
  const agents = useStore((s) => s.agents);
  const now = useStore((s) => s.now);
  const decide = useStore((s) => s.decide);
  const askInfo = useStore((s) => s.askInfo);
  const select = useStore((s) => s.select);
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState("");
  const pending = a.state === "pending";

  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2 }} className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <RiskBadge risk={a.risk} />
            <span className="text-xs text-faint">{CATEGORY[a.category].label}</span>
          </div>
          <h2 className="text-[15px] font-semibold">{a.title}</h2>
          <button type="button" onClick={() => select({ kind: "agent", id: a.agentId })} className="mt-1.5 inline-flex items-center gap-2 text-[13px] text-soft hover:text-ink">
            <Avatar id={a.agentId} size={20} /> Raised by {nameOf({ agents }, a.agentId)}
          </button>
        </div>
        {pending ? (
          <Sla a={a} />
        ) : (
          <p className="shrink-0 text-right text-[13px]">
            <span className={a.state === "approved" ? "text-green-400" : "text-red-400"}>{a.state === "approved" ? "Approved" : "Rejected"}</span>
            <span className="block text-xs text-faint">{ago(now - (a.resolvedAt ?? now))}</span>
          </p>
        )}
      </div>

      <p className="mt-3 max-w-[72ch] text-sm text-soft">{a.reason}</p>
      <DiffView file={a.file} diff={a.diff} className="mt-3" />

      {a.notes.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {a.notes.map((n, i) => (
            <li key={i} className="flex gap-2.5 text-[13px]">
              <Avatar id={n.authorId} size={22} />
              <p className="text-soft"><span className="font-medium text-ink">{nameOf({ agents }, n.authorId)}</span> {n.text}</p>
            </li>
          ))}
        </ul>
      )}
      {a.awaitingInfo && <p className="mt-2 text-xs text-faint">Waiting for {nameOf({ agents }, a.agentId)} to answer.</p>}

      {pending && !asking && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" onClick={() => decide(a.id, "approved")}><Check size={15} /> Approve</button>
          <button type="button" className="btn btn-danger" onClick={() => decide(a.id, "rejected")}><X size={15} /> Reject</button>
          <button type="button" className="btn" onClick={() => setAsking(true)}><HelpCircle size={15} /> Ask for more info</button>
        </div>
      )}
      {pending && asking && (
        <form
          className="mt-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!question.trim()) return;
            const threadId = askInfo(a.id, question.trim());
            if (!LIVE) answerApproval(a.id, threadId);
            setQuestion("");
            setAsking(false);
          }}
        >
          <label htmlFor={`q-${a.id}`} className="text-xs text-soft">What do you need to know?</label>
          <textarea id={`q-${a.id}`} autoFocus rows={2} className="field mt-1.5" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Can this be rolled back?" />
          <div className="mt-2 flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={!question.trim()}>Send question</button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </form>
      )}
    </motion.article>
  );
}

export function Approvals() {
  const approvals = useStore((s) => s.approvals);
  const [view, setView] = useState<"pending" | "done">("pending");
  const [category, setCategory] = useState<Category | "all">("all");
  const pending = approvals.filter((a) => a.state === "pending");
  const pool = view === "pending" ? pending : approvals.filter((a) => a.state !== "pending");
  // Least time left first, so the queue reads top to bottom.
  const due = (a: Approval) => a.createdAt + RISK[a.risk].slaSeconds;
  const items = pool
    .filter((a) => category === "all" || a.category === category)
    .sort((a, b) => (view === "pending" ? due(a) - due(b) : (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0)));

  return (
    <div className="mx-auto max-w-[860px]">
      <PageHeader title="Approvals" sub="Changes your agents won't make without a person.">
        <Tabs
          label="Status"
          value={view}
          onChange={setView}
          options={[{ value: "pending", label: "Waiting", count: pending.length }, { value: "done", label: "Decided", count: approvals.length - pending.length }]}
        />
      </PageHeader>
      <div className="mb-4">
        <Tabs
          label="Category"
          value={category}
          onChange={setCategory}
          options={[{ value: "all" as const, label: "All" }, ...(Object.keys(CATEGORY) as Category[]).map((c) => ({ value: c, label: CATEGORY[c].label, count: pool.filter((a) => a.category === c).length }))]}
        />
      </div>
      <div className="space-y-4">
        <AnimatePresence mode="popLayout" initial={false}>
          {items.map((a) => <Card key={a.id} a={a} />)}
        </AnimatePresence>
        {items.length === 0 && (
          <div className="card">
            {view === "pending"
              ? <Empty title="Nothing is waiting on you" body="Agents will ask here when a change needs a person." />
              : <Empty title="No decisions yet" body="Approved and rejected changes are kept here." />}
          </div>
        )}
      </div>
    </div>
  );
}
