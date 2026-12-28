import { APPROVALS, DONE, EXCHANGES, TASKS } from "./content";
import { RISK } from "./meta";
import { isActive, isWaiting, useStore } from "./store";
import type { Agent, AgentType } from "./types";

/*
 * Advances the demo team by one second per call. It only ever changes the
 * store through the same actions the UI and the Supabase stream use.
 */

const TARGET_ACTIVE = 23;
const MAX_PENDING = 6;
/** Two low-risk requests arrive early, so there is something to approve in bulk. */
const EARLY_BLOCKS = [6, 14];

const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(Math.random() * xs.length)];
const chance = (p: number) => Math.random() < p;

let queue: { at: number; run: () => void }[] = [];
let nextApproval = 3;
let lastBlock = 0;
const slaWarned = new Set<string>();

const later = (seconds: number, run: () => void) =>
  queue.push({ at: useStore.getState().now + seconds, run });

export function resetSimulator() {
  queue = [];
  nextApproval = 3;
  lastBlock = 0;
  slaWarned.clear();
}

const nextTask = (type: AgentType, current: string) =>
  pick(TASKS[type].filter((t) => t !== current)) ?? TASKS[type][0];

function finish(a: Agent) {
  const s = useStore.getState();
  if (a.type === "coder") {
    s.emit({ kind: "pr_opened", actorId: a.id, pr: s.nextPr, prTitle: a.task, text: `raised PR #${s.nextPr}` });
  } else if (a.type === "reviewer") {
    const pr = [...s.prs].reverse().find((p) => p.state === "open");
    if (pr) {
      s.emit({
        kind: "pr_approved",
        actorId: a.id,
        targetId: s.agents[pr.authorId] ? pr.authorId : undefined,
        pr: pr.num,
        prTitle: pr.title,
        text: `approved PR #${pr.num}`,
        detail: "Read the full diff. Tests cover the new path and nothing is blocking.",
      });
    }
  } else if (a.type === "lead") {
    const pr = [...s.prs].reverse().find((p) => p.state === "approved");
    if (pr) s.emit({ kind: "pr_merged", actorId: a.id, pr: pr.num, prTitle: pr.title, text: `merged PR #${pr.num}` });
  } else {
    s.emit({ kind: "task_done", actorId: a.id, text: pick(DONE[a.type])!, detail: a.task });
  }
  const rest = useStore.getState();
  const active = rest.order.filter((id) => isActive(rest.agents[id])).length;
  if (active > TARGET_ACTIVE && chance(0.6)) {
    rest.patchAgent(a.id, { status: "idle", progress: 0, task: "Waiting for a task" });
  } else {
    rest.patchAgent(a.id, { status: "thinking", progress: 0, task: nextTask(a.type, a.task) });
  }
}

function talk() {
  const s = useStore.getState();
  const free = s.order.map((id) => s.agents[id]).filter(isActive);
  const x = pick(EXCHANGES)!;
  const from = pick(free.filter((a) => a.type === x.from));
  if (!from) return;
  const others = free.filter((a) => a.type === x.to && a.id !== from.id);
  const crew = others.filter((a) => a.humanId === from.humanId);
  const to = pick(crew.length && chance(0.7) ? crew : others);
  if (!to) return;
  const threadId = s.emit({
    kind: "message",
    actorId: from.id,
    targetId: to.id,
    text: `asked @{${to.id}} ${x.feed}`,
    detail: x.ask,
  });
  later(4 + Math.floor(Math.random() * 5), () => {
    const now = useStore.getState();
    if (!now.agents[to.id] || !now.agents[from.id]) return;
    now.emit({ kind: "message", actorId: to.id, targetId: from.id, threadId, text: `replied to @{${from.id}}`, detail: x.reply });
  });
}

function block() {
  const s = useStore.getState();
  if (s.approvals.filter((a) => a.state === "pending").length >= MAX_PENDING) return;
  const open = new Set(s.approvals.filter((a) => a.state === "pending").map((a) => a.title));
  for (let i = 0; i < APPROVALS.length; i++) {
    const draft = APPROVALS[(nextApproval + i) % APPROVALS.length];
    if (!s.settings.triggers[draft.category] || open.has(draft.title)) continue;
    const agent = pick(s.order.map((id) => s.agents[id]).filter((a) => a.type === "coder" && isActive(a)));
    if (!agent) return;
    nextApproval = (nextApproval + i + 1) % APPROVALS.length;
    lastBlock = s.now;
    s.emit({ kind: "blocked", actorId: agent.id, targetId: agent.humanId, text: "blocked, needs human review", approval: draft });
    return;
  }
}

/** Demo agents answer when you write to them. */
export function replyTo(agentId: string, threadId: string, text: string) {
  later(3, () => {
    const s = useStore.getState();
    const a = s.agents[agentId];
    if (!a) return;
    const status = a.status === "blocked"
      ? `I'm still blocked on "${a.task}". It's in the approval queue.`
      : a.paused || a.status === "idle"
        ? "I'm free right now. Send me a task and I'll start."
        : `I'm on "${a.task}", ${Math.round(a.progress)} percent done.`;
    s.emit({
      kind: "message",
      actorId: agentId,
      targetId: "priya",
      threadId,
      text: "replied to Priya",
      detail: text.includes("?") ? status : `Got it. ${status}`,
    });
  });
}

export function answerApproval(approvalId: string, threadId?: string) {
  later(6, () => {
    const s = useStore.getState();
    const ap = s.approvals.find((a) => a.id === approvalId);
    if (!ap || ap.state !== "pending") return;
    const text = `It changes ${ap.file} only. I can put it behind a flag that is off by default, and reverting is one commit.`;
    s.addNote(approvalId, ap.agentId, text);
    s.emit({ kind: "message", actorId: ap.agentId, targetId: "priya", threadId, text: "answered a question from Priya", detail: text });
  });
}

export function tick(live = false) {
  useStore.setState((s) => {
    if (live) return { now: s.now + 1 };
    const agents = { ...s.agents };
    for (const id of s.order) {
      const a = agents[id];
      if (!isActive(a)) continue;
      const next = { ...a };
      next.tokensIn += 40 + Math.floor(Math.random() * 90);
      next.tokensOut += 4 + Math.floor(Math.random() * 9);
      if (a.status === "working") next.progress = Math.min(100, a.progress + 0.5 + Math.random() * 1.7);
      if (chance(a.status === "thinking" ? 0.14 : 0.02)) next.status = a.status === "thinking" ? "working" : "thinking";
      agents[id] = next;
    }
    return { now: s.now + 1, agents };
  });

  const s = useStore.getState();
  if (s.settings.notify.sla) {
    for (const a of s.approvals) {
      if (isWaiting(a) && !slaWarned.has(a.id) && s.now - a.createdAt > RISK[a.risk].slaSeconds) {
        slaWarned.add(a.id);
        s.toast({ title: "Decision is late", body: a.title, href: "/approvals" });
      }
    }
  }
  if (live) return;

  const due = queue.filter((q) => q.at <= s.now);
  queue = queue.filter((q) => q.at > s.now);
  due.forEach((q) => q.run());

  // One finish per second keeps the feed readable.
  const done = s.order.map((id) => useStore.getState().agents[id]).find((a) => a && a.status === "working" && a.progress >= 100);
  if (done) finish(done);

  if (s.now % 2 === 0 && chance(0.4)) talk();
  if (EARLY_BLOCKS.includes(s.now) || (s.now - lastBlock > 40 && chance(0.05))) block();

  const active = s.order.filter((id) => isActive(s.agents[id])).length;
  if (active < TARGET_ACTIVE && chance(0.25)) {
    const idle = pick(s.order.map((id) => s.agents[id]).filter((a) => a.status === "idle" && !a.paused));
    if (idle) s.patchAgent(idle.id, { status: "thinking", progress: 0, task: nextTask(idle.type, idle.task) });
  }
}
