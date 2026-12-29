import type { PGlite } from "@electric-sql/pglite";
import type { ApprovalRow } from "@/lib/server/approvals";
import { decideResult, split, type Db } from "@/lib/server/db";
import { as } from "./database";

const SELECT = "select a.*, seconds_left(a) as seconds_left, k.name as key_name from approvals a join api_keys k on k.id = a.api_key_id";
const iso = (r: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])) as unknown as ApprovalRow;

/** The same contract as the Supabase version, on a throwaway Postgres, with only service_role's access. */
export function testDb(pg: PGlite): Db {
  const run = (sql: string, params?: unknown[]) => as(pg, "service_role", sql, params);
  const db: Db = {
    findKey: async (hash) => ((await run("select id, name from api_keys where key_hash = $1 and revoked_at is null", [hash]))[0] as never) ?? null,
    touchKey: async (id) => void (await run("update api_keys set last_used_at = now() where id = $1", [id])),
    async create(keyId, i) {
      const [{ id }] = await run(
        "insert into approvals (agent, title, risk, category, reason, file, diff, timeout_seconds, api_key_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
        [i.agent, i.title, i.risk, i.category, i.reason, i.file, i.diff, i.timeout_seconds, keyId],
      );
      return (await db.get(id as string))!;
    },
    async get(id, keyId) {
      const [r] = await run(`${SELECT} where a.id = $1 and ($2::uuid is null or a.api_key_id = $2)`, [id, keyId ?? null]);
      return r ? iso(r) : null;
    },
    async list() {
      const rows = (await run(SELECT)).map(iso);
      return split(rows.filter((r) => !r.decision), rows.filter((r) => r.decision));
    },
    async decide(id, decision, by, note) {
      try {
        const [r] = await run("update approvals set decision = $2, decided_by = $3, note = $4 where id = $1 returning id", [id, decision, by, note]);
        return decideResult(db, id, null, r ? await db.get(id) : null);
      } catch (e) {
        return decideResult(db, id, e as Error & { code: string }, null);
      }
    },
    async refunds(name, args) {
      const names = Object.keys(args);
      const [r] = await run(`select ${name}(${names.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as out`, names.map((n) => args[n]));
      return r.out;
    },
  };
  return db;
}
