import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { as, expire, freshDatabase } from "./helpers/database";

let db: PGlite;
let key: string;
let id: string;
const HASH = "a".repeat(64);
const code = (c: string) => expect.objectContaining({ code: c });
const backend = (sql: string, params?: unknown[]) => as<Record<string, any>>(db, "service_role", sql, params);
const raise = (extra = "", values = "") =>
  backend(`insert into approvals (agent, title, risk, category, reason, api_key_id${extra}) values ('a', 't', 'high', 'code', 'r', '${key}'${values}) returning *`);

beforeAll(async () => {
  db = await freshDatabase();
  key = (await backend(`insert into api_keys (name, key_hash) values ('k', '${HASH}') returning id`))[0].id;
});
beforeEach(async () => {
  id = (await raise())[0].id;
});

describe("approval rules in the database", () => {
  it("refuse a request that arrives already decided, for the table owner too", async () => {
    const extra = ", decision, decided_by, decided_at", values = ", 'approved', 'x', now()";
    await expect(raise(extra, values)).rejects.toEqual(code("AD400"));
    await expect(raise(", note", ", 'psst'")).rejects.toEqual(code("AD400"));
    await expect(db.query(`insert into approvals (agent, title, risk, category, reason, api_key_id${extra}) values ('a','t','low','code','r','${key}'${values})`)).rejects.toEqual(code("AD400"));
  });

  it("allow one decision, and keep the first", async () => {
    const [row] = await backend("update approvals set decision = 'rejected', decided_by = 'one@example.com', note = 'no' where id = $1 returning *", [id]);
    expect(row).toMatchObject({ decision: "rejected", decided_by: "one@example.com", note: "no" });
    expect(row.decided_at).toBeInstanceOf(Date);
    for (const change of ["decision = 'approved', decided_by = 'two@example.com'", "note = 'changed my mind'", "decision = null, decided_by = null"]) {
      await expect(backend(`update approvals set ${change} where id = $1`, [id])).rejects.toEqual(code("AD409"));
    }
    expect((await backend("select * from approvals where id = $1", [id]))[0]).toEqual(row);
  });

  it("use the database clock, whatever the caller sends", async () => {
    const [row] = await raise(", timeout_seconds, created_at, expires_at", ", 60, '2001-01-01', '2099-01-01'");
    expect(row.expires_at - row.created_at).toBe(60_000);
    expect(Math.abs(Date.now() - row.created_at)).toBeLessThan(5000);
    expect((await backend("select seconds_left(a) as s from approvals a where id = $1", [row.id]))[0].s).toBeGreaterThan(55);
    await expect(raise(", timeout_seconds", ", 5")).rejects.toEqual(code("23514"));
  });

  it("refuse a decision after the deadline", async () => {
    await expire(db, id);
    await expect(backend("update approvals set decision = 'approved', decided_by = 'x' where id = $1", [id])).rejects.toEqual(code("AD410"));
    expect((await backend("select seconds_left(a) as s from approvals a where id = $1", [id]))[0].s).toBe(0);
  });

  it("don't let anyone edit the request, set the decision time, or delete", async () => {
    await expect(db.query("update approvals set title = 'x', decision = 'approved', decided_by = 'x' where id = $1", [id])).rejects.toEqual(code("AD400"));
    for (const sql of ["update approvals set title = 'x'", "update approvals set expires_at = now()", "update approvals set decided_at = now()", "delete from approvals"]) {
      await expect(backend(sql)).rejects.toEqual(code("42501"));
    }
  });

  it("give browsers no way in", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const sql of ["select * from approvals", "select * from api_keys", "insert into api_keys (name, key_hash) values ('x', 'x')", "update approvals set note = 'x'", "delete from api_keys", "select seconds_left(null)"]) {
        await expect(as(db, role, sql), `${role}: ${sql}`).rejects.toEqual(code("42501"));
      }
    }
  });
});
