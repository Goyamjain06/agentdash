import type { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as decideRoute } from "@/app/api/live/approvals/[id]/route";
import { GET as listRoute } from "@/app/api/live/approvals/route";
import { POST as signIn } from "@/app/api/live/session/route";
import { diffLines } from "@/lib/live";
import { publicId, type ApprovalInput } from "@/lib/server/approvals";
import * as authModule from "@/lib/server/auth-client";
import * as database from "@/lib/server/db";
import { as, expire, freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

let pg: PGlite;
let db: database.Db;
let keyId: string;
let user: { email: string; email_confirmed_at: string | null } | null;
const signInWithPassword = vi.fn();
const input: ApprovalInput = { agent: "a", title: "t", risk: "low", category: "code", reason: "r", file: null, diff: null, timeout_seconds: 60 };
const lead = { email: "Lead@Example.com", email_confirmed_at: "2026-01-01" };

const send = (path: string, body: unknown, origin: string | null = "http://dash.test") =>
  new Request(`http://dash.test${path}`, { method: "POST", headers: { host: "dash.test", ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });
const decide = (id: string, body: unknown, origin?: string | null) => decideRoute(send(`/api/live/approvals/${id}`, body, origin), { params: Promise.resolve({ id }) });

beforeAll(async () => {
  pg = await freshDatabase();
  db = testDb(pg);
  keyId = (await as<{ id: string }>(pg, "service_role", "insert into api_keys (name, key_hash) values ('laptop', $1) returning id", ["b".repeat(64)]))[0].id;
});
let id: string, raw: string;
beforeEach(async () => {
  vi.restoreAllMocks();
  signInWithPassword.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv("APPROVER_EMAILS", "lead@example.com, second@example.com");
  user = lead;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(database, "getDb").mockImplementation(() => db);
  vi.spyOn(authModule, "authClient").mockImplementation(async () => ({ getUser: async () => ({ data: { user }, error: null }), signInWithPassword }) as never);
  raw = (await db.create(keyId, input)).id;
  id = publicId(raw);
});
afterEach(() => vi.unstubAllEnvs());

describe("deciding on /live", () => {
  it("approves, and takes the name from the session, not the request", async () => {
    const res = await decide(id, { decision: "approved", note: " ok ", decided_by: "someone@else.com", email: "x" });
    expect(res.status).toBe(200);
    expect(await db.get(raw)).toMatchObject({ decision: "approved", decided_by: "Lead@Example.com", note: "ok", decided_at: expect.any(String) });
  });

  it("rejects without a note", async () => {
    expect((await decide(id, { decision: "rejected" })).status).toBe(200);
    expect(await db.get(raw)).toMatchObject({ decision: "rejected", note: null });
  });

  it("refuses a second decision and says who made the first", async () => {
    await decide(id, { decision: "rejected" });
    user = { ...lead, email: "second@example.com" };
    const res = await decide(id, { decision: "approved" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatchObject({ code: "decided", message: expect.stringContaining("Already rejected by Lead@Example.com") });
    expect((await db.get(raw))?.decision).toBe("rejected");
  });

  it("lets exactly one of several decisions at once win", async () => {
    const all = await Promise.all(Array.from({ length: 6 }, (_, i) => decide(id, { decision: i % 2 ? "approved" : "rejected" })));
    expect(all.map((r) => r.status).sort()).toEqual([200, 409, 409, 409, 409, 409]);
  });

  it("refuses an expired request", async () => {
    await expire(pg, raw);
    const res = await decide(id, { decision: "approved" });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("expired");
    expect((await db.get(raw))?.decision).toBeNull();
  });

  it("refuses anyone who isn't an approver, for reading and deciding", async () => {
    const people: [typeof user, number][] = [[null, 401], [{ email: "stranger@example.com", email_confirmed_at: "2026-01-01" }, 403], [{ ...lead, email_confirmed_at: null }, 401]];
    for (const [who, status] of people) {
      user = who;
      expect((await listRoute()).status).toBe(status);
      expect((await decide(id, { decision: "approved" })).status).toBe(status);
    }
    // Taken off the list while signed in.
    user = lead;
    for (const list of ["second@example.com", "", " , "]) {
      vi.stubEnv("APPROVER_EMAILS", list);
      expect((await decide(id, { decision: "approved" })).status).toBe(403);
    }
    expect((await db.get(raw))?.decision).toBeNull();
  });

  it("refuses requests sent from other sites", async () => {
    for (const origin of [null, "http://evil.test", "null", "http://dash.test.evil.test"]) expect((await decide(id, { decision: "approved" }, origin)).status).toBe(403);
    expect((await db.get(raw))?.decision).toBeNull();
  });

  it("refuses anything that isn't a clear decision", async () => {
    for (const body of [{}, null, { decision: "yes" }, { decision: true }, { decision: "approved", note: 5 }, { decision: "approved", note: "x".repeat(1001) }]) expect((await decide(id, body)).status).toBe(422);
    expect((await decide("apr_" + "0".repeat(32), { decision: "approved" })).status).toBe(404);
  });

  it("lists what is waiting apart from what is finished", async () => {
    const late = (await db.create(keyId, input)).id;
    await expire(pg, late);
    const body = await (await listRoute()).json();
    expect(body.waiting.map((a: { id: string }) => a.id)).toContain(id);
    expect(body.waiting[0]).toMatchObject({ keyName: "laptop", status: "pending" });
    expect(body.done.find((a: { id: string }) => a.id === publicId(late))).toMatchObject({ status: "expired" });
    expect(JSON.stringify(body)).not.toContain("b".repeat(64));
  });
});

describe("signing in", () => {
  it("gives one answer for a wrong password and an email that isn't on the list", async () => {
    signInWithPassword.mockResolvedValue({ error: { status: 400 } });
    const a = await signIn(send("/api/live/session", { email: "lead@example.com", password: "nope" }));
    const b = await signIn(send("/api/live/session", { email: "stranger@example.com", password: "nope" }));
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(await a.text()).toBe(await b.text());
    expect(signInWithPassword).toHaveBeenCalledTimes(1);
    expect((await signIn(send("/api/live/session", { email: "lead@example.com", password: "x" }, "http://evil.test"))).status).toBe(403);
  });
});

it("shows every line of a diff", () => {
  expect(diffLines("--- a\n+++ b\n@@ -1 +1 @@\n same\n-old\n+new\n\\ No newline\n").map((l) => `${l.kind}:${l.text}`)).toEqual([
    "ctx:--- a", "ctx:+++ b", "ctx:@@ -1 +1 @@", "ctx:same", "del:old", "add:new", "ctx:\\ No newline",
  ]);
});
