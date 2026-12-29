import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";

const DIR = "supabase/migrations/";

/** A throwaway Postgres with the real migrations, set up like a Supabase project with automatic grants off. */
export async function freshDatabase() {
  const db = new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create publication supabase_realtime;");
  for (const f of readdirSync(DIR).sort()) await db.exec(readFileSync(DIR + f, "utf8"));
  return db;
}

/** Runs one query as a role. Resolves to the rows, or throws an error with a Postgres code. */
export async function as<T = Record<string, unknown>>(db: PGlite, role: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    return (await tx.query<T>(sql, params)).rows;
  });
}

/** Moves a deadline into the past. Only the table owner can, with the trigger off. */
export const expire = (db: PGlite, id: string) =>
  db.exec(`alter table approvals disable trigger user; update approvals set expires_at = now() - interval '1 second' where id = '${id}'; alter table approvals enable trigger user;`);
