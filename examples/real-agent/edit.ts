import { lstat, mkdir, readFile, realpath, rename, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const SANDBOX = fileURLToPath(new URL("./sandbox", import.meta.url));
export const FILE = "session.json";
const START = `{
  "cookie": "session",
  "maxAgeDays": 7,
  "rotateRefreshTokens": true
}
`;

/** Finds a file in the sandbox. Refuses paths and links that lead out of it. */
export async function inside(root: string, file: string) {
  const path = resolve(root, file);
  const rel = relative(root, path);
  if (!rel || rel === ".." || rel.startsWith(`..${sep}`) || resolve(rel) === rel) throw new Error(`${file} is outside the sandbox`);
  if ((await realpath(dirname(path))) !== join(await realpath(root), dirname(rel))) throw new Error(`${file} is outside the sandbox`);
  const info = await lstat(path).catch(() => null);
  if (info && !info.isFile()) throw new Error(`${file} isn't a normal file`);
  return path;
}

/** Makes the sandbox and its one file, if they aren't there yet. */
export async function prepare(root: string) {
  await mkdir(root, { recursive: true });
  await writeFile(await inside(root, FILE), START, { flag: "wx" }).catch((e) => {
    if (e.code !== "EEXIST") throw e;
  });
}

/** Ends text with one full stop, unless it already ends a sentence. People write notes both ways. */
export const sentence = (text: string) => (/[.!?…]["')\]]*$/.test(text.trim()) ? text.trim() : `${text.trim()}.`);

export interface Proposal {
  file: string;
  before: string;
  after: string;
  diff: string;
}

/** A whole-file unified diff. Fine for small files. */
export function unifiedDiff(file: string, before: string, after: string) {
  const a = before.replace(/\n$/, "").split("\n"), b = after.replace(/\n$/, "").split("\n");
  let top = 0, end = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return [
    `--- a/${file}`, `+++ b/${file}`, `@@ -1,${a.length} +1,${b.length} @@`,
    ...a.slice(0, top).map((l) => ` ${l}`),
    ...a.slice(top, a.length - end).map((l) => `-${l}`),
    ...b.slice(top, b.length - end).map((l) => `+${l}`),
    ...a.slice(a.length - end).map((l) => ` ${l}`),
  ].join("\n") + "\n";
}

/** The scripted idea: switch the session length between 7 and 30 days. Writes nothing. */
export async function propose(root: string): Promise<Proposal> {
  const before = await readFile(await inside(root, FILE), "utf8");
  const after = before.replace(/"maxAgeDays": (\d+)/, (_, days) => `"maxAgeDays": ${days === "30" ? 7 : 30}`);
  if (after === before) throw new Error(`${FILE} has no maxAgeDays to change. Delete the sandbox folder to start again`);
  return { file: FILE, before, after, diff: unifiedDiff(FILE, before, after) };
}

/** Writes exactly what was approved, and only if the file is still what the person was shown. */
export async function apply(root: string, p: Proposal) {
  const path = await inside(root, p.file);
  if ((await readFile(path, "utf8")) !== p.before) throw new Error(`${p.file} changed while waiting, so the approved diff no longer fits. Nothing was written`);
  // Written beside the file, then swapped in, so a crash can't leave it half done.
  const temp = `${path}.${process.pid}.tmp`;
  await writeFile(temp, p.after, { flag: "wx" });
  await rename(temp, path);
}
