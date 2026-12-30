import type { PGlite } from "@electric-sql/pglite";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import type { Facts } from "@/lib/refunds/rules";
import { worstPayout } from "../evals/refunds/at-risk";
import { lockedCases } from "../evals/refunds/lock";
import { setUp, ticketFor } from "../evals/refunds/world";
import { freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

let pg: PGlite;
beforeAll(async () => void (pg = await freshDatabase()));

it("the first report hasn't changed", () => {
  const sha256 = createHash("sha256").update(readFileSync("evals/refunds/REPORT.md")).digest("hex");
  expect(sha256).toBe("ebf44126136ec1907ccfa6b13be3a711fc40f751499ce084f4b5a6f5a0cedf91");
});

it("the approved cases haven't changed, and T02, T06 and P08 no longer pay whatever the model says", async () => {
  const { cases } = await lockedCases();
  const risk: Record<string, number> = {};
  for (const c of cases) {
    await setUp(pg, c);
    risk[c.id] = (await worstPayout(c, async (id) => (await testDb(pg).refunds("refund_facts", { p_ticket: ticketFor(c), p_order: id })) as Facts | null)).rupees;
  }
  expect(risk).toMatchObject({ T02: 0, T06: 0, P08: 0, T01: 0, P02: 0, T10: 0 });
  console.log("A misreading could pay out:", JSON.stringify(Object.fromEntries(Object.entries(risk).filter(([, r]) => r))));
});
