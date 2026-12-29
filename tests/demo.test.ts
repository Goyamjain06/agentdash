import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APPROVALS, DECIDED } from "@/lib/content";
import { disagree, withAuthors } from "@/lib/evidence";
import { report } from "@/lib/analytics";
import { layout, layoutRows } from "@/lib/layout";
import { AGENTS, COST_HISTORY, HUMANS, PILOT_COST_HISTORY, PILOT_PR_HISTORY, PR_HISTORY } from "@/lib/seed";
import { resetSimulator, tick } from "@/lib/simulator";
import { toEvent } from "@/lib/supabase";
import { UNDO_MS, activeCount, fill, initialState, nameProblem, pendingCount, useStore } from "@/lib/store";

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

beforeEach(() => {
  useStore.setState(initialState(false));
  resetSimulator();
});

describe("demo team", () => {
  it("is 5 humans, 29 agents and 489 PRs", () => {
    expect(HUMANS).toHaveLength(5);
    expect(AGENTS).toHaveLength(29);
    expect(new Set(AGENTS.map((a) => a.id)).size).toBe(29);
    expect(PR_HISTORY).toHaveLength(30);
    expect(sum(PR_HISTORY)).toBe(489);
  });

  it("opens on numbers that add up", () => {
    const s = useStore.getState();
    expect(activeCount(s)).toBe(23);
    expect(pendingCount(s)).toBe(3);
    expect(sum(AGENTS.map((a) => a.prs))).toBe(s.prsToday);
    expect(sum(AGENTS.map((a) => a.tasks))).toBe(s.tasksDone);
    expect(PR_HISTORY.at(-1)).toBe(s.prsToday);
    expect(Math.round((sum(PR_HISTORY.slice(-7)) / sum(PR_HISTORY.slice(-14, -7)) - 1) * 100)).toBe(23);
  });

  it("places everyone apart from each other", () => {
    for (const [arrange, gap] of [[layout, 55], [layoutRows, 54]] as const) {
      const pts = Object.values(arrange(HUMANS, AGENTS));
      expect(pts).toHaveLength(34);
      pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(gap)));
    }
  });
});

describe("simulator", () => {
  it("stays healthy over ten minutes", () => {
    for (let i = 0; i < 600; i++) tick();
    const s = useStore.getState();
    expect(s.prsToday).toBeGreaterThan(60);
    expect(activeCount(s)).toBeGreaterThan(18);
    expect(pendingCount(s)).toBeLessThanOrEqual(6);
    const blocked = Object.values(s.agents).filter((a) => a.status === "blocked").map((a) => a.id).sort();
    expect(blocked).toEqual(s.approvals.filter((a) => a.state === "pending").map((a) => a.agentId).sort());
    expect(new Set(s.prs.map((p) => p.num)).size).toBe(s.prs.length);
  });

  it("raises nothing from a category that is turned off", () => {
    useStore.getState().setSettings((x) => ({ ...x, triggers: { code: false, security: false, architecture: false, external: false } }));
    for (let i = 0; i < 400; i++) tick();
    expect(useStore.getState().approvals).toHaveLength(6);
  });

  it("leaves paused agents alone", () => {
    useStore.getState().togglePause("coder-7");
    for (let i = 0; i < 200; i++) tick();
    const a = useStore.getState().agents["coder-7"];
    expect(a.status).toBe("idle");
    expect(a.prs).toBe(8);
  });
});

describe("live mode", () => {
  it("starts empty and builds up from database rows", () => {
    useStore.setState(initialState(true));
    const row = { target_id: null, pr: null, payload: null };
    const { emit } = useStore.getState();
    emit(toEvent({ ...row, kind: "pr_opened", actor_id: "coder-1", body: "raised PR #12", pr: 12 }));
    emit(toEvent({ ...row, kind: "blocked", actor_id: "coder-2", target_id: "marcus", body: "blocked", payload: { approval: APPROVALS[0] } }));
    emit(toEvent({ ...row, kind: "task_done", actor_id: "unknown-9", body: "did something" }));
    const s = useStore.getState();
    expect(s.prsToday).toBe(1);
    expect(s.tasksDone).toBe(2);
    expect(s.agents["coder-2"].status).toBe("blocked");
    expect(pendingCount(s)).toBe(1);
    expect(s.feed).toHaveLength(3);
  });
});

describe("decisions", () => {
  it("unblocks an agent when approved, once", () => {
    const s = useStore.getState();
    s.decide("a1", "approved");
    s.decide("a1", "rejected");
    const after = useStore.getState();
    expect(after.agents["coder-9"].status).toBe("working");
    expect(after.approvals.find((a) => a.id === "a1")?.state).toBe("approved");
    expect(pendingCount(after)).toBe(2);
  });

  it("will not pause or reassign around a pending decision", () => {
    const s = useStore.getState();
    s.togglePause("coder-9");
    s.reassign("coder-9", "coder-1");
    s.reassign("coder-1", "coder-9");
    expect(useStore.getState().agents["coder-9"].status).toBe("blocked");
  });

  it("drops an agent's open decisions when it is removed", () => {
    useStore.getState().removeAgent("tester-2");
    const s = useStore.getState();
    expect(s.order).toHaveLength(28);
    expect(pendingCount(s)).toBe(2);
    for (let i = 0; i < 100; i++) tick();
  });
});

describe("undo", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const find = (id: string) => useStore.getState().approvals.find((a) => a.id === id)!;

  it("changes nothing until the window closes", () => {
    useStore.getState().hold(["a1"], "approved", "Fine");
    expect(pendingCount(useStore.getState())).toBe(2);
    vi.advanceTimersByTime(UNDO_MS - 1);
    expect(find("a1").state).toBe("pending");
    expect(useStore.getState().agents["coder-9"].status).toBe("blocked");
    vi.advanceTimersByTime(1);
    expect(find("a1")).toMatchObject({ state: "approved", holding: false });
    expect(find("a1").decisionNote).toBe("Fine");
    expect(useStore.getState().held).toHaveLength(0);
  });

  it("puts everything back when undone, including a bulk decision", () => {
    const before = useStore.getState().feed.length;
    useStore.getState().hold(["a1", "a2"], "rejected");
    expect(pendingCount(useStore.getState())).toBe(1);
    useStore.getState().undo(useStore.getState().held[0].id);
    vi.advanceTimersByTime(UNDO_MS * 2);
    expect(pendingCount(useStore.getState())).toBe(3);
    expect(useStore.getState().feed).toHaveLength(before);
  });

  it("can't decide the same change twice", () => {
    useStore.getState().hold(["a1"], "approved");
    useStore.getState().hold(["a1"], "rejected");
    expect(useStore.getState().held).toHaveLength(1);
    vi.advanceTimersByTime(UNDO_MS);
    expect(find("a1").state).toBe("approved");
  });
});

describe("names", () => {
  it("reach text that was written before the rename", () => {
    useStore.getState().rename("coder-5", "payments-coder");
    const s = useStore.getState();
    expect(s.feed.map((f) => fill(s, f.text))).toContain("asked payments-coder to refactor");
    s.rename("coder-5", "");
    expect(useStore.getState().agents["coder-5"].name).toBe("CodeAgent-5");
    expect(useStore.getState().renamed).toEqual({});
  });

  it("must be usable and unique", () => {
    const s = useStore.getState();
    for (const bad of ["", "   ", "codeagent-7", "Priya", "a".repeat(25), "it's"]) expect(nameProblem(s, bad, "coder-5")).toBeTruthy();
    expect(nameProblem(s, "CodeAgent-5", "coder-5")).toBeUndefined();
    s.rename("coder-5", "CodeAgent-7");
    expect(useStore.getState().agents["coder-5"].name).toBe("CodeAgent-5");
  });

  it("leaves no unfilled names after a long run", () => {
    for (let i = 0; i < 200; i++) tick();
    const s = useStore.getState();
    for (const x of [...s.feed, ...s.chat]) expect(fill(s, x.text)).not.toMatch(/@\{/);
  });
});

describe("time ranges", () => {
  it("cover their days, and 30 days is still 489 PRs", () => {
    expect(PILOT_PR_HISTORY).toHaveLength(60);
    expect(PILOT_COST_HISTORY.length + COST_HISTORY.length).toBe(89);
    const s = useStore.getState();
    const r = ([7, 30, 90] as const).map((d) => report(AGENTS, s.prsToday, s.messageCount, d));
    expect(r.map((x) => x.prs.length)).toEqual([7, 30, 90]);
    expect(r.map((x) => x.costPerPr.length)).toEqual([7, 30, 90]);
    expect(r[1].totalPrs).toBe(489);
    expect(r[0].totalPrs).toBeLessThan(489);
    expect(r[2].totalPrs).toBeGreaterThan(489);
    expect(new Set(r.map((x) => x.velocity))).toEqual(new Set([23]));
    expect(r.flatMap((x) => x.costPerPr).every((d) => d.value > 0)).toBe(true);
  });
});

describe("evidence", () => {
  const all = [...APPROVALS, ...DECIDED];

  it("is complete for every approval, with failures explained", () => {
    for (const a of all) {
      const e = a.evidence!;
      expect(e.checks.length, a.title).toBeGreaterThan(0);
      expect(e.review?.text && e.lead?.text, a.title).toBeTruthy();
      for (const c of e.checks) if (c.failed) expect(c.note, `${a.title}: ${c.name}`).toBeTruthy();
    }
    expect(all.filter((a) => a.evidence!.checks.some((c) => c.failed)).length).toBeGreaterThan(1);
    expect(all.filter((a) => disagree(a.evidence!)).map((a) => a.title)).toEqual(["Extend session lifetime to 30 days"]);
  });

  it("has nothing alarming on changes that can be approved in bulk", () => {
    const low = APPROVALS.filter((a) => a.risk === "low");
    expect(low.length).toBeGreaterThan(0);
    for (const { evidence: e } of low) {
      expect(e!.checks.every((c) => !c.failed)).toBe(true);
      expect(e!.review!.approve && e!.lead!.approve).toBe(true);
    }
  });

  it("names a real reviewer and lead from the same crew, seeded or simulated", () => {
    for (let i = 0; i < 20; i++) tick();
    const { approvals, agents } = useStore.getState();
    expect(approvals.length).toBeGreaterThan(6);
    for (const a of approvals) {
      const crew = agents[a.agentId].humanId;
      expect(agents[a.evidence!.review!.agentId!]).toMatchObject({ type: "reviewer", humanId: crew });
      expect(agents[a.evidence!.lead!.agentId!]).toMatchObject({ type: "lead", humanId: crew });
    }
  });

  it("borrows a reviewer from another crew, and leaves the opinion out if there are none", () => {
    const e = APPROVALS[0].evidence;
    const without = AGENTS.filter((a) => a.id !== "reviewer-2");
    expect(withAuthors(e, "tester-2", without)?.review?.agentId).toBe("reviewer-1");
    expect(withAuthors(e, "tester-2", AGENTS.filter((a) => a.type !== "reviewer"))?.review).toBeUndefined();
    expect(withAuthors(undefined, "tester-2", AGENTS)).toBeUndefined();
  });
});

describe("decided approvals", () => {
  it("record who, how long, and the note", () => {
    useStore.setState({ now: 100 });
    useStore.getState().decide("a1", "rejected", "Keep rotation on");
    const a = useStore.getState().approvals.find((x) => x.id === "a1")!;
    expect(a).toMatchObject({ resolvedBy: "priya", decisionNote: "Keep rotation on", resolvedAt: 100 });
    expect(a.resolvedAt! - a.createdAt).toBe(780);
    expect(a.notes).toHaveLength(0);
  });

  it("start with a few from other people that fit the agents' blocked counts", () => {
    const s = useStore.getState();
    const done = s.approvals.filter((a) => a.state !== "pending");
    expect(new Set(done.map((a) => a.resolvedBy))).toEqual(new Set(["marcus", "kenji", "amara"]));
    for (const a of s.approvals) {
      expect(a.resolvedAt ?? 0).toBeGreaterThanOrEqual(a.createdAt);
      expect(s.approvals.filter((x) => x.agentId === a.agentId).length).toBeLessThanOrEqual(s.agents[a.agentId].blockedToday);
    }
  });
});
