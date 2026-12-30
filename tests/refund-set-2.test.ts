import { expect, it } from "vitest";
import first from "../evals/refunds/cases.json";
import practice from "../evals/refunds/practice.json";
import file from "../evals/refunds/set-2/cases.json";
import { lockedCases } from "../evals/refunds/lock";
import type { Case } from "../evals/refunds/world";

/*
 * The expected answers were checked against the rules before they were locked, in 3b6733e. That check is gone on
 * purpose: running the new rules on these cases while building the fixes would have been a peek at the results.
 */
const cases = file.cases as Case[];

it("the approved cases haven't changed", async () => {
  expect((await lockedCases("set-2")).cases.slice(0, 35)).toEqual(cases);
});

it("set 2 has 40 cases, five of them the reviewer's, and no message seen before", async () => {
  const all = (await lockedCases("set-2")).cases;
  expect(all.slice(35).map((c) => c.id)).toEqual(file.openSlots);
  expect(new Set(all.map((c) => c.id)).size).toBe(40);
  const messages = [...first.cases, ...practice.messages, ...all].map((c) => c.message);
  expect(new Set(messages).size).toBe(messages.length);
});
