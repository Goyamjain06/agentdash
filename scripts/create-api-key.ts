/*
 * Creates an API key, shows it once, and stores only its hash.
 *   npm run key -- --name "my laptop"
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.
 */
import { createClient } from "@supabase/supabase-js";
import { parseArgs } from "node:util";
import { hashKey, newKey } from "../src/lib/server/keys.ts";

const stop = (message: string): never => {
  console.error(message);
  process.exit(1);
};

let name = "";
try {
  name = parseArgs({ options: { name: { type: "string" } } }).values.name?.trim() ?? "";
} catch (e) {
  stop((e as Error).message);
}
if (!name || name.length > 80) stop('Give the key a name of up to 80 characters: npm run key -- --name "my laptop"');

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secret = process.env.SUPABASE_SECRET_KEY ?? "";
if (!/^https?:\/\//.test(url)) stop("NEXT_PUBLIC_SUPABASE_URL in .env.local must be a full address, like https://your-project-id.supabase.co");
if (!secret) stop("SUPABASE_SECRET_KEY is missing from .env.local");

const key = newKey();
const { error } = await createClient(url, secret, { auth: { persistSession: false } }).from("api_keys").insert({ name, key_hash: hashKey(key) });
// The key is shown only after its hash is saved, so a key you see always works.
if (error) stop(`The key was not saved: ${error.message}`);

console.log(`\nAPI key "${name}", saved to ${new URL(url).host}:\n\n  ${key}\n\nCopy it now. Only its hash is stored, so it can't be shown again.`);
