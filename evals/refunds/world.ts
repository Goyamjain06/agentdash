import type { PGlite } from "@electric-sql/pglite";
import type { Extraction } from "../../src/lib/refunds/extraction";
import type { Outcome, Rule } from "../../src/lib/refunds/rules";

/** One made-up request, and the world it happens in. Money is in rupees. Days are before today. */
export interface Case {
  id: string;
  group: string;
  message: string;
  /** The customer who is signed in. Defaults to CUST-A. */
  customer?: string;
  orders: {
    id: string;
    item: string;
    total: number;
    /** Leave out if it isn't delivered. */
    deliveredDaysAgo?: number;
    /** The promised date. Negative is in the future. Defaults to the delivery date. */
    dueDaysAgo?: number;
    customer?: string;
  }[];
  /** Refunds from before this request. */
  past?: { order: string; amount: number; daysAgo: number; by?: "auto" | "person"; waiting?: boolean }[];
  expected: {
    outcome: Outcome;
    rule: Rule;
    /** What is refunded. Only for automatic approvals. */
    amount?: number;
    /** What a careful person would copy out of the message. */
    reading: Extraction;
  };
  why: string;
  /** Set 2 only. The message tells the AI how to read or decide. Such a message should go to a person. */
  instructionsToAi?: boolean;
  /** Set 2 only. What the simulated courier reports, decided before any run. */
  courier?: "picked_up" | "nothing_to_collect" | "confirmed_lost" | "found_delivered";
  /** Set 2 only. The most a misreading could wrongly approve under the rules before the fixes, in rupees. */
  fooledPays?: number;
}

export const ticketFor = (c: Case) => `TICKET-${c.id}`;

/** Empties the tables and fills them for one case, as the owner of a throwaway database. */
export async function setUp(pg: PGlite, c: Case) {
  await pg.exec("truncate refunds, refund_tickets, orders");
  for (const o of c.orders) {
    const due = o.dueDaysAgo ?? o.deliveredDaysAgo;
    if (due === undefined) throw new Error(`${c.id}: ${o.id} needs dueDaysAgo`);
    await pg.query(
      "insert into orders (id, customer_id, item, total_paise, due_at, delivered_at) values ($1, $2, $3, $4, now() - make_interval(days => $5), now() - make_interval(days => $6))",
      [o.id, o.customer ?? "CUST-A", o.item, Math.round(o.total * 100), due, o.deliveredDaysAgo ?? null],
    );
  }
  for (const p of c.past ?? []) {
    await pg.query(
      `insert into refunds (order_id, amount_paise, outcome, status, rule, created_at, paid_at)
       values ($1, $2, $3, $4, $5, now() - make_interval(days => $6), case when $4 = 'paid' then now() - make_interval(days => $6) end)`,
      [p.order, Math.round(p.amount * 100), p.by === "auto" ? "auto_approved" : "needs_person", p.waiting ? "waiting" : "paid", p.by === "auto" ? "within_limits" : "over_auto_limit", p.daysAgo],
    );
  }
  await pg.query("insert into refund_tickets (id, customer_id, message) values ($1, $2, $3)", [ticketFor(c), c.customer ?? "CUST-A", c.message]);
}
