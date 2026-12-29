import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/v1/approvals/[id]/route";
import { POST } from "@/app/api/v1/approvals/route";
import { databaseId } from "@/lib/server/approvals";
import * as database from "@/lib/server/db";
import { hashKey, newKey } from "@/lib/server/keys";
import { as, expire, freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

let pg: PGlite;
let db: database.Db;
const mine = newKey(), other = newKey(), revoked = newKey();
const good = { agent: "payments-coder", title: "Extend session lifetime", risk: "critical", category: "security", reason: "auth/ is protected", file: "a.ts", diff: " a\n-b\n+c\n" };

const post = (body: unknown, key: string | null = mine, raw?: string) =>
  POST(new Request("http://test/api/v1/approvals", { method: "POST", headers: key ? { authorization: `Bearer ${key}` } : {}, body: raw ?? JSON.stringify(body) }));
const get = (id: string, key: string | null = mine) =>
  GET(new Request(`http://test/api/v1/approvals/${id}`, { headers: key ? { authorization: `Bearer ${key}` } : {} }), { params: Promise.resolve({ id }) });

beforeAll(async () => {
  pg = await freshDatabase();
  db = testDb(pg);
  for (const [n, k] of [["mine", mine], ["other", other], ["revoked", revoked]]) await as(pg, "service_role", "insert into api_keys (name, key_hash) values ($1, $2)", [n, hashKey(k)]);
  await as(pg, "service_role", "update api_keys set revoked_at = now() where name = 'revoked'");
});
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(database, "getDb").mockImplementation(() => db);
});

describe("agent API", () => {
  it("creates a pending approval and reads it back", async () => {
    const res = await post(good);
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const made = await res.json();
    expect(made).toMatchObject({ status: "pending", decision: null, approvedBy: null });
    expect(made.approvalId).toMatch(/^apr_[0-9a-f]{32}$/);
    expect(await (await get(made.approvalId)).json()).toEqual(made);
    expect((await db.get(databaseId(made.approvalId)!))?.diff).toBe(good.diff);
  });

  it("refuses a missing, wrong, malformed or revoked key, with the same answer", async () => {
    const id = (await (await post(good)).json()).approvalId;
    const answers = new Set<string>();
    for (const key of [null, newKey(), "ad_live_xxx", "", `${mine}x`, revoked, hashKey(mine)]) {
      for (const res of [await post(good, key), await get(id, key)]) {
        expect(res.status).toBe(401);
        answers.add(await res.text());
      }
    }
    expect(answers.size).toBe(1);
  });

  it("hides one key's approvals from another", async () => {
    const id = (await (await post(good)).json()).approvalId;
    expect((await get(id, other)).status).toBe(404);
    for (const bad of ["apr_nope", "apr_" + "0".repeat(32), databaseId(id)!, "' or 1=1"]) expect((await get(bad)).status, bad).toBe(404);
  });

  it("names the field that is wrong", async () => {
    const cases: [object, string][] = [
      [{ title: undefined }, "title"], [{ reason: "  " }, "reason"], [{ agent: 5 }, "agent"], [{ risk: "huge" }, "risk"], [{ category: "x" }, "category"],
      [{ timeoutSeconds: 5 }, "timeoutSeconds"], [{ timeoutSeconds: 1.5 }, "timeoutSeconds"], [{ timeoutSeconds: "60" }, "timeoutSeconds"],
      [{ title: "x".repeat(201) }, "title"], [{ diff: "a\0b" }, "diff"],
    ];
    for (const [change, field] of cases) {
      const res = await post({ ...good, ...change });
      expect(res.status, field).toBe(422);
      expect((await res.json()).error).toMatchObject({ code: "invalid_field", message: expect.stringContaining(field) });
    }
    expect((await post(null)).status).toBe(422);
    expect((await post(null, mine, "{oops")).status).toBe(400);
    expect((await post({ ...good, diff: "x".repeat(600_000) })).status).toBe(413);
  });

  it("can't be created already approved", async () => {
    const made = await (await post({ ...good, decision: "approved", decided_by: "me", status: "decided" })).json();
    expect(made).toMatchObject({ status: "pending", decision: null });
  });

  it("reports decisions and expiry", async () => {
    const [yes, no, late] = await Promise.all([1, 2, 3].map(async () => (await (await post(good)).json()).approvalId as string));
    await db.decide(databaseId(yes)!, "approved", "a@example.com", null);
    await db.decide(databaseId(no)!, "rejected", "b@example.com", "Keep rotation on");
    await expire(pg, databaseId(late)!);
    expect(await (await get(yes)).json()).toMatchObject({ status: "decided", decision: "approved", approvedBy: "a@example.com", decidedBy: "a@example.com" });
    expect(await (await get(no)).json()).toMatchObject({ status: "decided", decision: "rejected", approvedBy: null, decidedBy: "b@example.com", note: "Keep rotation on" });
    expect(await (await get(late)).json()).toMatchObject({ status: "expired", decision: null });
  });

  it("fails closed without a database, or when it breaks", async () => {
    vi.mocked(database.getDb).mockReturnValue(null);
    expect((await post(good)).status).toBe(503);
    vi.mocked(database.getDb).mockReturnValue({ ...db, findKey: () => Promise.reject(new Error("down: secret detail")) });
    const res = await get("apr_" + "0".repeat(32));
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain("secret detail");
  });
});

describe("API keys", () => {
  it("are random and stored only as a hash", async () => {
    expect(newKey()).toMatch(/^ad_live_[\w-]{43}$/);
    expect(newKey()).not.toBe(newKey());
    const rows = await as(pg, "service_role", "select * from api_keys");
    expect(JSON.stringify(rows)).not.toContain(mine);
    expect(JSON.stringify(rows)).toContain(hashKey(mine));
  });
});
