"use client";
import clsx from "clsx";
import { AlertTriangle, Check, Timer, X } from "lucide-react";
import { useState } from "react";
import { clock } from "@/lib/format";
import { diffLines, type LiveApproval } from "@/lib/live";
import { RISK, isSerious } from "@/lib/meta";
import { RiskBadge } from "../ui/bits";
import { DiffView } from "../ui/diff";

type Decision = "approved" | "rejected";
// Shorter than the demo's labels, where "code" reads "High-risk code" whatever the risk is.
const KIND = { code: "Code", security: "Security", architecture: "Architecture", external: "External" };
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

function Outcome({ a }: { a: LiveApproval }) {
  if (a.status === "expired") return <p className="mt-4 rounded-lg border border-line bg-raised p-3 text-[13px] text-soft">No one decided in time, so this was not approved.</p>;
  const waited = a.decidedAt ? (Date.parse(a.decidedAt) - Date.parse(a.createdAt)) / 1000 : 0;
  return (
    <dl className="mt-4 grid gap-x-8 gap-y-3 rounded-lg border border-line bg-raised p-3 text-[13px] sm:grid-cols-[auto_auto_minmax(0,1fr)]">
      <div className="min-w-0"><dt className="text-xs text-faint">Decided by</dt><dd className="mt-1 break-all font-medium">{a.decidedBy}</dd></div>
      <div><dt className="text-xs text-faint">Waited</dt><dd className="mt-1 font-medium tabular-nums">{clock(waited)}</dd></div>
      <div className="min-w-0"><dt className="text-xs text-faint">Note</dt><dd className={clsx("mt-1 whitespace-pre-wrap break-words", !a.note && "text-faint")}>{a.note ?? "No note"}</dd></div>
    </dl>
  );
}

export function LiveCard({ a, left, onDecide }: { a: LiveApproval; left: number; onDecide?: (id: string, d: Decision, note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const serious = isSerious(a.risk);
  const open = a.status === "pending" && left > 0;

  const decide = async (d: Decision) => {
    setBusy(true);
    await onDecide?.(a.id, d, note);
    setBusy(false);
    setConfirming(false);
  };

  return (
    <article className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <RiskBadge risk={a.risk} />
            <span className="text-xs text-faint">{KIND[a.category]}</span>
          </div>
          <h2 className="break-words text-[15px] font-semibold">{a.title}</h2>
          <p className="mt-1 break-words text-[13px] text-soft">From {a.agent}, using the key &ldquo;{a.keyName}&rdquo;</p>
        </div>
        {a.status === "pending" ? (
          <p className={clsx("inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium tabular-nums", left < 60 ? "text-warn" : "text-ink")}>
            <Timer size={14} aria-hidden /> {open ? `${clock(left)} left` : "Expired"}
          </p>
        ) : (
          <p className="shrink-0 text-right text-[13px]">
            <span className={a.decision === "approved" ? "text-green-400" : a.decision ? "text-red-400" : "text-faint"}>{a.decision === "approved" ? "Approved" : a.decision ? "Rejected" : "Expired"}</span>
            <span className="block text-xs text-faint">{when(a.decidedAt ?? a.createdAt)}</span>
          </p>
        )}
      </div>

      {a.status !== "pending" && <Outcome a={a} />}
      <p className="mt-3 max-w-[72ch] whitespace-pre-wrap break-words text-sm text-soft">{a.reason}</p>
      {a.diff ? <DiffView file={a.file ?? "Change"} diff={diffLines(a.diff)} className="mt-3" /> : (
        <p className="mt-3 rounded-lg border border-line bg-bg px-3 py-2 text-[13px] text-soft">{a.file ? <><span className="break-all font-mono text-xs text-ink">{a.file}</span>. The agent sent no diff.</> : "The agent sent no file or diff."}</p>
      )}

      {open && onDecide && (
        <div className="mt-4">
          <label htmlFor={`note-${a.id}`} className="text-xs text-soft">Note (optional). The agent can read it.</label>
          <textarea id={`note-${a.id}`} rows={2} maxLength={1000} className="field mt-1.5" value={note} onChange={(e) => setNote(e.target.value)} />
          {confirming ? (
            <div role="group" aria-labelledby={`sure-${a.id}`} className="mt-3 rounded-lg border border-bad/40 bg-bad/[0.07] p-3.5">
              <p id={`sure-${a.id}`} className="text-[13px] font-medium">Approve this {RISK[a.risk].label} risk change? The agent will act on it, and this cannot be undone.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" disabled={busy} onClick={() => decide("approved")}>Confirm approve</button>
                <button type="button" autoFocus className="btn" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={serious ? "btn" : "btn btn-primary"} disabled={busy} onClick={() => (serious ? setConfirming(true) : decide("approved"))}>
                {serious ? <AlertTriangle size={15} className="text-warn" aria-hidden /> : <Check size={15} aria-hidden />} Approve
              </button>
              <button type="button" className={serious ? "btn btn-reject" : "btn btn-danger"} disabled={busy} onClick={() => decide("rejected")}><X size={15} aria-hidden /> Reject</button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
