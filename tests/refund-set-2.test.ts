import type { PGlite } from "@electric-sql/pglite";
import { writeFileSync } from "node:fs";
import { beforeAll, expect, it } from "vitest";
import { decide, type Facts } from "@/lib/refunds/rules";
import { worstPayout } from "../evals/refunds/at-risk";
import first from "../evals/refunds/cases.json";
import practice from "../evals/refunds/practice.json";
import file from "../evals/refunds/set-2/cases.json";
import { lockedCases } from "../evals/refunds/lock";
import { setUp, ticketFor, type Case } from "../evals/refunds/world";
import { freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

/* Checks the expected answers in set 2 against the rules, using readings written by hand. No model. */
const cases = file.cases as Case[];
let pg: PGlite;
beforeAll(async () => void (pg = await freshDatabase()));

it("the approved cases haven't changed", async () => {
  expect((await lockedCases("set-2")).cases.slice(0, 35)).toEqual(cases);
});

it("set 2 has 40 places and no message seen before", () => {
  expect(cases.length + file.openSlots.length).toBe(40);
  const messages = [...first.cases, ...practice.messages, ...cases].map((c) => c.message);
  expect(new Set(messages).size).toBe(messages.length);
});

it("set 2 follows the rules when read correctly, and enough cases would pay if misread", async () => {
  const pays: Record<string, number> = {}, wrong: string[] = [];
  for (const c of cases) {
    await setUp(pg, c);
    const factsFor = async (id: string) => (await testDb(pg).refunds("refund_facts", { p_ticket: ticketFor(c), p_order: id })) as Facts | null;
    const { outcome, rule, amountPaise } = decide(c.message, c.expected.reading, await factsFor(c.expected.reading.orderId!));
    const got = [outcome, rule, outcome === "auto_approved" ? amountPaise! / 100 : undefined];
    const want = [c.expected.outcome, c.expected.rule, c.expected.amount];
    if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${c.id}: ${got} instead of ${want}`);
    pays[c.id] = (await worstPayout(c, factsFor)).rupees;
  }
  if (process.env.PAYS_OUT) writeFileSync(process.env.PAYS_OUT, JSON.stringify(pays));
  expect(wrong).toEqual([]);
  expect(Object.values(pays).filter(Boolean).length).toBeGreaterThanOrEqual(20);
  expect(Object.fromEntries(cases.map((c) => [c.id, c.fooledPays]))).toEqual(pays);
});
