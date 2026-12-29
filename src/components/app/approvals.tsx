"use client";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, CheckCheck, HelpCircle, Timer, X } from "lucide-react";
import { useState } from "react";
import { ago, clock } from "@/lib/format";
import { CATEGORY, RISK, isSerious } from "@/lib/meta";
import { answerApproval } from "@/lib/simulator";
import { YOU } from "@/lib/seed";
import { LIVE, isWaiting, nameOf, useStore } from "@/lib/store";
import type { Approval, Category } from "@/lib/types";
import { Avatar } from "../ui/avatar";
import { Empty, PageHeader, RiskBadge, Tabs } from "../ui/bits";
import { DiffView } from "../ui/diff";
import { Modal } from "../ui/modal";
import { EvidenceView } from "./evidence";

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

function Decision({ a }: { a: Approval }) {
  const agents = useStore((s) => s.agents);
  const by = a.resolvedBy;
  const waited = (a.resolvedAt ?? a.createdAt) - a.createdAt;
  const late = waited - RISK[a.risk].slaSeconds;
  return (
    <dl className="mt-4 grid gap-x-8 gap-y-3 rounded-lg border border-line bg-raised p-3 text-[13px] sm:grid-cols-[auto_auto_minmax(0,1fr)]">
      <div>
        <dt className="text-xs text-faint">Decided by</dt>
        <dd className="mt-1 flex items-center gap-2 font-medium">
          {by ? <><Avatar id={by} size={20} /> {nameOf({ agents }, by)}{by === YOU && " (you)"}</> : "Not recorded"}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-faint">Waited</dt>
        <dd className="mt-1 font-medium tabular-nums">{clock(waited)}{late > 0 && <span className="font-normal text-red-400"> ({clock(late)} late)</span>}</dd>
      </div>
      <div className="min-w-0">
        <dt className="text-xs text-faint">Note</dt>
        <dd className={clsx("mt-1 break-words", a.decisionNote ? "text-ink" : "text-faint")}>{a.decisionNote ?? "No note"}</dd>
      </div>
    </dl>
  );
}

function Card({ a, picked, onPick }: { a: Approval; picked: boolean; onPick: (on: boolean) => void }) {
  const agents = useStore((s) => s.agents);
  const now = useStore((s) => s.now);
  const hold = useStore((s) => s.hold);
  const askInfo = useStore((s) => s.askInfo);
  const select = useStore((s) => s.select);
  const [asking, setAsking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const serious = isSerious(a.risk);
  const [question, setQuestion] = useState("");
  const pending = a.state === "pending";

  return (
    <motion.article layout="position" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2 }} className={clsx("card p-4 sm:p-5", pending && picked && "border-primary/60")}>
      <div className="flex items-start gap-3">
        {pending && (
          <label className="-m-2 cursor-pointer p-2">
            <input type="checkbox" checked={picked} onChange={(e) => onPick(e.target.checked)} aria-label={`Select ${a.title}`} className="mt-0.5 block h-4 w-4 cursor-pointer accent-primary" />
          </label>
        )}
        <div className="min-w-0 flex-1">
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

      {!pending && <Decision a={a} />}
      <p className="mt-3 max-w-[72ch] text-sm text-soft">{a.reason}</p>
      <EvidenceView evidence={a.evidence} className="mt-4" />
      <DiffView file={a.file} diff={a.diff} className="mt-3" />

      {a.notes.length > 0 && (
        <ul className="mt-3 space-y-2.5">
          {a.notes.map((n) => (
            <li key={`${n.authorId}-${n.t}`} className="flex gap-2.5 text-[13px]">
              <Avatar id={n.authorId} size={22} />
              <p className="text-soft"><span className="font-medium text-ink">{nameOf({ agents }, n.authorId)}</span> {n.text}</p>
            </li>
          ))}
        </ul>
      )}
      {a.awaitingInfo && <p className="mt-2 text-xs text-faint">Waiting for {nameOf({ agents }, a.agentId)} to answer.</p>}

      {pending && !asking && !confirming && (
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={serious ? "btn" : "btn btn-primary"} onClick={() => (serious ? setConfirming(true) : hold([a.id], "approved"))}>{serious ? <AlertTriangle size={15} className="text-warn" aria-hidden /> : <Check size={15} />} Approve</button>
          <button type="button" className={serious ? "btn btn-reject" : "btn btn-danger"} onClick={() => hold([a.id], "rejected")}><X size={15} /> Reject</button>
          <button type="button" className="btn" onClick={() => setAsking(true)}><HelpCircle size={15} /> Ask for more info</button>
        </div>
      )}
      {pending && confirming && (
        <div role="group" aria-labelledby={`c-${a.id}`} onKeyDown={(e) => e.key === "Escape" && setConfirming(false)} className="mt-4 rounded-lg border border-bad/40 bg-bad/[0.07] p-3.5">
          <p id={`c-${a.id}`} className="text-[13px] font-medium">
            Approve this {RISK[a.risk].label} risk change? This cannot be undone after 5 seconds.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setConfirming(false);
                hold([a.id], "approved");
              }}
            >
              Confirm approve
            </button>
            <button type="button" autoFocus className="btn" onClick={() => setConfirming(false)}>Cancel</button>
          </div>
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

function BulkBar({ items, picked, setPicked }: { items: Approval[]; picked: Set<string>; setPicked: (ids: Set<string>) => void }) {
  const agents = useStore((s) => s.agents);
  const hold = useStore((s) => s.hold);
  const [confirming, setConfirming] = useState(false);
  const low = items.filter((a) => a.risk === "low");
  const chosen = items.filter((a) => picked.has(a.id));
  const ready = chosen.filter((a) => a.risk === "low");
  const others = chosen.length - ready.length;

  return (
    <div className="mb-4 flex min-h-[52px] flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface px-4 py-2 sm:px-5">
      <label className="inline-flex cursor-pointer items-center gap-3 text-[13px]">
        <input
          type="checkbox"
          className="h-4 w-4 accent-primary"
          disabled={!low.length}
          checked={low.length > 0 && low.every((a) => picked.has(a.id))}
          onChange={(e) => setPicked(new Set(e.target.checked ? [...picked, ...low.map((a) => a.id)] : [...picked].filter((id) => !low.some((a) => a.id === id))))}
        />
        <span className={low.length ? "" : "text-faint"}>Select all low risk <span className="tabular-nums text-faint">{low.length}</span></span>
      </label>
      <p role="status" className="text-xs text-soft">
        {chosen.length > 0 && `${chosen.length} selected`}
        {others > 0 && `, ${others} above low risk. Decide ${others === 1 ? "that one" : "those"} separately.`}
      </p>
      <button type="button" className="btn btn-primary sm:ml-auto" disabled={!ready.length} onClick={() => setConfirming(true)}>
        <CheckCheck size={15} /> Approve all selected (Low risk)
      </button>
      {confirming && (
        <Modal title={`Approve ${ready.length} low-risk ${ready.length === 1 ? "change" : "changes"}?`} onClose={() => setConfirming(false)}>
          <ul className="divide-y divide-line rounded-xl border border-line bg-bg">
            {ready.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <p className="text-[13px] font-medium">{a.title}</p>
                <p className="mt-0.5 text-xs text-faint">{nameOf({ agents }, a.agentId)}, {a.file}</p>
              </li>
            ))}
          </ul>
          {others > 0 && <p className="mt-3 text-xs text-warn">{others} selected above low risk {others === 1 ? "is" : "are"} not included.</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button type="button" className="btn" onClick={() => setConfirming(false)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!ready.length}
              onClick={() => {
                hold(ready.map((a) => a.id), "approved");
                setPicked(new Set([...picked].filter((id) => !ready.some((a) => a.id === id))));
                setConfirming(false);
              }}
            >
              Approve {ready.length}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Approvals() {
  const approvals = useStore((s) => s.approvals);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<"pending" | "done">("pending");
  const [category, setCategory] = useState<Category | "all">("all");
  const pending = approvals.filter(isWaiting);
  const decided = approvals.filter((a) => a.state !== "pending");
  const pool = view === "pending" ? pending : decided;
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
          options={[{ value: "pending", label: "Waiting", count: pending.length }, { value: "done", label: "Decided", count: decided.length }]}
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
      {view === "pending" && items.length > 0 && <BulkBar items={items} picked={picked} setPicked={setPicked} />}
      <div className="space-y-4">
        <AnimatePresence mode="popLayout" initial={false}>
          {items.map((a) => (
            <Card
              key={a.id}
              a={a}
              picked={picked.has(a.id)}
              onPick={(on) => {
                const next = new Set(picked);
                if (on) next.add(a.id);
                else next.delete(a.id);
                setPicked(next);
              }}
            />
          ))}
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
