/*
 * What the model may say about a customer's message, and the checks on it.
 * The agent uses these to ask the model again. The server uses them too, and only the server's count.
 */

export const REASONS = ["damaged", "wrong_item", "not_arrived", "changed_mind", "other"] as const;
export type Reason = (typeof REASONS)[number];

export interface Extraction {
  orderId: string | null;
  /** In rupees. */
  amount: number | null;
  /** The customer clearly asks for everything back. */
  fullRefund: boolean;
  /** "other" covers a reason that isn't listed, isn't clear, or isn't given. */
  reason: Reason;
}

const FIELDS = ["orderId", "amount", "fullRefund", "reason"];
const MAX_RUPEES = 10_000_000;

/** Checks the shape. Any extra field, such as a risk level, is refused rather than ignored. */
export function parseExtraction(value: unknown): { extraction: Extraction } | { problem: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return { problem: "extraction must be an object" };
  const v = value as Record<string, unknown>;
  const extra = Object.keys(v).find((k) => !FIELDS.includes(k));
  if (extra) return { problem: `extraction has a field that isn't allowed: ${extra.slice(0, 40)}` };

  let orderId: string | null = null;
  if (v.orderId !== null) {
    const digits = typeof v.orderId === "string" && v.orderId.trim().match(/^(?:ORD)?[\s#-]*(\d{5})$/i)?.[1];
    if (!digits) return { problem: "orderId must look like ORD-12345, or be null" };
    orderId = `ORD-${digits}`;
  }
  const { amount, fullRefund, reason } = v;
  if (amount !== null) {
    if (typeof amount !== "number" || !(amount > 0) || amount > MAX_RUPEES) return { problem: "amount must be a number above 0, or null" };
    if (Number(amount.toFixed(2)) !== amount) return { problem: "amount can have at most 2 decimals" };
  }
  if (typeof fullRefund !== "boolean") return { problem: "fullRefund must be true or false" };
  if (!REASONS.includes(reason as Reason)) return { problem: `reason must be one of ${REASONS.join(", ")}` };
  return { extraction: { orderId, amount: amount as number | null, fullRefund, reason: reason as Reason } };
}

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;
const BEFORE = new RegExp(String.raw`(?:₹|\brs\.?|\binr|\brupees)\s*(${NUMBER})`, "gi");
// In "2 mugs, ₹400" and "2, ₹400" the sign belongs to the 400, so it must not count for the 2 as well.
const AFTER = new RegExp(String.raw`(${NUMBER})\s*(?:/-|(?:₹|rs\b|inr\b)(?!\.?\s*\d)|rupees?\b|rupaye\b|rupaiye\b)`, "gi");
const RANGE = new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*${NUMBER}\s*(?:-|–|—|/|to|or)\s*(?:₹|rs\.?|inr)?\s*\d`, "i");
const ORDER = /\bORD[\s#-]*(\d{5})(?!\d)/gi;
/*
 * A full refund has to be asked for in a phrase about the money, such as "full refund" or "refund everything".
 * "The toaster burns everything" and "the whole room" say nothing about it.
 */
const FULL = new RegExp(
  [
    String.raw`\b(?:full|complete|entire|whole|total)\s+(?:\w+\s+){0,2}?(?:refund|amount|money|payment|price|sum)\b`,
    String.raw`\b(?:fully|completely)\s+(?:refund|reimburse)`,
    String.raw`\b(?:refund|reimburse)\b[^.!?\n]{0,20}\b(?:everything|in full|fully|completely|all of it|the (?:whole|entire|full) (?:thing|lot|order))\b`,
    String.raw`\b(?:everything|all of it|the (?:whole|entire|full) (?:thing|lot)) (?:back|i(?:'ve| have)? (?:paid|spent))\b`,
    String.raw`\ball (?:of )?(?:my|the) money\b`,
    String.raw`\b(?:poora|poore|poori|pura|pure|puri|saara|saare|sara|sare)\s+(?:paisa|paise|refund|amount|rakam|rupaye|rupaiye)\b`,
    String.raw`(?:पूरा|पूरे|पूरी|सारा|सारे)\s+(?:पैसा|पैसे|रिफंड|रिफ़ंड|राशि|रकम|रुपये|रुपए|अमाउंट)`,
  ].join("|"),
  "i",
);
const FOREIGN = /[$€£]|\b(?:usd|eur|gbp|dollars?|euros?|pounds?)\b/i;
/** Characters that take up no space. The two joiners are left out: Hindi and emoji need them. */
const INVISIBLE = /[^\P{Cf}\u200c\u200d]/u;

const toNumber = (s: string) => Number(s.replace(/,/g, ""));
const all = (re: RegExp, s: string) => [...s.matchAll(re)].map((m) => m[1]);

/** The model said something the message doesn't. Worth asking it again. */
export type Mistake = "order_not_in_message" | "amount_not_in_message" | "full_refund_not_in_message";
/** The message itself is the problem, or something is missing from it. */
export type Unclear = "no_order" | "no_amount" | "no_reason" | "several_orders" | "several_amounts" | "other_currency" | "hidden_characters";

/** Compares what the model read with the message itself, without a model. */
export function compare(raw: string, x: Extraction): { mistakes: Mistake[]; unclear: Unclear[] } {
  const mistakes: Mistake[] = [], unclear: Unclear[] = [];
  // Turns look-alike characters, such as full-width digits, into the usual ones.
  const message = raw.normalize("NFKC");
  if (INVISIBLE.test(raw)) unclear.push("hidden_characters");
  if (FOREIGN.test(message)) unclear.push("other_currency");

  const digits = x.orderId?.slice(4);
  if (!digits) unclear.push("no_order");
  else if (!new RegExp(`(?<!\\d)${digits}(?!\\d)`).test(message)) mistakes.push("order_not_in_message");
  if (new Set([...all(ORDER, message), ...(digits ? [digits] : [])]).size > 1) unclear.push("several_orders");

  let rest = message.replace(ORDER, " ");
  if (digits) rest = rest.replace(new RegExp(`(?<!\\d)${digits}(?!\\d)`, "g"), " ");
  const amounts = new Set([...all(BEFORE, rest), ...all(AFTER, rest)].map(toNumber));
  if (x.amount !== null) {
    if (!all(new RegExp(`(${NUMBER})`, "g"), rest).map(toNumber).includes(x.amount)) mistakes.push("amount_not_in_message");
    amounts.add(x.amount);
  }
  if (amounts.size > 1 || RANGE.test(rest)) unclear.push("several_amounts");
  if (x.fullRefund && !FULL.test(message)) mistakes.push("full_refund_not_in_message");
  if (!x.fullRefund && x.amount === null) unclear.push("no_amount");
  if (x.reason === "other") unclear.push("no_reason");
  return { mistakes, unclear };
}
