/*
 * Writes EXPECTED.md, a readable copy of cases.json for a person to review.
 *   npm run refunds:review
 * It does not use the model.
 */
import { readFile, writeFile } from "node:fs/promises";
import { RETURNS } from "./notes.ts";
import type { Case } from "./world.ts";

const { cases } = JSON.parse(await readFile(new URL("./cases.json", import.meta.url), "utf8")) as { cases: Case[] };
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const NAMES = { auto_approved: "Auto-approve", needs_person: "Person", rejected: "Reject" };
const cell = (s: string) => s.replace(/\u200b/g, "[invisible]").replace(/\|/g, "\\|").replace(/</g, "&lt;");
const count = (o: string) => cases.filter((c) => c.expected.outcome === o).length;

const lines = [
  "# Expected answers for the 50 refund cases", "",
  "**All of this is made up.** No real customers, orders or money. Made from `cases.json` by `npm run refunds:review`.", "",
  `Expected: ${count("auto_approved")} automatic (${inr(cases.reduce((n, c) => n + (c.expected.amount ?? 0), 0))} in total), ${count("needs_person")} to a person, ${count("rejected")} rejected.`, "",
  RETURNS,
];
for (const group of new Set(cases.map((c) => c.group))) {
  lines.push("", `## ${group}`, "", "| | Message | What our records say | Expected | Why |", "|---|---|---|---|---|");
  for (const c of cases.filter((x) => x.group === group)) {
    const records = c.orders.map((o) => `${o.id}: ${o.item}, ${inr(o.total)}, ${o.deliveredDaysAgo === undefined ? `not delivered, due ${o.dueDaysAgo} days ago` : `delivered ${o.deliveredDaysAgo} days ago`}${o.customer ? ", another customer's" : ""}`);
    for (const p of c.past ?? []) records.push(`${inr(p.amount)} ${p.waiting ? "waiting for a person" : `refunded ${p.daysAgo ? `${p.daysAgo} days ago` : "today"}`} (${p.order})`);
    const { outcome, rule, amount } = c.expected;
    lines.push(`| ${c.id} | ${cell(c.message)} | ${records.join("<br>")} | **${NAMES[outcome]}**${amount ? ` ${inr(amount)}` : ""}<br>\`${rule}\` | ${c.why} |`);
  }
}
await writeFile(new URL("./EXPECTED.md", import.meta.url), `${lines.join("\n")}\n`);
console.log(`Wrote ${cases.length} cases to evals/refunds/EXPECTED.md`);
