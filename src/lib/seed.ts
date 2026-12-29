import { APPROVALS, DECIDED, TASKS } from "./content";
import { withAuthors } from "./evidence";
import type {
  Agent,
  AgentType,
  Approval,
  ChatMessage,
  FeedItem,
  Guardrail,
  Human,
  PullRequest,
  Settings,
  Status,
} from "./types";

/*
 * The demo team: 5 humans, 29 agents, 489 PRs.
 * Everything here is deterministic so the server and browser render the same page.
 */

export const TEAM = "Kestrel Pay";
export const YOU = "priya";

export const HUMANS: Human[] = [
  { id: "priya", name: "Priya", role: "Engineering lead", initials: "PR" },
  { id: "marcus", name: "Marcus", role: "Payments", initials: "MB" },
  { id: "elena", name: "Elena", role: "Checkout", initials: "ES" },
  { id: "kenji", name: "Kenji", role: "Platform", initials: "KO" },
  { id: "amara", name: "Amara", role: "Security", initials: "AN" },
];

export const TYPE_NAME: Record<AgentType, string> = {
  lead: "LeadAgent",
  coder: "CodeAgent",
  reviewer: "ReviewAgent",
  tester: "TestAgent",
  analyst: "AnalystAgent",
  assistant: "AssistAgent",
};

// type, number, status, progress, PRs, reviews, tasks, blocks, acceptance
type Row = [AgentType, number, Status, number, number, number, number, number, number?];

const ROSTER: Record<string, Row[]> = {
  priya: [
    ["lead", 0, "working", 62, 0, 4, 2, 0],
    ["coder", 5, "working", 34, 5, 0, 6, 0, 87],
    ["coder", 1, "working", 71, 5, 0, 6, 0, 88],
    ["reviewer", 1, "working", 12, 0, 11, 7, 0],
    ["tester", 1, "thinking", 45, 0, 0, 6, 0],
    ["analyst", 1, "working", 58, 0, 0, 4, 0],
  ],
  marcus: [
    ["lead", 0, "thinking", 40, 0, 3, 2, 0],
    ["coder", 3, "working", 4, 6, 0, 7, 0, 91],
    ["coder", 2, "working", 83, 4, 0, 5, 1, 85],
    ["reviewer", 2, "working", 66, 0, 9, 6, 0],
    ["tester", 2, "blocked", 77, 0, 0, 3, 3],
    ["analyst", 2, "thinking", 22, 0, 0, 3, 0],
  ],
  elena: [
    ["lead", 0, "working", 75, 0, 5, 2, 0],
    ["coder", 4, "blocked", 88, 3, 0, 4, 1, 82],
    ["coder", 6, "working", 51, 5, 0, 6, 0, 86],
    ["reviewer", 3, "thinking", 37, 0, 9, 6, 0],
    ["tester", 3, "working", 90, 0, 0, 6, 0],
    ["assistant", 1, "working", 64, 0, 0, 3, 0],
  ],
  kenji: [
    ["lead", 0, "working", 28, 0, 2, 2, 0],
    ["coder", 7, "working", 79, 8, 0, 9, 0, 94],
    ["coder", 8, "thinking", 18, 4, 0, 5, 0, 84],
    ["reviewer", 4, "working", 55, 0, 8, 5, 0],
    ["tester", 4, "working", 31, 0, 0, 5, 1],
    ["analyst", 3, "idle", 0, 0, 0, 2, 0],
  ],
  amara: [
    ["lead", 0, "working", 47, 0, 3, 1, 0],
    ["coder", 9, "blocked", 92, 3, 0, 4, 2, 80],
    ["coder", 10, "working", 42, 4, 0, 5, 0, 83],
    ["reviewer", 5, "idle", 0, 0, 5, 4, 0],
    ["assistant", 2, "idle", 0, 0, 0, 2, 0],
  ],
};

const TOKENS_IN: Record<AgentType, number> = {
  lead: 1_100_000,
  coder: 1_600_000,
  reviewer: 940_000,
  tester: 820_000,
  analyst: 610_000,
  assistant: 280_000,
};

export const agentId = (type: AgentType, key: string | number) => `${type}-${key}`;

export function makeAgent(
  type: AgentType,
  key: string | number,
  humanId: string,
  over: Partial<Agent> = {},
): Agent {
  return {
    id: agentId(type, key),
    name: `${TYPE_NAME[type]}-${key}`,
    type,
    humanId,
    status: "idle",
    paused: false,
    task: "Waiting for a task",
    progress: 0,
    prs: 0,
    reviews: 0,
    tasks: 0,
    blockedToday: 0,
    tokensIn: 0,
    tokensOut: 0,
    ...over,
  };
}

function seedAgents(): Agent[] {
  const out: Agent[] = [];
  for (const human of HUMANS) {
    ROSTER[human.id].forEach(([type, num, status, progress, prs, reviews, tasks, blocks, acceptance], i) => {
      const key = type === "lead" ? human.name : num;
      const list = TASKS[type];
      const load = 0.7 + tasks * 0.05 + i * 0.02;
      out.push(
        makeAgent(type, key, human.id, {
          status,
          progress,
          prs,
          reviews,
          tasks,
          blockedToday: blocks,
          acceptance,
          task: status === "idle" ? "Waiting for a task" : list[(num + HUMANS.indexOf(human)) % list.length],
          tokensIn: Math.round(TOKENS_IN[type] * load),
          tokensOut: Math.round(TOKENS_IN[type] * load * 0.1),
        }),
      );
    });
  }
  return out;
}

export const AGENTS: Agent[] = seedAgents().map((a) => {
  if (a.id === "tester-2") return { ...a, task: APPROVALS[0].title };
  if (a.id === "coder-9") return { ...a, task: APPROVALS[1].title };
  if (a.id === "coder-4") return { ...a, task: APPROVALS[2].title };
  return a;
});

const PR_AUTHORS = [3, 7, 1, 6, 5, 7, 10, 2, 8, 3, 7, 1];
export const PRS: PullRequest[] = PR_AUTHORS.map((n, i) => ({
  num: 489 - i,
  title: TASKS.coder[(i * 5 + 3) % TASKS.coder.length],
  authorId: agentId("coder", n),
  state: i === 0 || i === 2 ? "open" : i < 5 ? "approved" : "merged",
}));

const approval = (id: string, i: number, agent: string, waited: number): Approval => ({
  ...APPROVALS[i],
  evidence: withAuthors(APPROVALS[i].evidence, agent, AGENTS),
  id,
  agentId: agent,
  createdAt: -waited,
  state: "pending",
  notes: [],
  awaitingInfo: false,
});

export const SEED_APPROVALS: Approval[] = [
  approval("a1", 1, "coder-9", 11 * 60 + 20),
  approval("a2", 2, "coder-4", 18 * 60 + 5),
  approval("a3", 0, "tester-2", 10),
];

const decided = (i: number, agent: string, by: string, minutesAgo: number, waited: number, state: "approved" | "rejected", note?: string): Approval => ({
  ...DECIDED[i],
  evidence: withAuthors(DECIDED[i].evidence, agent, AGENTS),
  id: `d${i + 1}`,
  agentId: agent,
  createdAt: -minutesAgo * 60 - waited,
  resolvedAt: -minutesAgo * 60,
  resolvedBy: by,
  decisionNote: note,
  state,
  notes: [],
  awaitingInfo: false,
});

/** Earlier today. Each one is already in that agent's blockedToday count. */
export const SEED_DECIDED: Approval[] = [
  decided(0, "coder-2", "marcus", 38, 6 * 60 + 40, "approved", "Fine for refunds. Don't copy this to captures."),
  decided(1, "tester-4", "kenji", 72, 12 * 60 + 15, "rejected", "Use the replica. Staging is busy with the 2.4 release check."),
  decided(2, "coder-9", "amara", 125, 21 * 60 + 5, "approved"),
];

const f = (id: string, t: number, item: Omit<FeedItem, "id" | "t">): FeedItem => ({ id, t, ...item });
const prTitle = (num: number) => PRS.find((p) => p.num === num)?.title;

export const FEED: FeedItem[] = [
  f("f1", -2, { kind: "pr_opened", actorId: "coder-3", text: "raised PR #489", pr: 489, prTitle: prTitle(489) }),
  f("f2", -5, { kind: "pr_approved", actorId: "reviewer-1", text: "approved PR #488", pr: 488, prTitle: prTitle(488), detail: "Two small naming comments, nothing blocking. Tests cover the new path." }),
  f("f3", -10, { kind: "blocked", actorId: "tester-2", text: "blocked, needs human review", detail: APPROVALS[0].reason, approvalId: "a3", escalated: true }),
  f("f4", -15, { kind: "message", actorId: "lead-Priya", targetId: "coder-5", text: "asked @{coder-5} to refactor", threadId: "m13", detail: "The rounding logic is in three places now. Can you pull it into one helper before you add more?" }),
  f("f5", -31, { kind: "pr_merged", actorId: "lead-Kenji", text: "merged PR #484", pr: 484, prTitle: prTitle(484) }),
  f("f6", -48, { kind: "task_done", actorId: "tester-3", text: "cleared the end-to-end suite" }),
  f("f7", -66, { kind: "pr_opened", actorId: "coder-7", text: "raised PR #488", pr: 488, prTitle: prTitle(488) }),
  f("f8", -92, { kind: "message", actorId: "analyst-1", targetId: "lead-Priya", text: "asked @{lead-Priya} to reprioritise payouts", threadId: "m9", detail: "Payout p95 went from 410ms to 690ms since Tuesday. The new join is the likely cause." }),
  f("f9", -140, { kind: "pr_opened", actorId: "coder-1", text: "raised PR #487", pr: 487, prTitle: prTitle(487) }),
  f("f10", -185, { kind: "pr_approved", actorId: "reviewer-3", text: "approved PR #486", pr: 486, prTitle: prTitle(486), detail: "Simpler than the version it replaces." }),
  f("f11", -260, { kind: "task_done", actorId: "assistant-1", text: "updated the payouts runbook" }),
  f("f12", -1085, { kind: "blocked", actorId: "coder-4", text: "blocked, needs human review", detail: APPROVALS[2].reason, approvalId: "a2", escalated: true }),
];

export const CHAT: ChatMessage[] = [
  { id: "m1", t: -1500, authorId: "priya", text: "Morning. Goal for today is refunds behind the flag by 5pm. Leads, please keep PRs under 400 lines." },
  { id: "m2", t: -1460, authorId: "lead-Priya", toId: "priya", threadId: "m1", text: "Understood. I've split refunds into 9 tasks. The two that touch the ledger go last." },
  { id: "m3", t: -1410, authorId: "marcus", threadId: "m1", text: "I'll review the ledger ones myself." },
  { id: "m4", t: -1085, authorId: "coder-4", toId: "elena", escalated: true, text: "I'm blocked. The address fix sends merchant data to an outside API, so I need a decision before I continue." },
  { id: "m5", t: -990, authorId: "elena", toId: "coder-4", threadId: "m4", text: "Hold on that. Do we need the full address, or would postcode and country do?" },
  { id: "m6", t: -960, authorId: "coder-4", toId: "elena", threadId: "m4", text: "Postcode and country cover about 80 percent of the failures. I can send only those two." },
  { id: "m7", t: -680, authorId: "coder-9", toId: "amara", escalated: true, text: "The session change is ready but it touches auth/, so it needs your approval." },
  { id: "m8", t: -410, authorId: "kenji", text: "@{coder-7} is on a run today. Eight PRs and only one sent back." },
  { id: "m9", t: -92, authorId: "analyst-1", toId: "lead-Priya", text: "Payout p95 went from 410ms to 690ms since Tuesday. The new join is the likely cause." },
  { id: "m10", t: -84, authorId: "lead-Priya", toId: "analyst-1", threadId: "m9", text: "Moving the index task to the top of the queue." },
  { id: "m11", t: -60, authorId: "coder-7", toId: "reviewer-1", text: "#488 is ready for review. The part worth your time is the retry loop, the rest is renames." },
  { id: "m12", t: -52, authorId: "reviewer-1", toId: "coder-7", threadId: "m11", text: "Looking at the retry loop first." },
  { id: "m13", t: -15, authorId: "lead-Priya", toId: "coder-5", text: "The rounding logic is in three places now. Can you pull it into one helper before you add more?" },
  { id: "m14", t: -10, authorId: "tester-2", toId: "marcus", escalated: true, text: "I'm blocked on the partial refund test. I want to skip it in CI, but that needs a person to agree." },
];

/** PRs per day, oldest first. 30 days, 489 in total, 47 today. */
export const PR_HISTORY = [
  1, 2, 2, 3, 3, 4, 5, 5, 6, 7, 8, 8, 9, 11, 13, 14,
  17, 21, 23, 24, 28, 26, 35,
  24, 29, 26, 31, 28, 29, 47,
];

/** The 60 days before that, when the team was only trying agents out. Oldest first. */
export const PILOT_PR_HISTORY = [
  1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1, 1, 2, 1, 1, 2,
  1, 2, 1, 1, 2, 1, 1, 2, 2, 1, 1, 2, 1, 1, 1, 2, 1, 2, 1, 1,
  2, 1, 1, 2, 1, 2, 2, 1, 1, 2, 1, 1, 2, 1, 2, 1, 1, 2, 1, 1,
];
/** Cost per PR over the same 60 days. Repeatable, falling from about $15 to $10. */
export const PILOT_COST_HISTORY = PILOT_PR_HISTORY.map((_, i) => Math.round((15 - i * 0.085 + Math.sin(i * 1.7) * 0.7) * 10) / 10);

/** Cost per PR in USD for the 29 days before today. Today's value is computed live. */
export const COST_HISTORY = [
  9.4, 8.7, 9.1, 8.2, 8.4, 7.6, 7.1, 7.3, 6.6, 6.2, 6.4, 5.8, 5.9, 5.4, 5.5, 5.1,
  5.3, 4.8, 4.9, 4.6, 4.4, 4.7, 4.3, 4.5, 4.2, 4.3, 4.0, 4.1, 3.9,
];

export const MESSAGES_BEFORE = { human: 164, agent: 1236 };

export type Range = 7 | 30 | 90;

export const COMPLETION_RATE: Record<Range, Record<AgentType, number>> = {
  7: { lead: 98, coder: 92, reviewer: 97, tester: 81, analyst: 94, assistant: 99 },
  30: { lead: 97, coder: 89, reviewer: 96, tester: 84, analyst: 92, assistant: 98 },
  90: { lead: 95, coder: 86, reviewer: 95, tester: 82, analyst: 90, assistant: 97 },
};

/** Share of each hour an agent spent busy, 0 to 1. Repeatable for a given agent and hour. */
export function utilization(agent: Agent, hoursAgo: number) {
  const roll = (key: string) => {
    let h = 2166136261;
    for (const ch of `${agent.id}:${key}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return ((h >>> 0) % 1000) / 1000;
  };
  const hour = hoursAgo % 24;
  // Part habit, part chance, so long averages keep each agent's pattern.
  const noise = 0.6 * roll(`h${hour}`) + 0.4 * roll(`${hoursAgo}`);
  const base = Math.min(0.9, 0.3 + agent.tasks * 0.075);
  const nightly = hour > 9 && hour < 17 ? 0.55 : 1;
  return Math.max(0, Math.min(1, base * nightly + (noise - 0.5) * 0.5));
}

/** The same hour of the day, averaged over a number of days. */
export function averageUtilization(agent: Agent, hoursAgo: number, days: number) {
  let total = 0;
  for (let d = 0; d < days; d++) total += utilization(agent, hoursAgo + d * 24);
  return total / days;
}

const guard = (over: Partial<Guardrail>): Guardrail => ({
  dailyBudget: 12,
  maxFiles: 15,
  externalCalls: false,
  selfMerge: false,
  protectedPaths: "auth/, migrations/",
  ...over,
});

export const DEFAULT_SETTINGS: Settings = {
  guardrails: {
    lead: guard({ dailyBudget: 15, selfMerge: true, maxFiles: 40 }),
    coder: guard({}),
    reviewer: guard({ dailyBudget: 10, maxFiles: 40 }),
    tester: guard({ dailyBudget: 8 }),
    analyst: guard({ dailyBudget: 6, maxFiles: 5 }),
    assistant: guard({ dailyBudget: 4, maxFiles: 5 }),
  },
  triggers: { code: true, security: true, architecture: true, external: true },
  notify: { blocked: true, merged: false, sla: true },
};
