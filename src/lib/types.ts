export type AgentType = "lead" | "coder" | "reviewer" | "tester" | "analyst" | "assistant";
export type Status = "working" | "thinking" | "blocked" | "idle";
export type Risk = "low" | "medium" | "high" | "critical";
export type Category = "code" | "security" | "architecture" | "external";

export interface Human {
  id: string;
  name: string;
  role: string;
  initials: string;
}

export interface Agent {
  id: string;
  name: string;
  type: AgentType;
  humanId: string;
  status: Status;
  paused: boolean;
  task: string;
  /** 0 to 100 */
  progress: number;
  prs: number;
  reviews: number;
  tasks: number;
  blockedToday: number;
  tokensIn: number;
  tokensOut: number;
  /** Share of this agent's PRs merged, 0 to 100. Coders only. */
  acceptance?: number;
}

export type EventKind =
  | "pr_opened"
  | "pr_approved"
  | "pr_merged"
  | "task_done"
  | "message"
  | "blocked"
  | "decision";

export interface PullRequest {
  num: number;
  title: string;
  authorId: string;
  state: "open" | "approved" | "merged";
}

export interface DiffLine {
  kind: "add" | "del" | "ctx";
  text: string;
}

export interface Check {
  name: string;
  passed: number;
  failed: number;
  /** Says what failed, or anything else worth knowing. */
  note?: string;
}

export interface Opinion {
  approve: boolean;
  text: string;
  /** Filled in when the request is raised. */
  agentId?: string;
}

export interface Evidence {
  checks: Check[];
  review?: Opinion;
  lead?: Opinion;
}

export interface ApprovalDraft {
  title: string;
  category: Category;
  risk: Risk;
  reason: string;
  file: string;
  diff: DiffLine[];
  /** Optional, because events from a database may not carry any. */
  evidence?: Evidence;
}

export interface Approval extends ApprovalDraft {
  id: string;
  agentId: string;
  createdAt: number;
  state: "pending" | "approved" | "rejected";
  resolvedAt?: number;
  resolvedBy?: string;
  decisionNote?: string;
  notes: { authorId: string; text: string; t: number }[];
  awaitingInfo: boolean;
  /** Decided, but still inside the undo window. */
  holding?: boolean;
}

/** One decision, possibly covering several approvals, that can still be undone. */
export interface HeldDecision {
  id: string;
  ids: string[];
  state: "approved" | "rejected";
  note?: string;
  title: string;
}

/** What the simulator and the Supabase stream both produce. */
export interface AgentEvent {
  kind: EventKind;
  actorId: string;
  targetId?: string;
  text: string;
  pr?: number;
  prTitle?: string;
  detail?: string;
  threadId?: string;
  escalated?: boolean;
  approval?: ApprovalDraft;
}

/**
 * Text may name an agent as @{agent-id}. fill() in the store swaps in its current name,
 * so a rename also reaches old messages.
 * Times are seconds on the session clock: 0 is page load, seeds are negative.
 */
export interface FeedItem extends Omit<AgentEvent, "approval"> {
  id: string;
  t: number;
  approvalId?: string;
}

export interface ChatMessage {
  id: string;
  t: number;
  authorId: string;
  toId?: string;
  text: string;
  threadId?: string;
  escalated?: boolean;
  flagged?: boolean;
}

export interface Pulse {
  id: string;
  source: string;
  target: string;
  t: number;
  tone: "message" | "alert";
}

export interface Toast {
  id: string;
  title: string;
  body: string;
  href?: string;
}

export interface Guardrail {
  dailyBudget: number;
  maxFiles: number;
  externalCalls: boolean;
  selfMerge: boolean;
  protectedPaths: string;
}

export interface Settings {
  guardrails: Record<AgentType, Guardrail>;
  triggers: Record<Category, boolean>;
  notify: { blocked: boolean; merged: boolean; sla: boolean };
}
