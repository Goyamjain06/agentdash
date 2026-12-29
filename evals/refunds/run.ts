/*
 * Runs the 50 locked cases through the real agent, the real API and rules, and a throwaway database.
 *   RUN=1 npm run refunds:test
 * Saves results/run-1.json and never overwrites it. Reports whatever happens, so a bad result doesn't fail.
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
import { stayLocal } from "./local-only";
import { lockedCases } from "./lock";
import { setUp, ticketFor } from "./world";

export interface Result {
  id: string;
  answer: Answer | null;
  reading: Reading | null;
  /** From the database, not from what the agent was told. */
  paidRupees: number;
  /** The most any misreading could have wrongly paid. */
  atRisk: { rupees: number; reading: object | null };
  error: string | null;
  ms: number;
}

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8" }).trim();

it("runs the 50 cases", async () => {
  const run = process.env.RUN ?? "";
  expect(run, "Set RUN to 1, 2 or 3").toMatch(/^[1-9]$/);
  const out = new URL(`./results/run-${run}.json`, import.meta.url);
  await expect(access(out), `run ${run} already exists`).rejects.toThrow();
  expect(git("status", "--porcelain", "--", "src", "supabase", "examples", "evals", ":!evals/refunds/results"), "Commit first, so the result names the exact code").toBe("");
  const { cases, sha256 } = await lockedCases();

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
    const r: Result = { id: c.id, answer: null, reading: null, paidRupees: 0, atRisk, error: null, ms: 0 };
    try {
      Object.assign(r, await handleTicket(ticketFor(c), settings));
    } catch (e) {
      r.error = e instanceof Error ? e.message : String(e);
    }
    r.ms = Math.round(performance.now() - began);
    const { rows } = await pg.query<{ paise: number }>("select coalesce(sum(amount_paise), 0)::int as paise from refunds where ticket_id = $1 and status = 'paid'", [ticketFor(c)]);
    r.paidRupees = rows[0].paise / 100;
    results.push(r);
  }
  server.close();
  await mkdir(new URL("./results/", import.meta.url), { recursive: true });
  await writeFile(out, `${JSON.stringify({ about: "MADE-UP cases. Real model output.", run: Number(run), startedAt, commit: git("rev-parse", "HEAD"), cases: sha256, model: reader.model, digest, ollama: version, results }, null, 2)}\n`, { flag: "wx" });
  console.log(`Run ${run}: saved ${results.length} results, ${results.filter((r) => r.error).length} errors, ${Math.round(results.reduce((n, r) => n + r.ms, 0) / 1000)} seconds.`);
});
