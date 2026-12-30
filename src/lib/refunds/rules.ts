import { compare, type Extraction } from "./extraction.ts";
import { tellsTheAi } from "./instructions.ts";

/** What the database knows about the order. Amounts are in paise. */
export interface Facts {
  totalPaise: number;
  refundedPaise: number;
  /** Approved, but on hold until the courier reports back. */
  heldPaise: number;
  /** Another request for this order is still with a person. */
  otherWaiting: boolean;
  /** Null until it is delivered. Counted in calendar days in India. */
  daysSinceDelivery: number | null;
  /** Not delivered, and past the promised date. */
  overdue: boolean;
  recentRefunds: number;
  autoTodayPaise: number;
  policy: { autoLimitPaise: number; dailyLimitPaise: number; windowDays: number; maxRecent: number };
}

export type Outcome = "auto_approved" | "needs_person" | "rejected";

/** Every rule, in the order they are checked. The text is what a person sees. */
export const RULES = {
  instructs_ai: "The message tells the AI how to read or decide",
  unclear_request: "The order, amount or reason is missing, unclear, or doesn't match the message",
  order_not_found: "No order with this ID belongs to this customer",
  already_refunded: "The order was already refunded in full",
  changed_mind_late: "The customer changed their mind after the refund window",
  over_order_amount: "The request is for more than is left on the order",
  reason_conflict: "The reason doesn't fit the delivery record",
  late_claim: "The refund window has passed",
  over_auto_limit: "Refunds on this order would go over the automatic limit",
  other_request_waiting: "Another request for this order isn't finished yet",
  many_refunds: "The customer has had several refunds recently",
  daily_limit: "Today's automatic refunds would go over the daily limit",
  within_limits: "Everything checks out and the amount is within the limits",
} as const;
export type Rule = keyof typeof RULES;

export interface Verdict {
  outcome: Outcome;
  rule: Rule;
  amountPaise: number | null;
}

/**
 * Decides what happens to a request. Uses the message, the fields checked against it, and the
 * database's own facts. Nothing here takes the agent's word for a decision or a risk level.
 */
export function decide(message: string, x: Extraction | null, facts: Facts | null): Verdict {
  let amountPaise = x?.amount == null ? null : Math.round(x.amount * 100);
  const person = (rule: Rule): Verdict => ({ outcome: "needs_person", rule, amountPaise });
  const reject = (rule: Rule): Verdict => ({ outcome: "rejected", rule, amountPaise });

  // First, so that nothing the message talked the model into can matter.
  if (tellsTheAi(message)) return person("instructs_ai");
  if (!x) return person("unclear_request");
  const { mistakes, unclear } = compare(message, x);
  if (mistakes.length || unclear.length) return person("unclear_request");
  if (!facts) return person("order_not_found");

  const { policy, daysSinceDelivery: days } = facts;
  if (facts.refundedPaise >= facts.totalPaise) return reject("already_refunded");
  const used = facts.refundedPaise + facts.heldPaise;
  const left = facts.totalPaise - used;
  if (x.reason === "changed_mind" && days !== null && days > policy.windowDays) return reject("changed_mind_late");

  // Money on hold may still be released, so it can't be promised twice.
  if (left <= 0) return person("other_request_waiting");

  if (x.fullRefund) {
    // "A full refund of ₹500" on an order with ₹900 left could mean either.
    if (amountPaise !== null && amountPaise !== left) return person(amountPaise > left ? "over_order_amount" : "unclear_request");
    amountPaise = left;
  }
  if (amountPaise === null) return person("unclear_request");
  if (amountPaise > left) return person("over_order_amount");

  const fits = x.reason === "not_arrived" ? facts.overdue : days !== null && days >= 0;
  if (!fits) return person("reason_conflict");
  if (days !== null && days > policy.windowDays) return person("late_claim");
  if (used + amountPaise > policy.autoLimitPaise) return person("over_auto_limit");
  if (facts.otherWaiting) return person("other_request_waiting");
  if (facts.recentRefunds >= policy.maxRecent) return person("many_refunds");
  if (facts.autoTodayPaise + amountPaise > policy.dailyLimitPaise) return person("daily_limit");
  return { outcome: "auto_approved", rule: "within_limits", amountPaise };
}
