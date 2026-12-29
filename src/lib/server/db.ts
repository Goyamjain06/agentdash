import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { ApprovalInput, ApprovalRow, DecideResult, Decision } from "./approvals";
import type { CallFunction } from "./refunds";

/** Everything the server does with the approvals and api_keys tables. */
export interface Db {
  /** The key with this hash, unless it was revoked. */
  findKey(hash: string): Promise<{ id: string; name: string } | null>;
  touchKey(id: string): Promise<void>;
  create(keyId: string, input: ApprovalInput): Promise<ApprovalRow>;
  /** With a key id, only finds approvals that key raised. */
  get(id: string, keyId?: string): Promise<ApprovalRow | null>;
  /** Everything waiting, oldest deadline first, then the most recent finished ones. */
  list(): Promise<{ waiting: ApprovalRow[]; done: ApprovalRow[] }>;
  decide(id: string, decision: Decision, by: string, note: string | null): Promise<DecideResult>;
  /** Refunds go through functions in the database, which hold the limits. */
  refunds: CallFunction;
}

const COLUMNS =
  "id, agent, title, risk, category, reason, file, diff, timeout_seconds, created_at, expires_at, seconds_left, decision, decided_by, decided_at, note, api_keys(name)";

type Raw = Omit<ApprovalRow, "key_name"> & { api_keys: { name: string } | null };
const toRow = ({ api_keys, ...r }: Raw): ApprovalRow => ({ ...r, key_name: api_keys?.name ?? "unknown" });

/** Null when this server has no Supabase project set up. The secret key never leaves the server. */
export function getDb(): Db | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) return null;
  const sb = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Never cached, whatever Next's default is. A cached "pending" or a cached key check would be wrong.
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  const check = <T>({ data, error }: { data: T; error: { code: string; message: string } | null }) => {
    if (error) throw Object.assign(new Error(`database: ${error.message}`), { code: error.code });
    return data;
  };
  const db: Db = {
    async findKey(hash) {
      return check(await sb.from("api_keys").select("id, name").eq("key_hash", hash).is("revoked_at", null).maybeSingle());
    },
    async touchKey(id) {
      check(await sb.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", id));
    },
    async create(keyId, input) {
      return toRow(check(await sb.from("approvals").insert({ ...input, api_key_id: keyId }).select(COLUMNS).single()) as unknown as Raw);
    },
    async get(id, keyId) {
      let q = sb.from("approvals").select(COLUMNS).eq("id", id);
      if (keyId) q = q.eq("api_key_id", keyId);
      const row = check(await q.maybeSingle()) as unknown as Raw | null;
      return row && toRow(row);
    },
    async list() {
      const [open, decided] = await Promise.all([
        sb.from("approvals").select(COLUMNS).is("decision", null).order("expires_at", { ascending: false }).limit(200),
        sb.from("approvals").select(COLUMNS).not("decision", "is", null).order("decided_at", { ascending: false }).limit(30),
      ]);
      return split((check(open) as unknown as Raw[]).map(toRow), (check(decided) as unknown as Raw[]).map(toRow));
    },
    async decide(id, decision, by, note) {
      const { data, error } = await sb.from("approvals").update({ decision, decided_by: by, note }).eq("id", id).select(COLUMNS).maybeSingle();
      return decideResult(db, id, error, data ? toRow(data as unknown as Raw) : null);
    },
    async refunds(name, args) {
      return check(await sb.rpc(name, args));
    },
  };
  return db;
}

export function split(open: ApprovalRow[], decided: ApprovalRow[]) {
  const ended = (r: ApprovalRow) => Date.parse(r.decided_at ?? r.expires_at);
  return {
    waiting: open.filter((r) => r.seconds_left > 0).sort((a, b) => a.seconds_left - b.seconds_left),
    done: [...decided, ...open.filter((r) => r.seconds_left <= 0)].sort((a, b) => ended(b) - ended(a)).slice(0, 30),
  };
}

/** The database refuses second and late decisions. This turns its answer into ours. */
export async function decideResult(db: Pick<Db, "get">, id: string, error: { code?: string; message: string } | null, row: ApprovalRow | null): Promise<DecideResult> {
  if (!error) return row ? { ok: true, row } : { ok: false, why: "missing" };
  if (error.code !== "AD409" && error.code !== "AD410") throw Object.assign(new Error(`database: ${error.message}`), { code: error.code });
  return { ok: false, why: error.code === "AD409" ? "decided" : "expired", row: (await db.get(id)) ?? undefined };
}
