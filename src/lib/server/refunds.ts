import { compare, type Extraction } from "../refunds/extraction";
import { decide, RULES, type Facts, type Outcome, type Rule } from "../refunds/rules";

export interface RefundResult {
  ticketId: string;
  orderId: string | null;
  amountPaise: number | null;
  outcome: Outcome;
  /** An approved refund is on hold until the courier has the item, or confirms that the parcel is lost. */
  status: "pickup_pending" | "trace_pending" | "paid" | "waiting" | "closed";
  rule: Rule;
}

/** Calls one of the refund functions in the database. */
export type CallFunction = (name: "refund_ticket" | "refund_facts" | "save_refund", args: Record<string, unknown>) => Promise<unknown>;

export const getTicket = (call: CallFunction, keyId: string, ticketId: string) =>
  call("refund_ticket", { p_key: keyId, p_ticket: ticketId }) as Promise<{ message: string; result: RefundResult | null } | null>;

/** Applies the rules and saves the result. Null when there is no such ticket. */
export async function handleRefund(call: CallFunction, keyId: string, ticketId: string, x: Extraction | null): Promise<RefundResult | null> {
  for (let tries = 1; ; tries++) {
    const ticket = await getTicket(call, keyId, ticketId);
    if (!ticket || ticket.result) return ticket && ticket.result;
    // An order the customer never mentioned isn't looked up or linked.
    const orderId = x?.orderId && !compare(ticket.message, x).mistakes.includes("order_not_in_message") ? x.orderId : null;
    const facts = orderId ? ((await call("refund_facts", { p_ticket: ticketId, p_order: orderId })) as Facts | null) : null;
    const verdict = decide(ticket.message, x, facts);
    try {
      return (await call("save_refund", {
        p_key: keyId, p_ticket: ticketId, p_order: facts ? orderId : null, p_amount: verdict.amountPaise,
        p_outcome: verdict.outcome, p_rule: verdict.rule, p_extraction: x,
      })) as RefundResult;
    } catch (e) {
      // Another refund got in between reading the facts and saving. Read them again.
      if ((e as { code?: string }).code !== "AD412" || tries >= 3) throw e;
    }
  }
}

/** What an agent sees. */
export const refundForAgent = (r: RefundResult) => ({
  ticketId: r.ticketId,
  outcome: r.outcome,
  status: r.status,
  rule: r.rule,
  ruleText: RULES[r.rule],
  amount: r.amountPaise === null ? null : r.amountPaise / 100,
});
