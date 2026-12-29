import { create } from "zustand";
import { TASKS } from "./content";
import { withAuthors } from "./evidence";
import {
  AGENTS,
  CHAT,
  DEFAULT_SETTINGS,
  FEED,
  HUMANS,
  MESSAGES_BEFORE,
  PRS,
  SEED_APPROVALS,
  SEED_DECIDED,
  TYPE_NAME,
  YOU,
  makeAgent,
} from "./seed";
import type {
  Agent,
  AgentEvent,
  AgentType,
  Approval,
  ChatMessage,
  FeedItem,
  HeldDecision,
  PullRequest,
  Pulse,
  Settings,
  Toast,
} from "./types";

export const LIVE = process.env.NEXT_PUBLIC_DATA_SOURCE === "supabase";

export type Selection = { kind: "agent" | "human" | "event"; id: string } | null;

export interface State {
  now: number;
  agents: Record<string, Agent>;
  order: string[];
  prs: PullRequest[];
  nextPr: number;
  prsToday: number;
  tasksDone: number;
  messageCount: { human: number; agent: number };
  feed: FeedItem[];
  chat: ChatMessage[];
  approvals: Approval[];
  held: HeldDecision[];
  /** Names people chose, by agent id. */
  renamed: Record<string, string>;
  connecting: boolean;
  pulses: Pulse[];
  toasts: Toast[];
  settings: Settings;
  selection: Selection;

  emit: (e: AgentEvent) => string;
  patchAgent: (id: string, patch: Partial<Agent>) => void;
  select: (s: Selection) => void;
  togglePause: (id: string) => void;
  reassign: (from: string, to: string) => void;
  addAgent: (type: AgentType, humanId: string, name?: string) => string;
  /** Gives an agent a new name, or its default one back when the name is empty. */
  rename: (id: string, name: string) => void;
  setConnecting: (open: boolean) => void;
  removeAgent: (id: string) => void;
  /** Decides after UNDO_MS, unless undo() is called first. */
  hold: (ids: string[], state: "approved" | "rejected", note?: string) => void;
  undo: (heldId: string) => void;
  decide: (id: string, state: "approved" | "rejected", note?: string) => void;
  askInfo: (id: string, question: string) => string | undefined;
  addNote: (id: string, authorId: string, text: string) => void;
  say: (text: string, opts?: { threadId?: string; toId?: string }) => string;
  flag: (id: string) => void;
  toast: (t: Omit<Toast, "id">) => void;
  dismiss: (id: string) => void;
  setSettings: (fn: (s: Settings) => Settings) => void;
}

let seq = 0;
const uid = (p: string) => `${p}_${++seq}`;

const humanName = (id: string) => HUMANS.find((h) => h.id === id)?.name;
export const isHuman = (id: string) => HUMANS.some((h) => h.id === id);

export function nameOf(s: Pick<State, "agents">, id: string) {
  return humanName(id) ?? s.agents[id]?.name ?? "Removed agent";
}

/** Swaps @{agent-id} for that agent's current name. */
export const fill = (s: Pick<State, "agents">, text: string) =>
  text.replace(/@\{([\w-]+)\}/g, (_, id: string) => nameOf(s, id));

export const NAME_MAX = 24;
export const defaultName = (a: Agent) => a.id.replace(a.type, TYPE_NAME[a.type]);

/** Says what is wrong with a name, or nothing if it can be used. */
export function nameProblem(s: Pick<State, "agents">, name: string, id?: string) {
  const clean = name.trim();
  if (!clean) return "Enter a name.";
  if (clean.length > NAME_MAX) return `Use ${NAME_MAX} characters or fewer.`;
  if (!/^[\w][\w .-]*$/.test(clean)) return "Use letters, numbers, spaces, dots, dashes, or underscores.";
  const taken = [...HUMANS, ...Object.values(s.agents)].some((x) => x.id !== id && x.name.toLowerCase() === clean.toLowerCase());
  return taken ? "That name is already taken." : undefined;
}

export const UNDO_MS = 5000;
const undoTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function initialState(live = LIVE) {
  const agents = live
    ? AGENTS.map((a) => makeAgent(a.type, a.id.split("-")[1], a.humanId))
    : AGENTS;
  return {
    now: 0,
    agents: Object.fromEntries(agents.map((a) => [a.id, a])) as Record<string, Agent>,
    order: agents.map((a) => a.id),
    prs: live ? [] : PRS,
    nextPr: 490,
    prsToday: live ? 0 : 47,
    tasksDone: live ? 0 : 128,
    messageCount: live
      ? { human: 0, agent: 0 }
      : {
          human: MESSAGES_BEFORE.human + CHAT.filter((m) => isHuman(m.authorId)).length,
          agent: MESSAGES_BEFORE.agent + CHAT.filter((m) => !isHuman(m.authorId)).length,
        },
    feed: live ? [] : FEED,
    chat: live ? [] : CHAT,
    approvals: live ? [] : [...SEED_APPROVALS, ...SEED_DECIDED],
    held: [] as HeldDecision[],
    renamed: {} as Record<string, string>,
    connecting: false,
    pulses: [] as Pulse[],
    toasts: [] as Toast[],
    settings: DEFAULT_SETTINGS,
    selection: null as Selection,
  };
}

export const useStore = create<State>()((set, get) => ({
  ...initialState(),

  /** Every change that agents make goes through here, simulated or real. */
  emit: (e) => {
    const id = uid("e");
    set((s) => {
      const actor = s.agents[e.actorId];
      const next: Partial<State> = {};
      let agents = s.agents;
      const patch = (p: Partial<Agent>) => {
        if (actor) agents = { ...agents, [actor.id]: { ...agents[actor.id], ...p } };
      };
      const { approval: draft, ...rest } = e;
      const item: FeedItem = { ...rest, id, t: s.now };

      if (e.kind === "pr_opened") {
        const num = e.pr ?? s.nextPr;
        next.nextPr = Math.max(s.nextPr, num + 1);
        next.prsToday = s.prsToday + 1;
        next.tasksDone = s.tasksDone + 1;
        next.prs = [{ num, title: e.prTitle ?? e.text, authorId: e.actorId, state: "open" as const }, ...s.prs].slice(0, 60);
        if (actor) patch({ prs: actor.prs + 1, tasks: actor.tasks + 1 });
      }
      if (e.kind === "pr_approved" || e.kind === "pr_merged") {
        const state = e.kind === "pr_merged" ? ("merged" as const) : ("approved" as const);
        next.prs = s.prs.map((p) => (p.num === e.pr ? { ...p, state } : p));
      }
      if (e.kind === "pr_approved") {
        next.tasksDone = s.tasksDone + 1;
        if (actor) patch({ reviews: actor.reviews + 1, tasks: actor.tasks + 1 });
      }
      if (e.kind === "task_done") {
        next.tasksDone = s.tasksDone + 1;
        if (actor) patch({ tasks: actor.tasks + 1 });
      }
      if (e.kind === "blocked") {
        item.escalated = true;
        if (draft) {
          item.approvalId = uid("a");
          item.detail = e.detail ?? draft.reason;
          next.approvals = [
            { ...draft, evidence: withAuthors(draft.evidence, e.actorId, s.order.map((id) => s.agents[id])), id: item.approvalId, agentId: e.actorId, createdAt: s.now, state: "pending" as const, notes: [], awaitingInfo: false },
            ...s.approvals,
          ];
        }
        if (actor) patch({ status: "blocked", blockedToday: actor.blockedToday + 1, task: draft?.title ?? actor.task });
      }
      if (e.kind === "message" || e.kind === "blocked") {
        const msg: ChatMessage = {
          id,
          t: s.now,
          authorId: e.actorId,
          toId: e.targetId,
          text: e.detail && e.kind === "message" ? e.detail : e.kind === "blocked" ? `I'm blocked on "${draft?.title ?? e.text}" and need a person to decide.` : e.text,
          threadId: e.threadId,
          escalated: e.kind === "blocked" || e.escalated,
        };
        next.chat = [...s.chat, msg].slice(-300);
        const human = isHuman(e.actorId);
        next.messageCount = {
          human: s.messageCount.human + (human ? 1 : 0),
          agent: s.messageCount.agent + (human ? 0 : 1),
        };
        if (e.kind === "message") item.threadId = e.threadId ?? id;
      }
      if (e.targetId) {
        next.pulses = [
          ...s.pulses.filter((p) => s.now - p.t < 4),
          { id, source: e.actorId, target: e.targetId, t: s.now, tone: e.kind === "blocked" ? ("alert" as const) : ("message" as const) },
        ];
      }
      next.feed = [item, ...s.feed].slice(0, 150);
      next.agents = agents;
      return next;
    });

    const s = get();
    if (e.kind === "blocked" && s.settings.notify.blocked) {
      s.toast({ title: `${nameOf(s, e.actorId)} needs a decision`, body: e.approval?.title ?? e.text, href: "/approvals" });
    }
    if (e.kind === "pr_merged" && s.settings.notify.merged) {
      s.toast({ title: `PR #${e.pr} merged`, body: e.prTitle ?? "" });
    }
    return id;
  },

  patchAgent: (id, patch) =>
    set((s) => (s.agents[id] ? { agents: { ...s.agents, [id]: { ...s.agents[id], ...patch } } } : {})),

  select: (selection) => set({ selection }),

  togglePause: (id) => {
    const a = get().agents[id];
    if (!a || a.status === "blocked") return;
    get().patchAgent(id, { paused: !a.paused, status: a.paused ? "working" : "idle" });
    get().emit({ kind: "decision", actorId: YOU, text: `${a.paused ? "resumed" : "paused"} @{${id}}` });
  },

  reassign: (from, to) => {
    const { agents, patchAgent, emit } = get();
    const a = agents[from];
    const b = agents[to];
    if (!a || !b || a.status === "blocked" || b.status === "blocked") return;
    patchAgent(to, { task: a.task, progress: a.progress, status: "working", paused: false });
    patchAgent(from, { task: "Waiting for a task", progress: 0, status: "idle" });
    emit({ kind: "decision", actorId: YOU, targetId: to, text: `moved a task from @{${from}} to @{${to}}`, detail: a.task });
  },

  addAgent: (type, humanId, name) => {
    const taken = Object.values(get().agents)
      .filter((a) => a.type === type)
      .map((a) => Number(a.id.split("-")[1]) || 0);
    const agent = makeAgent(type, Math.max(0, ...taken) + 1, humanId, name ? { name } : {});
    set((s) => ({
      agents: { ...s.agents, [agent.id]: agent },
      order: [...s.order, agent.id],
      renamed: name ? { ...s.renamed, [agent.id]: name } : s.renamed,
    }));
    get().emit({ kind: "decision", actorId: YOU, text: `added @{${agent.id}} to the team` });
    return agent.id;
  },

  rename: (id, name) => {
    const a = get().agents[id];
    if (!a) return;
    const next = name.trim() || defaultName(a);
    if (next === a.name || nameProblem(get(), next, id)) return;
    get().patchAgent(id, { name: next });
    set((s) => {
      const renamed = { ...s.renamed, [id]: next };
      if (next === defaultName(a)) delete renamed[id];
      return { renamed };
    });
  },

  setConnecting: (connecting) => set({ connecting }),

  removeAgent: (id) => {
    const a = get().agents[id];
    if (!a) return;
    set((s) => {
      const agents = { ...s.agents };
      delete agents[id];
      const renamed = { ...s.renamed };
      delete renamed[id];
      return {
        agents,
        renamed,
        order: s.order.filter((x) => x !== id),
        approvals: s.approvals.filter((p) => p.agentId !== id || p.state !== "pending"),
        pulses: s.pulses.filter((p) => p.source !== id && p.target !== id),
        selection: s.selection?.id === id ? null : s.selection,
      };
    });
    get().emit({ kind: "decision", actorId: YOU, text: `removed ${a.name} from the team` });
  },

  hold: (ids, state, note) => {
    const picked = get().approvals.filter((a) => ids.includes(a.id) && isWaiting(a));
    if (!picked.length) return;
    const held: HeldDecision = {
      id: uid("h"),
      ids: picked.map((a) => a.id),
      state,
      note,
      title: picked.length === 1 ? picked[0].title : `${picked.length} changes`,
    };
    set((s) => ({
      held: [...s.held, held],
      approvals: s.approvals.map((a) => (held.ids.includes(a.id) ? { ...a, holding: true } : a)),
    }));
    // Kept outside React so it still goes through after a page change.
    undoTimers.set(
      held.id,
      setTimeout(() => {
        if (!get().held.some((h) => h.id === held.id)) return;
        get().undo(held.id);
        held.ids.forEach((id) => get().decide(id, state, note));
      }, UNDO_MS),
    );
  },

  undo: (heldId) => {
    const held = get().held.find((h) => h.id === heldId);
    if (!held) return;
    clearTimeout(undoTimers.get(heldId));
    undoTimers.delete(heldId);
    set((s) => ({
      held: s.held.filter((h) => h.id !== heldId),
      approvals: s.approvals.map((a) => (held.ids.includes(a.id) ? { ...a, holding: false } : a)),
    }));
  },

  decide: (id, state, note) => {
    const ap = get().approvals.find((a) => a.id === id);
    if (!ap || ap.state !== "pending") return;
    set((s) => ({
      approvals: s.approvals.map((a) =>
        a.id === id
          ? {
              ...a,
              state,
              resolvedAt: s.now,
              resolvedBy: YOU,
              awaitingInfo: false,
              decisionNote: note,
            }
          : a,
      ),
    }));
    const agent = get().agents[ap.agentId];
    // An agent can hold more than one open decision in live mode.
    const stillBlocked = get().approvals.some((a) => a.agentId === ap.agentId && a.state === "pending");
    if (agent && !stillBlocked) {
      const tasks = TASKS[agent.type];
      get().patchAgent(
        agent.id,
        state === "approved"
          ? { status: "working", progress: Math.max(agent.progress, 85) }
          : { status: "thinking", progress: 0, task: tasks[agent.tasks % tasks.length] },
      );
    }
    get().emit({
      kind: "decision",
      actorId: YOU,
      targetId: agent?.id,
      text: `${state} "${ap.title}"`,
      detail: note || undefined,
    });
  },

  askInfo: (id, question) => {
    const ap = get().approvals.find((a) => a.id === id);
    if (!ap || ap.state !== "pending") return;
    get().addNote(id, YOU, question);
    set((s) => ({ approvals: s.approvals.map((a) => (a.id === id ? { ...a, awaitingInfo: true } : a)) }));
    return get().say(question, { toId: ap.agentId });
  },

  addNote: (id, authorId, text) =>
    set((s) => ({
      approvals: s.approvals.map((a) =>
        a.id === id
          ? { ...a, awaitingInfo: false, notes: [...a.notes, { authorId, text, t: s.now }] }
          : a,
      ),
    })),

  say: (text, opts = {}) => {
    const to = opts.toId ? ` to ${isHuman(opts.toId) ? nameOf(get(), opts.toId) : `@{${opts.toId}}`}` : " to the team";
    return get().emit({
      kind: "message",
      actorId: YOU,
      targetId: opts.toId,
      threadId: opts.threadId,
      text: `sent a message${to}`,
      detail: text,
    });
  },

  flag: (id) => set((s) => ({ chat: s.chat.map((m) => (m.id === id ? { ...m, flagged: !m.flagged } : m)) })),

  toast: (t) => set((s) => ({ toasts: [...s.toasts, { ...t, id: uid("t") }].slice(-3) })),
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  setSettings: (fn) => set((s) => ({ settings: fn(s.settings) })),
}));

export const isActive = (a: Agent) => a.status === "working" || a.status === "thinking";
export const activeCount = (s: State) => s.order.reduce((n, id) => n + (isActive(s.agents[id]) ? 1 : 0), 0);
/** Still needs a person. Leaves out decisions that are inside the undo window. */
export const isWaiting = (a: Approval) => a.state === "pending" && !a.holding;
export const pendingCount = (s: State) => s.approvals.filter(isWaiting).length;
