import type { PGlite } from "@electric-sql/pglite";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/approvals/[id]/route";
import { POST } from "@/app/api/v1/approvals/route";
import { databaseId } from "@/lib/server/approvals";
import * as database from "@/lib/server/db";
import { hashKey, newKey } from "@/lib/server/keys";
import { apply, FILE, inside, prepare, propose, sentence } from "../examples/real-agent/edit";
import { AgentDashError, AgentDashNetworkError, AgentDashRejectedError, AgentDashTimeoutError, checkpoint, type Change } from "../sdk/agentdash";
import { as, expire, freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

const change: Change = { title: "t", risk: "high", category: "code", reason: "r" };

describe("checkpoint() with the real API", () => {
  let pg: PGlite, db: database.Db, server: Server;
  const key = newKey();

  beforeAll(async () => {
    pg = await freshDatabase();
    db = testDb(pg);
    await as(pg, "service_role", "insert into api_keys (name, key_hash) values ('k', $1)", [hashKey(key)]);
    server = createServer(async (req, res) => {
      const parts: Buffer[] = [];
      for await (const p of req) parts.push(p as Buffer);
      const r = new Request(`http://x${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: parts.length ? Buffer.concat(parts) : undefined });
      const out = req.method === "POST" ? await POST(r) : await GET(r, { params: Promise.resolve({ id: req.url!.split("/").pop()! }) });
      res.writeHead(out.status, Object.fromEntries(out.headers)).end(await out.text());
    }).listen(0, "127.0.0.1");
    await new Promise((done) => server.once("listening", done));
  });
  afterAll(() => void server.close());
  beforeEach(() => {
    vi.spyOn(database, "getDb").mockImplementation(() => db);
    vi.stubEnv("AGENTDASH_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
    vi.stubEnv("AGENTDASH_API_KEY", key);
    vi.stubEnv("AGENTDASH_AGENT", "tester");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("resolves when approved", async () => {
    const got = await checkpoint(change, (id) => void db.decide(databaseId(id)!, "approved", "lead@example.com", "ok"));
    expect(got).toMatchObject({ approvedBy: "lead@example.com", note: "ok" });
  });
  it("throws when rejected", async () => {
    const e = await checkpoint(change, (id) => void db.decide(databaseId(id)!, "rejected", "lead@example.com", "no")).catch((x) => x);
    expect(e).toBeInstanceOf(AgentDashRejectedError);
    expect(e).toMatchObject({ decidedBy: "lead@example.com", note: "no" });
  });
  it("throws when it expires", async () => {
    await expect(checkpoint(change, (id) => void expire(pg, databaseId(id)!))).rejects.toBeInstanceOf(AgentDashTimeoutError);
  });
  it("throws for a bad key or a bad field", async () => {
    await expect(checkpoint({ ...change, risk: "x" as never })).rejects.toThrow(/risk must be/);
    vi.stubEnv("AGENTDASH_API_KEY", newKey());
    await expect(checkpoint(change)).rejects.toThrow(/API key/);
  });
});

describe("checkpoint() when things go wrong", () => {
  const answers = vi.fn();
  const reply = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  const pending = { approvalId: "apr_1", status: "pending", decision: null };

  /** Runs with a fake clock, so minutes pass at once. */
  async function run(c = change) {
    let result: unknown = "still waiting";
    checkpoint(c).then((v) => (result = v), (e) => (result = e));
    for (let i = 0; i < 400 && result === "still waiting"; i++) await vi.advanceTimersByTimeAsync(1000);
    return result;
  }
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", answers.mockReset());
    vi.stubEnv("AGENTDASH_URL", "https://dash.test");
    vi.stubEnv("AGENTDASH_API_KEY", "k");
    vi.stubEnv("AGENTDASH_AGENT", "tester");
    answers.mockResolvedValueOnce(reply(pending, 201));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("gives up at its own deadline if the server never says expired", async () => {
    answers.mockImplementation(async () => reply(pending));
    expect(await run({ ...change, timeoutSeconds: 60 })).toBeInstanceOf(AgentDashTimeoutError);
  });
  it("rides out a short outage", async () => {
    answers.mockRejectedValueOnce(new TypeError("down")).mockResolvedValueOnce(reply("", 502)).mockResolvedValueOnce(reply({ ...pending, status: "decided", decision: "approved", approvedBy: "a" }));
    expect(await run()).toMatchObject({ approvedBy: "a" });
  });
  it("throws after a long outage", async () => {
    answers.mockRejectedValue(new TypeError("down"));
    expect(await run()).toBeInstanceOf(AgentDashNetworkError);
    expect(answers.mock.calls.length).toBeLessThan(25);
  });
  it("doesn't ask twice when the first request fails", async () => {
    answers.mockReset().mockRejectedValue(new TypeError("down"));
    expect(await run()).toBeInstanceOf(AgentDashNetworkError);
    expect(answers).toHaveBeenCalledTimes(1);
  });
  it("never treats a strange answer as a yes", async () => {
    for (const odd of ["<html>ok</html>", "null", "true", {}, { ...pending, status: "approved" }, { ...pending, decision: "approved", status: "done" }, { ...pending, status: "decided" }, { approvalId: "apr_2", status: "decided", decision: "approved" }]) {
      answers.mockReset().mockResolvedValueOnce(reply(pending, 201)).mockImplementation(async () => reply(odd));
      expect(await run(), JSON.stringify(odd)).toBeInstanceOf(AgentDashError);
    }
  });
  it("won't send the key over plain http or without settings", async () => {
    for (const url of ["http://dash.test", "dash.test", "", "ftp://localhost"]) {
      vi.stubEnv("AGENTDASH_URL", url);
      await expect(checkpoint(change)).rejects.toBeInstanceOf(AgentDashError);
    }
    expect(answers).not.toHaveBeenCalled();
  });
});

describe("the example agent's edit", () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "agentdash-"));
    await prepare(root);
  });
  afterEach(() => rm(root, { recursive: true }));

  it("writes nothing until apply, then writes exactly what was shown", async () => {
    const p = await propose(root);
    expect(await readFile(join(root, FILE), "utf8")).toBe(p.before);
    expect(p.diff).toContain('-  "maxAgeDays": 7,\n+  "maxAgeDays": 30,');
    await apply(root, p);
    expect(await readFile(join(root, FILE), "utf8")).toBe(p.after);
    expect(await readdir(root)).toEqual([FILE]);
  });
  it("refuses if the file changed while waiting", async () => {
    const p = await propose(root);
    await writeFile(join(root, FILE), "someone else's work");
    await expect(apply(root, p)).rejects.toThrow(/changed while waiting/);
    expect(await readFile(join(root, FILE), "utf8")).toBe("someone else's work");
  });
  it("can't leave the sandbox", async () => {
    await mkdir(join(root, "in"));
    await symlink(tmpdir(), join(root, "out"));
    await symlink("/etc/hosts", join(root, "link.json"));
    for (const bad of ["../x", "/etc/hosts", ".", "out/x", "link.json", "in/../../x"]) await expect(inside(root, bad), bad).rejects.toThrow();
    await expect(inside(root, "in/ok.json")).resolves.toContain("ok.json");
  });
  it("ends a note with one full stop", () => {
    expect(["Too long", "Too long.", "Too long. ", "Why?", "No!", 'He said "no."'].map(sentence)).toEqual(["Too long.", "Too long.", "Too long.", "Why?", "No!", 'He said "no."']);
  });
  it("stops with an error when AgentDash can't be reached", async () => {
    const out = await new Promise<{ code: unknown; text: string }>((done) =>
      execFile("node", ["examples/real-agent/agent.ts"], { env: { ...process.env, AGENTDASH_URL: "http://127.0.0.1:9", AGENTDASH_API_KEY: "k", AGENTDASH_AGENT: "a" } }, (e, a, b) => done({ code: e?.code, text: a + b })));
    expect(out.code).toBe(1);
    expect(out.text).toContain("Couldn't reach AgentDash. I left the file alone.");
  });
});
