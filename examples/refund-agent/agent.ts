/*
 * Handles one refund ticket: gets the message, has a local model read it, and sends the server what it read.
 * The server decides. This file has no say in the outcome, and nothing here can approve a refund.
 */
import { readMessage, type Reading, type ReaderSettings } from "./reader.ts";

export interface AgentSettings {
  /** AgentDash's address. */
  url: string;
  key: string;
  reader: ReaderSettings;
}

export interface Answer {
  ticketId: string;
  outcome: "auto_approved" | "needs_person" | "rejected";
  /** Approved refunds are on hold until the courier reports back. */
  status: "pickup_pending" | "trace_pending" | "paid" | "waiting" | "closed";
  rule: string;
  ruleText: string;
  /** In rupees. */
  amount: number | null;
}

async function call<T>({ url, key }: AgentSettings, path: string, body?: unknown): Promise<T> {
  const res = await fetch(new URL(path, url), {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
  if (!res.ok || !data) throw new Error(`AgentDash refused the request: ${data?.error?.message ?? `status ${res.status}`}`);
  return data;
}

/** Safe to run twice: a ticket that already has a result keeps it. */
export async function handleTicket(ticketId: string, settings: AgentSettings): Promise<{ answer: Answer; reading: Reading | null }> {
  const ticket = await call<{ message: string; result: Answer | null }>(settings, `/api/v1/tickets/${encodeURIComponent(ticketId)}`);
  if (ticket.result) return { answer: ticket.result, reading: null };
  const reading = await readMessage(ticket.message, settings.reader);
  const answer = await call<Answer>(settings, "/api/v1/refunds", { ticketId, extraction: reading.extraction });
  return { answer, reading };
}
