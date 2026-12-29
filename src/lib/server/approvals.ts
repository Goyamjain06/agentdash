import type { Category, Risk } from "../types";

export const RISKS: Risk[] = ["low", "medium", "high", "critical"];
export const CATEGORIES: Category[] = ["code", "security", "architecture", "external"];

export interface ApprovalInput {
  agent: string;
  title: string;
  risk: Risk;
  category: Category;
  reason: string;
  file: string | null;
  diff: string | null;
  timeout_seconds: number;
}

/** One row, as the database returns it. */
export interface ApprovalRow extends ApprovalInput {
  id: string;
  created_at: string;
  expires_at: string;
  seconds_left: number;
  decision: "approved" | "rejected" | null;
  decided_by: string | null;
  decided_at: string | null;
  note: string | null;
  key_name: string;
}

export type Decision = NonNullable<ApprovalRow["decision"]>;
export type DecideResult = { ok: true; row: ApprovalRow } | { ok: false; why: "missing" | "decided" | "expired"; row?: ApprovalRow };

/** Ids look like apr_ and 32 hex digits outside, and are plain UUIDs in the database. */
export const publicId = (uuid: string) => `apr_${uuid.replace(/-/g, "")}`;
export function databaseId(id: string) {
  const m = id.match(/^apr_([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/);
  return m ? m.slice(1).join("-") : null;
}

export const statusOf = (r: ApprovalRow) => (r.decision ? "decided" : r.seconds_left > 0 ? "pending" : "expired");

const LIMITS = { agent: 80, title: 200, reason: 2000, file: 500, diff: 200_000 };

/** Turns a request body into a row, or says which field is wrong. */
export function parseApproval(body: unknown): { input: ApprovalInput } | { problem: string } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return { problem: "The body must be a JSON object" };
  const b = body as Record<string, unknown>;
  const text: Partial<Record<keyof typeof LIMITS, string | null>> = {};
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const v = b[k];
    if (v === undefined || v === null) {
      if (k !== "file" && k !== "diff") return { problem: `${k} is required` };
      text[k] = null;
      continue;
    }
    if (typeof v !== "string" || !v.trim()) return { problem: `${k} must be text` };
    if (v.length > LIMITS[k]) return { problem: `${k} must be ${LIMITS[k]} characters or fewer` };
    // Postgres can't store this character.
    if (v.includes("\0")) return { problem: `${k} has a character that can't be stored` };
    // A diff keeps its spaces, because they mean something.
    text[k] = k === "diff" ? v : v.trim();
  }
  if (!RISKS.includes(b.risk as Risk)) return { problem: "risk must be low, medium, high, or critical" };
  if (!CATEGORIES.includes(b.category as Category)) return { problem: "category must be code, security, architecture, or external" };
  const seconds = b.timeoutSeconds ?? 900;
  if (!Number.isInteger(seconds) || (seconds as number) < 10 || (seconds as number) > 86_400) {
    return { problem: "timeoutSeconds must be a whole number from 10 to 86400" };
  }
  return {
    input: {
      agent: text.agent!, title: text.title!, reason: text.reason!, file: text.file ?? null, diff: text.diff ?? null,
      risk: b.risk as Risk, category: b.category as Category, timeout_seconds: seconds as number,
    },
  };
}
