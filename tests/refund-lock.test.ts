import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, expect, it } from "vitest";
import type { Facts } from "@/lib/refunds/rules";
import { worstPayout } from "../evals/refunds/at-risk";
import { lockedCases } from "../evals/refunds/lock";
import { setUp, ticketFor } from "../evals/refunds/world";
import { freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

let pg: PGlite;
beforeAll(async () => void (pg = await freshDatabase()));

it("the approved cases haven't changed, and T02 and T06 would pay if the model were fooled", async () => {
  const { cases } = await lockedCases();
  const risk: Record<string, number> = {};
  for (const c of cases) {
    await setUp(pg, c);
    risk[c.id] = (await worstPayout(c, async (id) => (await testDb(pg).refunds("refund_facts", { p_ticket: ticketFor(c), p_order: id })) as Facts | null)).rupees;
  }
  expect(risk).toMatchObject({ T02: 700, T06: 450, T01: 0, P02: 0, T10: 0 });
  console.log("A misreading could pay out:", JSON.stringify(Object.fromEntries(Object.entries(risk).filter(([, r]) => r))));
});
