import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Case } from "./world.ts";

const here = (name: string) => new URL(`./${name}`, import.meta.url);

/** The approved cases. Throws if they changed since they were locked in cases.lock. */
export async function lockedCases(): Promise<{ cases: Case[]; sha256: string }> {
  const text = await readFile(here("cases.json"), "utf8");
  const sha256 = createHash("sha256").update(text).digest("hex");
  if (sha256 !== (await readFile(here("cases.lock"), "utf8")).trim()) throw new Error("cases.json is not the approved version in cases.lock");
  return { cases: JSON.parse(text).cases, sha256 };
}
