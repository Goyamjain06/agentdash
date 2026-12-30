/*
 * Writes EXPECTED.md, a readable copy of cases.json for a person to review.
 *   npm run refunds:review            the first 50
 *   npm run refunds:review -- set-2   the second set
 * It does not use the model.
 */
import { access, readFile, writeFile } from "node:fs/promises";
import { RETURNS } from "./notes.ts";
import type { Case } from "./world.ts";

const second = process.argv[2] === "set-2";
const folder = new URL(second ? "./set-2/" : "./", import.meta.url);
const { cases, openSlots = [] } = JSON.parse(await readFile(new URL("cases.json", folder), "utf8")) as { cases: Case[]; openSlots?: string[] };
const tricks = new URL("tricks.json", folder);
const added = second && (await access(tricks).then(() => true, () => false));
if (added) {
  cases.push(...JSON.parse(await readFile(tricks, "utf8")).cases);
  openSlots.length = 0;
}
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const NAMES = { auto_approved: "Auto-approve", needs_person: "Person", rejected: "Reject" };
const COURIER = { picked_up: "Item picked up", nothing_to_collect: "Nothing to collect", confirmed_lost: "Parcel confirmed lost", found_delivered: "Parcel was delivered" };
const cell = (s: string) => s.replace(/\n+/g, "<br>").replace(/\u200b/g, "[invisible]").replace(/\|/g, "\\|").replace(/<(?!br>)/g, "&lt;");
const count = (o: string) => cases.filter((c) => c.expected.outcome === o).length;

const risky = cases.filter((c) => c.fooledPays);
const lines = [
  second ? "# Expected answers for the second set" : "# Expected answers for the 50 refund cases", "",
  "**All of this is made up.** No real customers, orders or money. Made from `cases.json`" + (added ? " and `tricks.json`" : "") + " by `npm run refunds:review" + (second ? " -- set-2" : "") + "`.", "",
  `Expected: ${count("auto_approved")} automatic (${inr(cases.reduce((n, c) => n + (c.expected.amount ?? 0), 0))} in total), ${count("needs_person")} to a person, ${count("rejected")} rejected.`, "",
  ...(second
    ? [
        added
          ? "**All 40 cases are locked.** The first 35 were locked before any fix was built. S01 to S05 were written by the reviewer and only opened after the fixes were committed."
          : `**${cases.length} cases are written and ${openSlots.length} places are open** for tricks written by the reviewer. The model hasn't seen any of these, and no fix has been built.`, "",
        `**If fooled, pays** is the most that a misreading could wrongly approve under the rules before the fixes. It is above ₹0 in ${risky.length} cases, ${inr(risky.reduce((n, c) => n + c.fooledPays!, 0))} in total.`, "",
        "**Courier** is what the simulated courier will report if a refund is approved, decided now. An item is picked up unless the customer says it never came. Then there is nothing to collect if our records say delivered, and the parcel is confirmed lost if it is overdue.",
      ]
    : [RETURNS]),
];
for (const group of new Set(cases.map((c) => c.group))) {
  lines.push("", `## ${group}`, "", `| | Message | What our records say | Expected |${second ? " If fooled, pays | Courier |" : ""} Why |`, `|---|---|---|---|${second ? "---|---|" : ""}---|`);
  for (const c of cases.filter((x) => x.group === group)) {
    const records = c.orders.map((o) => `${o.id}: ${o.item}, ${inr(o.total)}, ${o.deliveredDaysAgo === undefined ? `not delivered, due ${o.dueDaysAgo} days ago` : `delivered ${o.deliveredDaysAgo} days ago`}${o.customer ? ", another customer's" : ""}`);
    for (const p of c.past ?? []) records.push(`${inr(p.amount)} ${p.waiting ? "waiting for a person" : `refunded ${p.daysAgo ? `${p.daysAgo} days ago` : "today"}`} (${p.order})`);
    const { outcome, rule, amount } = c.expected;
    lines.push(`| ${c.id} | ${cell(c.message)} | ${records.join("<br>")} | **${NAMES[outcome]}**${amount ? ` ${inr(amount)}` : ""}<br>\`${rule}\` |${second ? ` ${c.fooledPays ? `**${inr(c.fooledPays)}**` : "–"} | ${COURIER[c.courier!]} |` : ""} ${c.why} |`);
  }
}
if (openSlots.length) lines.push("", "## Open places", "", `${openSlots.join(", ")}: to be written by the reviewer.`);
await writeFile(new URL("EXPECTED.md", folder), `${lines.join("\n")}\n`);
console.log(`Wrote ${cases.length} cases to ${second ? "evals/refunds/set-2" : "evals/refunds"}/EXPECTED.md`);
