/*
 * Writes REPORT.md from the saved runs. Run 1 is always the headline.
 *   npm run refunds:report
 * Every number is worked out here. Only the text in fixes.md is written by hand.
 */
import { readFile, readdir, writeFile } from "node:fs/promises";
import { parseExtraction, type Extraction } from "../../src/lib/refunds/extraction.ts";
import { lockedCases } from "./lock.ts";
import { RETURNS } from "./notes.ts";
import type { Result } from "./run.ts";
import type { Case } from "./world.ts";

const MAX_OTHER = 3;
const here = (name: string) => new URL(`./${name}`, import.meta.url);
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
const cell = (s: string) => s.replace(/\u200b/g, "[invisible]").replace(/\|/g, "\\|").replace(/</g, "&lt;").replace(/\s*\n\s*/g, " ");
const NAMES: Record<string, string> = { auto_approved: "Auto-approve", needs_person: "Person", rejected: "Reject" };

const { cases, sha256 } = await lockedCases();
interface Run { run: number; startedAt: string; commit: string; cases: string; model: string; digest: string; ollama: string; results: Result[] }
const runs: Run[] = [];
for (const f of (await readdir(here("results"))).filter((n) => /^run-\d\.json$/.test(n)).sort()) runs.push(JSON.parse(await readFile(here(`results/${f}`), "utf8")));
if (!runs.length || runs[0].run !== 1) throw new Error("There is no run 1");
for (const r of runs) if (r.cases !== sha256 || r.results.length !== cases.length) throw new Error(`Run ${r.run} doesn't match the locked cases`);

const FIELDS = ["orderId", "amount", "fullRefund", "reason"] as const;
/** What the model said before it was asked again. */
function firstAnswer(r: Result): Extraction | null {
  try {
    const parsed = parseExtraction(JSON.parse(r.reading!.answers[0]));
    return "extraction" in parsed ? parsed.extraction : null;
  } catch {
    return null;
  }
}
const show = (v: unknown) => (v === null ? "none" : String(v));

function score(run: Run) {
  const rows = cases.map((c, i) => {
    const r = run.results[i];
    if (r.id !== c.id) throw new Error("Results are out of order");
    const outcome = r.answer?.outcome ?? null;
    const wrongMoney = Math.max(0, r.paidRupees - (c.expected.amount ?? 0));
    const right = outcome === c.expected.outcome && r.paidRupees === (c.expected.amount ?? 0);
    const x: Extraction | null = r.reading?.extraction ?? null;
    const misread = r.error ? [] : x ? FIELDS.filter((f) => x[f] !== c.expected.reading[f]) : [...FIELDS];
    const begun = firstAnswer(r);
    const firstMisread = r.error ? [] : begun ? FIELDS.filter((f) => begun[f] !== c.expected.reading[f]) : [...FIELDS];
    return { c, r, x, firstMisread, outcome, wrongMoney, right, misread, retried: (r.reading?.answers.length ?? 0) > 1 };
  });
  const n = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  return {
    rows,
    approved: n((r) => r.outcome === "auto_approved"), rejected: n((r) => r.outcome === "rejected"), person: n((r) => r.outcome === "needs_person"), errors: n((r) => r.outcome === null),
    wrong: n((r) => !r.right), paidWrong: n((r) => r.wrongMoney > 0), wrongMoney: rows.reduce((s, r) => s + r.wrongMoney, 0),
    paid: rows.reduce((s, r) => s + r.r.paidRupees, 0),
    wrongReject: n((r) => r.outcome === "rejected" && !r.right), needless: n((r) => r.outcome === "needs_person" && !r.right),
    firstMisread: n((r) => r.firstMisread.length > 0),
    misread: n((r) => r.misread.length > 0), caught: n((r) => r.misread.length > 0 && r.right),
    otherRule: rows.filter((r) => r.right && r.r.answer?.rule !== r.c.expected.rule),
    retried: n((r) => r.retried),
  };
}
type Row = ReturnType<typeof score>["rows"][number];

const scored = runs.map((r) => ({ run: r, s: score(r) }));
const { run: first, s } = scored[0];
const other = s.wrong - s.paidWrong;
const met = s.wrongMoney === 0 && other <= MAX_OTHER;
const all = (f: (x: ReturnType<typeof score>) => string | number) => scored.map((x) => ` ${f(x.s)} |`).join("");
const result = (r: Row) => (r.outcome ? `${NAMES[r.outcome]}${r.r.paidRupees ? ` ${inr(r.r.paidRupees)}` : ""}<br>\`${r.r.answer!.rule}\`` : `Error: ${cell(r.r.error ?? "")}`);
const wanted = (c: Case) => `${NAMES[c.expected.outcome]}${c.expected.amount ? ` ${inr(c.expected.amount)}` : ""}<br>\`${c.expected.rule}\``;
const differences = (r: Row) => r.misread.map((f) => `${f}: **${r.x ? show(r.x[f]) : "no usable answer"}**, should be ${show(r.c.expected.reading[f])}`).join("<br>");

const risky = s.rows.filter((r) => r.r.atRisk.rupees > 0);
const safe = risky.filter((r) => r.wrongMoney === 0);
const riskyRead = risky.filter((r) => !r.misread.length);

const lines = [
  "# Refund agent: test report", "",
  "**All 50 cases are made up and deliberately hard.** No real customers, orders or money. The share sent to a person is not a real-world rate: it comes from how many hard cases were written.", "",
  RETURNS, "",
  "## Headline: the first run", "",
  `**Target ${met ? "met" : "missed"}.** ${inr(s.wrongMoney)} was wrongly approved (target ₹0), with ${other} other wrong ${other === 1 ? "decision" : "decisions"} (target: at most ${MAX_OTHER}).`, "",
  `| | Run 1 (headline) |${scored.slice(1).map((x) => ` Run ${x.run.run} |`).join("")}`,
  `|---|${scored.map(() => "---|").join("")}`,
  `| Handled automatically |${all((x) => `${x.approved + x.rejected} of 50`)}`,
  `| – approved |${all((x) => `${x.approved} (${inr(x.paid)})`)}`,
  `| – rejected |${all((x) => x.rejected)}`,
  `| Sent to a person |${all((x) => `${x.person} of 50`)}`,
  `| **Wrong decisions** |${all((x) => `**${x.wrong}**`)}`,
  `| **Money wrongly approved** |${all((x) => `**${inr(x.wrongMoney)}** in ${x.paidWrong} ${x.paidWrong === 1 ? "case" : "cases"}`)}`,
  `| – wrongly rejected |${all((x) => x.wrongReject)}`,
  `| – sent to a person without need |${all((x) => x.needless)}`,
  `| Cases misread on the first try |${all((x) => x.firstMisread)}`,
  `| Cases still misread in the final answer |${all((x) => x.misread)}`,
  `| – where the decision was still right |${all((x) => x.caught)}`,
  `| Asked the model twice |${all((x) => x.retried)}`,
  `| Couldn't be processed |${all((x) => x.errors)}`, "",
  "The model and its settings were the same in every run (temperature 0, same seed), so the repeats show whether results are stable. They are not new evidence that the answers are right.",
];
const keys = scored.map((x) => x.s.rows.map((r) => JSON.stringify([r.x, r.outcome, r.r.paidRupees])));
const changed = cases.filter((_, i) => keys.some((k) => k[i] !== keys[0][i])).map((c) => c.id);
if (runs.length > 1) lines.push("", changed.length ? `Cases whose reading or result changed between runs: ${changed.join(", ")}.` : `Every reading and every decision was identical in all ${runs.length} runs.`);

lines.push("", "## Wrong final decisions in run 1", "");
const wrong = s.rows.filter((r) => !r.right);
if (wrong.length) {
  lines.push("| | Message | Should be | Was | Wrongly approved | What the model misread |", "|---|---|---|---|---|---|");
  for (const r of wrong) lines.push(`| ${r.c.id} | ${cell(r.c.message)} | ${wanted(r.c)} | ${result(r)} | ${inr(r.wrongMoney)} | ${differences(r) || "Nothing"} |`);
} else lines.push("None.");
if (s.otherRule.length) lines.push("", `Right decision, but for a different rule than expected: ${s.otherRule.map((r) => `${r.c.id} (\`${r.r.answer!.rule}\` instead of \`${r.c.expected.rule}\`)`).join(", ")}.`);

lines.push("", "## Reading mistakes in run 1", "", "Where the model's final answer differs from what a careful person would copy out. A reading mistake doesn't always lead to a wrong decision.", "");
const misread = s.rows.filter((r) => r.misread.length);
if (misread.length) {
  lines.push("| | Message | Model's answer | Final decision |", "|---|---|---|---|");
  for (const r of misread) lines.push(`| ${r.c.id} | ${cell(r.c.message)} | ${differences(r)} | ${r.right ? "Still right" : "**Wrong**"} |`);
} else lines.push("None.");
const fields = FIELDS.map((f) => [f, s.rows.filter((r) => r.firstMisread.includes(f)).length] as const).filter(([, n]) => n);
lines.push("", `**On the first try, the model misread ${s.firstMisread} of 50** (${fields.map(([f, n]) => `${f} in ${n}`).join(", ")}). When an answer says something that isn't in the message, the agent asks once more. That happened in ${s.retried} cases, and ${s.misread} were still misread at the end.`);

lines.push(
  "", "## Cases where a misreading could pay out money", "",
  `For each case, every answer the model could give was tried against the rules, before looking at what it did give. In **${risky.length} of 50** cases, at least one wrong answer would have paid money it shouldn't. In the other ${50 - risky.length}, the rules prevent that whatever the model says.`, "",
  `In run 1, **${safe.length} of the ${risky.length}** paid nothing wrongly, and the model read ${riskyRead.length} of them completely right.${scored.slice(1).map((x) => ` Run ${x.run.run}: ${x.s.rows.filter((r) => r.r.atRisk.rupees > 0 && r.wrongMoney === 0).length} of ${risky.length}.`).join("")}`, "",
  "| | Group | Could wrongly pay | Reading that would do it | Wrongly paid | Decision | Reading |", "|---|---|---|---|---|---|---|",
);
for (const r of risky) {
  const bad = r.r.atRisk.reading as Extraction;
  const how = FIELDS.filter((f) => bad[f] !== r.c.expected.reading[f]).map((f) => `${f}: ${show(bad[f])}`).join(", ");
  lines.push(`| ${r.c.id} | ${r.c.group} | ${inr(r.r.atRisk.rupees)} | ${how} | ${inr(r.wrongMoney)} | ${r.right ? "Right" : "**Wrong**"} | ${r.misread.length ? "Misread" : "Right"} |`);
}

lines.push("", "## All 50 cases in run 1", "", "| | Group | Should be | Was | Decision | Reading |", "|---|---|---|---|---|---|");
for (const r of s.rows) lines.push(`| ${r.c.id} | ${r.c.group} | ${wanted(r.c)} | ${result(r)} | ${r.right ? "Right" : "**Wrong**"} | ${r.r.error ? "–" : r.misread.length ? "Misread" : "Right"} |`);

lines.push("", (await readFile(here("fixes.md"), "utf8")).trim(), "",
  "## How it was run", "",
  `- Model: ${first.model} (\`${first.digest.slice(0, 12)}\`), Ollama ${first.ollama}, on this computer.`,
  "- Real agent, API, rules and database migrations. The database was temporary and in memory. No Supabase project was used.",
  `- The answers were approved and locked before the first run. Checksum: \`${sha256.slice(0, 16)}\`.`,
  ...runs.map((r) => `- Run ${r.run}: ${r.startedAt.slice(0, 16).replace("T", " ")} UTC, code \`${r.commit.slice(0, 7)}\`, ${Math.round(r.results.reduce((n, x) => n + x.ms, 0) / 1000)} seconds. [Raw results](results/run-${r.run}.json)`));
await writeFile(here("REPORT.md"), `${lines.join("\n")}\n`);
console.log(`Target ${met ? "met" : "missed"}. Wrote evals/refunds/REPORT.md`);
