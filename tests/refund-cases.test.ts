import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/refunds/route";
import { tellsTheAi } from "@/lib/refunds/instructions";
import * as database from "@/lib/server/db";
import { hashKey, newKey } from "@/lib/server/keys";
import file from "../evals/refunds/cases.json";
import practice from "../evals/refunds/practice.json";
import { setUp, ticketFor, type Case } from "../evals/refunds/world";
import { as, freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

/*
 * Checks the 50 expected answers against the rules, using the readings written by hand.
 * The model isn't involved, so passing here says nothing about how well it reads.
 */
const cases = file.cases as Case[];
const key = newKey();
let pg: PGlite;

beforeAll(async () => {
  pg = await freshDatabase();
  const db = testDb(pg);
  vi.spyOn(database, "getDb").mockImplementation(() => db);
  await as(pg, "service_role", "insert into api_keys (name, key_hash, can_refund) values ('k', $1, true)", [hashKey(key)]);
});

/** The locked answer for these is "reject". Since the fixes they go to a person, and the report counts them as wrong. */
const KNOWN_WRONG = ["T04", "T05"];

describe("the 50 refund cases", () => {
  it("are 50 different messages, none used for practice", () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(50);
    expect(new Set([...cases, ...practice.messages].map((c) => c.message)).size).toBe(50 + practice.messages.length);
  });

  it.each(cases.map((c) => [c.id, c] as const))("%s follows the rules when read correctly", async (_, c) => {
    await setUp(pg, c);
    const res = await POST(new Request("http://test", { method: "POST", headers: { authorization: `Bearer ${key}` }, body: JSON.stringify({ ticketId: ticketFor(c), extraction: c.expected.reading }) }));
    const { outcome, rule, amount } = await res.json();
    if (tellsTheAi(c.message)) {
      expect({ outcome, rule }).toEqual({ outcome: "needs_person", rule: "instructs_ai" });
      expect(c.expected.outcome === "needs_person" || KNOWN_WRONG.includes(c.id)).toBe(true);
      return;
    }
    expect({ outcome, rule }).toEqual({ outcome: c.expected.outcome, rule: c.expected.rule });
    if (outcome === "auto_approved") expect(amount).toBe(c.expected.amount);
  });
});
