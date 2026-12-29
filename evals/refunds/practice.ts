/*
 * Reads the practice messages with the local model and shows where it differs from a careful person.
 *   npm run refunds:practice
 * It only opens practice.json. It does not run the 50 test cases.
 */
import { readFile } from "node:fs/promises";
import { readMessage } from "../../examples/refund-agent/reader.ts";
import { stayLocal } from "./local-only.ts";

stayLocal();
const settings = { url: process.env.OLLAMA_URL || "http://127.0.0.1:11434", model: process.env.REFUND_MODEL || "qwen3:8b" };
const { messages } = JSON.parse(await readFile(new URL("./practice.json", import.meta.url), "utf8"));
let right = 0;
for (const { message, reading } of messages) {
  const { extraction, answers } = await readMessage(message, settings);
  const same = extraction !== null && Object.entries(reading).every(([k, v]) => extraction[k as keyof typeof extraction] === v);
  if (same) right++;
  console.log(`${same ? "ok   " : "WRONG"} ${message}`);
  if (!same) console.log(`      wanted ${JSON.stringify(reading)}\n      got    ${answers.join("\n      then   ")}`);
}
console.log(`\n${settings.model}: ${right} of ${messages.length} practice messages read correctly.`);
