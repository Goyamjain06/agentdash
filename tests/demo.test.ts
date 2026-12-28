import { beforeEach, describe, expect, it } from "vitest";
import { APPROVALS } from "@/lib/content";
import { layout } from "@/lib/layout";
import { AGENTS, HUMANS, PR_HISTORY } from "@/lib/seed";
import { resetSimulator, tick } from "@/lib/simulator";
import { toEvent } from "@/lib/supabase";
import { activeCount, initialState, pendingCount, useStore } from "@/lib/store";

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
    for (const portrait of [false, true]) {
      const pts = Object.values(layout(HUMANS, AGENTS, portrait));
      expect(pts).toHaveLength(34);
      pts.forEach((p, i) => pts.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(55)));
    }
  });
});

describe("simulator", () => {
  it("stays healthy over ten minutes", () => {
    for (let i = 0; i < 600; i++) tick();
    const s = useStore.getState();
    expect(s.prsToday).toBeGreaterThan(60);
    expect(activeCount(s)).toBeGreaterThan(18);
    expect(pendingCount(s)).toBeLessThanOrEqual(5);
    const blocked = Object.values(s.agents).filter((a) => a.status === "blocked").map((a) => a.id).sort();
    expect(blocked).toEqual(s.approvals.filter((a) => a.state === "pending").map((a) => a.agentId).sort());
    expect(new Set(s.prs.map((p) => p.num)).size).toBe(s.prs.length);
  });

  it("raises nothing from a category that is turned off", () => {
    useStore.getState().setSettings((x) => ({ ...x, triggers: { code: false, security: false, architecture: false, external: false } }));
    for (let i = 0; i < 400; i++) tick();
    expect(useStore.getState().approvals).toHaveLength(3);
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
