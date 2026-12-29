/*
 * checkpoint(): stop here until a person says yes.
 *
 * It returns only when AgentDash clearly answers "approved". Every other ending throws: a rejection,
 * a timeout, a lost connection, or an answer it doesn't understand. So code placed after
 * `await checkpoint(...)` can't run by accident.
 *
 * One file, no dependencies. Copy it into your agent. Needs Node 22.18 or newer to run as it is.
 * Reads AGENTDASH_URL, AGENTDASH_API_KEY and AGENTDASH_AGENT from the environment.
 */

export interface Change {
  /** The change in a few words. */
  title: string;
  risk: "low" | "medium" | "high" | "critical";
  category: "code" | "security" | "architecture" | "external";
  /** Why this needs a person. */
  reason: string;
  file?: string;
  /** A unified diff. */
  diff?: string;
  /** How long a person has to decide. From 10 to 86400. The default is 900, which is 15 minutes. */
  timeoutSeconds?: number;
}

export interface Approval {
  approvalId: string;
  approvedBy: string;
  decidedAt: string;
  note: string | null;
}

/** Catch this to handle every way checkpoint() can fail. */
export class AgentDashError extends Error {
  override name = "AgentDashError";
}

/** A person said no. */
export class AgentDashRejectedError extends AgentDashError {
  override name = "AgentDashRejectedError";
  decidedBy: string;
  note: string | null;
  constructor(decidedBy: string, note: string | null) {
    super(`Rejected by ${decidedBy}${note ? `: ${note}` : ""}`);
    this.decidedBy = decidedBy;
    this.note = note;
  }
}

/** Nobody decided in time. */
export class AgentDashTimeoutError extends AgentDashError {
  override name = "AgentDashTimeoutError";
}

/** AgentDash couldn't be reached, so there is no answer. */
export class AgentDashNetworkError extends AgentDashError {
  override name = "AgentDashNetworkError";
}

const POLL_MS = 2_000;
const REQUEST_MS = 10_000;
/** How long polling may keep failing before giving up. */
const OUTAGE_MS = 30_000;
/** The server's deadline is the real one. This is how long after it to stop waiting to hear so. */
const GRACE_MS = 15_000;

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

function settings() {
  const { AGENTDASH_URL: address, AGENTDASH_API_KEY: key, AGENTDASH_AGENT: agent } = process.env;
  if (!address || !key || !agent) throw new AgentDashError("Set AGENTDASH_URL, AGENTDASH_API_KEY and AGENTDASH_AGENT");
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    throw new AgentDashError("AGENTDASH_URL must be a full address, like https://agentdash.example.com");
  }
  // Over plain http, anyone on the network could read the key or fake an approval.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) throw new AgentDashError("AGENTDASH_URL must start with https://");
  return { origin: url.origin, key, agent };
}

async function call(url: string, key: string, body?: unknown): Promise<Record<string, unknown>> {
  let status: number;
  let text: string;
  try {
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_MS),
    });
    status = res.status;
    text = await res.text();
  } catch (cause) {
    throw new AgentDashNetworkError("Couldn't reach AgentDash", { cause });
  }
  // Busy or broken servers may recover, so these count as connection trouble.
  if (status === 429 || status >= 500) throw new AgentDashNetworkError(`AgentDash answered with status ${status}`);
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }
  if (status < 200 || status > 299) throw new AgentDashError(`AgentDash refused the request: ${data?.error?.message ?? `status ${status}`}`);
  if (typeof data !== "object" || data === null) throw new AgentDashError("AgentDash sent an answer that isn't JSON");
  return data;
}

/** Asks for approval and waits. Returns only if a person approves. Throws in every other case. */
export async function checkpoint(change: Change, onWaiting?: (approvalId: string) => void): Promise<Approval> {
  const { origin, key, agent } = settings();
  const { title, risk, category, reason, file, diff, timeoutSeconds = 900 } = change;

  // Not retried: if the first try did arrive, a second one would ask the person twice.
  const made = await call(`${origin}/api/v1/approvals`, key, { agent, title, risk, category, reason, file, diff, timeoutSeconds });
  const id = made.approvalId;
  if (typeof id !== "string" || !id) throw new AgentDashError("AgentDash didn't return an approval ID");
  onWaiting?.(id);

  const started = performance.now();
  let lastAnswer = started;
  for (;;) {
    await sleep(POLL_MS);
    let now: Record<string, unknown>;
    try {
      now = await call(`${origin}/api/v1/approvals/${encodeURIComponent(id)}`, key);
      lastAnswer = performance.now();
    } catch (e) {
      if (!(e instanceof AgentDashNetworkError) || performance.now() - lastAnswer > OUTAGE_MS) throw e;
      continue;
    }
    if (now.approvalId !== id) throw new AgentDashError("AgentDash answered about a different approval");
    const note = typeof now.note === "string" ? now.note : null;
    if (now.status === "decided" && now.decision === "approved") {
      return { approvalId: id, approvedBy: String(now.approvedBy), decidedAt: String(now.decidedAt), note };
    }
    if (now.status === "decided" && now.decision === "rejected") throw new AgentDashRejectedError(String(now.decidedBy), note);
    if (now.status === "expired") throw new AgentDashTimeoutError(`Nobody decided within ${timeoutSeconds} seconds`);
    if (now.status !== "pending") throw new AgentDashError("AgentDash sent an answer this version doesn't understand");
    if (performance.now() - started > timeoutSeconds * 1000 + GRACE_MS) throw new AgentDashTimeoutError(`No decision after ${timeoutSeconds} seconds`);
  }
}
