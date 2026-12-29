import type { Category, DiffLine, Risk } from "./types";

/** What /live receives from the server for each approval. */
export interface LiveApproval {
  id: string;
  agent: string;
  keyName: string;
  title: string;
  risk: Risk;
  category: Category;
  reason: string;
  file: string | null;
  diff: string | null;
  status: "pending" | "decided" | "expired";
  createdAt: string;
  secondsLeft: number;
  decision: "approved" | "rejected" | null;
  decidedBy: string | null;
  decidedAt: string | null;
  note: string | null;
}

export interface LiveQueue {
  email: string;
  waiting: LiveApproval[];
  done: LiveApproval[];
}

/** Colors a unified diff. Every line is kept, so nothing can hide from the reader. */
export const diffLines = (diff: string): DiffLine[] =>
  diff.replace(/\n$/, "").split("\n").map((l) => {
    if (/^(\+\+\+ |--- |@@ |diff |index )/.test(l)) return { kind: "ctx", text: l };
    if (l[0] === "+") return { kind: "add", text: l.slice(1) };
    if (l[0] === "-") return { kind: "del", text: l.slice(1) };
    return { kind: "ctx", text: l[0] === " " ? l.slice(1) : l };
  });
