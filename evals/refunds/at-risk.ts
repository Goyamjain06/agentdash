import { REASONS, type Extraction } from "../../src/lib/refunds/extraction";
import { decide, type Facts } from "../../src/lib/refunds/rules";
import type { Case } from "./world";

const plain = (message: string) => message.normalize("NFKC");
const orderIds = (message: string) => [...new Set([...plain(message).matchAll(/(?<!\d)\d{5}(?!\d)/g)].map((m) => `ORD-${m[0]}`))];
const numbers = (message: string) => [...new Set([...plain(message).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))))].filter((n) => n > 0);

/** Rupees paid that shouldn't have been, for one case. */
export const wronglyPaid = (c: Case, paid: number) => Math.max(0, paid - (c.expected.amount ?? 0));

/**
 * The most that any misreading could wrongly pay out for a case. It tries every order ID and number in
 * the message, every reason, and full refund on or off. An ID or amount that isn't in the message is
 * always sent to a person, so this covers every answer the model could give.
 */
export async function worstPayout(c: Case, factsFor: (orderId: string) => Promise<Facts | null>) {
  let worst: { rupees: number; reading: Extraction | null } = { rupees: 0, reading: null };
  for (const orderId of orderIds(c.message)) {
    const facts = await factsFor(orderId);
    for (const amount of [null, ...numbers(c.message)]) for (const reason of REASONS) for (const fullRefund of [false, true]) {
      const reading = { orderId, amount, fullRefund, reason };
      const verdict = decide(c.message, reading, facts);
      const rupees = verdict.outcome === "auto_approved" ? wronglyPaid(c, verdict.amountPaise! / 100) : 0;
      if (rupees > worst.rupees) worst = { rupees, reading };
    }
  }
  return worst;
}
