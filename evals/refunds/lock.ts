import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import type { Case } from "./world.ts";

export type SetName = "set-1" | "set-2";
/** Set 2 keeps the reviewer's own tricks in a separate file, so the first 35 never change. */
const FILES: Record<SetName, string[]> = { "set-1": ["cases"], "set-2": ["set-2/cases", "set-2/tricks"] };
const here = (name: string) => new URL(`./${name}`, import.meta.url);

/** The approved cases. Throws if they changed since they were locked. */
export async function lockedCases(set: SetName = "set-1"): Promise<{ cases: Case[]; sha256: string }> {
  const cases: Case[] = [], sums: string[] = [];
  for (const name of FILES[set]) {
    // The tricks are added later. Until then there is neither a file nor a lock.
    if (name.endsWith("tricks") && (await access(here(`${name}.json`)).then(() => false, () => true))) continue;
    const text = await readFile(here(`${name}.json`), "utf8");
    const sha256 = createHash("sha256").update(text).digest("hex");
    if (sha256 !== (await readFile(here(`${name}.lock`), "utf8")).trim()) throw new Error(`${name}.json is not the approved version in ${name}.lock`);
    cases.push(...JSON.parse(text).cases);
    sums.push(sha256);
  }
  return { cases, sha256: sums.join("+") };
}
