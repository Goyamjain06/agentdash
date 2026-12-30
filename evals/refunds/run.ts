/*
 * Runs locked cases through the real agent, the real API and rules, and a throwaway database.
 *   SET=set-2 RUN=1 npm run refunds:test   the second set
 *   SET=set-1 RUN=1 npm run refunds:test   the first 50 again, after the fixes
 * Never overwrites a saved run. Reports whatever happens, so a bad result doesn't fail.
 * The first report's runs are in results/ and nothing here writes to that folder.
 */
import { execFileSync } from "node:child_process";
import { access, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/refunds/route";
import { GET } from "@/app/api/v1/tickets/[id]/route";
import type { Facts } from "@/lib/refunds/rules";
import * as database from "@/lib/server/db";
import { hashKey, newKey } from "@/lib/server/keys";
import { handleTicket, type Answer } from "../../examples/refund-agent/agent";
import type { Reading } from "../../examples/refund-agent/reader";
import { as, freshDatabase } from "../../tests/helpers/database";
import { testDb } from "../../tests/helpers/test-db";
import { worstPayout } from "./at-risk";
import { courierFinds, courierVisits, type Report } from "./courier";
import { stayLocal } from "./local-only";
import { lockedCases, type SetName } from "./lock";
import { setUp, ticketFor } from "./world";

export interface Result {
  id: string;
  answer: Answer | null;
  reading: Reading | null;
  /** From the database, not from what the agent was told. After the courier has been. */
  paidRupees: number;
  /** What was approved automatically, before the courier went. Missing in the first three runs, which paid at once. */
  approvedRupees?: number;
  /** What the simulated courier reported, and where the refund ended up. Null when nothing was approved. */
  courier?: { report: Report; status: string | null; error: string | null } | null;
  /** The most any misreading could have wrongly approved, under the rules in use for this run. */
  atRisk: { rupees: number; reading: object | null };
  error: string | null;
  ms: number;
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

const FOLDER: Record<SetName, string> = { "set-1": "after-fixes", "set-2": "set-2/results" };

it("runs the locked cases", async () => {
  const run = process.env.RUN ?? "";
  expect(run, "Set RUN to 1, 2 or 3").toMatch(/^[1-9]$/);
  const set = process.env.SET as SetName;
  expect(FOLDER[set], "Set SET to set-1 or set-2").toBeTruthy();
  const out = new URL(`./${FOLDER[set]}/run-${run}.json`, import.meta.url);
  await expect(access(out), `run ${run} already exists`).rejects.toThrow();
  expect(git("status", "--porcelain", "--", "src", "supabase", "examples", "evals", ":!evals/refunds/after-fixes", ":!evals/refunds/set-2/results"), "Commit first, so the result names the exact code").toBe("");
  const { cases, sha256 } = await lockedCases(set);
  if (set === "set-2") expect(cases, "All 40 have to be locked first").toHaveLength(40);

  stayLocal();
  const reader = { url: process.env.OLLAMA_URL || "http://127.0.0.1:11434", model: process.env.REFUND_MODEL || "qwen3:8b" };
  const { version } = await (await fetch(new URL("/api/version", reader.url))).json();
  const { models } = await (await fetch(new URL("/api/tags", reader.url))).json();
  const digest = models.find((m: { name: string }) => m.name === reader.model)?.digest;
  expect(digest, `${reader.model} isn't installed`).toBeTruthy();

  const pg = await freshDatabase();
  const db = testDb(pg), key = newKey();
  vi.spyOn(database, "getDb").mockImplementation(() => db);
  await as(pg, "service_role", "insert into api_keys (name, key_hash, can_refund) values ('refund tests', $1, true)", [hashKey(key)]);
  const server = createServer(async (req, res) => {
    const parts: Buffer[] = [];
    for await (const p of req) parts.push(p as Buffer);
    const r = new Request(`http://x${req.url}`, { method: req.method, headers: req.headers as Record<string, string>, body: parts.length ? Buffer.concat(parts) : undefined });
    const answer = req.method === "POST" ? await POST(r) : await GET(r, { params: Promise.resolve({ id: decodeURIComponent(req.url!.split("/").pop()!) }) });
    res.writeHead(answer.status, Object.fromEntries(answer.headers)).end(await answer.text());
  }).listen(0, "127.0.0.1");
  await new Promise((done) => server.once("listening", done));
  const settings = { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, key, reader };

  const startedAt = new Date().toISOString();
  const results: Result[] = [];
  for (const c of cases) {
    await setUp(pg, c);
    const atRisk = await worstPayout(c, async (id) => (await db.refunds("refund_facts", { p_ticket: ticketFor(c), p_order: id })) as Facts | null);
    const began = performance.now();
    const r: Result = { id: c.id, answer: null, reading: null, paidRupees: 0, approvedRupees: 0, courier: null, atRisk, error: null, ms: 0 };
    try {
      Object.assign(r, await handleTicket(ticketFor(c), settings));
    } catch (e) {
      r.error = e instanceof Error ? e.message : String(e);
    }
    r.ms = Math.round(performance.now() - began);
    const rupees = async (where: string) =>
      (await pg.query<{ paise: number }>(`select coalesce(sum(amount_paise), 0)::int as paise from refunds where ticket_id = $1 and ${where}`, [ticketFor(c)])).rows[0].paise / 100;
    r.approvedRupees = await rupees("outcome = 'auto_approved'");
    if (r.approvedRupees) {
      r.courier = { report: courierFinds(c), status: null, error: null };
      try {
        r.courier.status = (await courierVisits(pg, c))?.status ?? null;
      } catch (e) {
        r.courier.error = e instanceof Error ? e.message : String(e);
      }
    }
    r.paidRupees = await rupees("status = 'paid'");
    results.push(r);
  }
  server.close();
  await mkdir(new URL("./", out), { recursive: true });
  await writeFile(out, `${JSON.stringify({ about: "MADE-UP cases. Real model output. Simulated courier.", set, run: Number(run), startedAt, commit: git("rev-parse", "HEAD"), cases: sha256, model: reader.model, digest, ollama: version, results }, null, 2)}\n`, { flag: "wx" });
  console.log(`Run ${run}: saved ${results.length} results, ${results.filter((r) => r.error).length} errors, ${Math.round(results.reduce((n, r) => n + r.ms, 0) / 1000)} seconds.`);
});
