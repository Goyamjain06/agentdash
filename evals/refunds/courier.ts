import type { PGlite } from "@electric-sql/pglite";
import type { RefundResult } from "../../src/lib/server/refunds";
import { ticketFor, type Case } from "./world";

export type Report = "picked_up" | "nothing_to_collect" | "confirmed_lost" | "found_delivered";

/** The simulated courier. It works on the throwaway database as its owner, because no API key may do this. */
export async function courierReport(pg: PGlite, ticketId: string, report: Report) {
  const { rows } = await pg.query<{ out: RefundResult | null }>("select courier_report($1, $2) as out", [ticketId, report]);
  return rows[0].out;
}

/**
 * What the courier finds for a case. Set 2 has it written down. The first 50 were locked without it, so they
 * use the same rule: the item is picked up, unless the customer says it never came. Then there is nothing to
 * collect if our records say delivered, and the parcel is confirmed lost if it is overdue.
 */
export function courierFinds(c: Case): Report {
  if (c.courier) return c.courier;
  if (c.expected.reading.reason !== "not_arrived") return "picked_up";
  const order = c.orders.find((o) => o.id === c.expected.reading.orderId);
  return order?.deliveredDaysAgo === undefined ? "confirmed_lost" : "nothing_to_collect";
}

export const courierVisits = (pg: PGlite, c: Case) => courierReport(pg, ticketFor(c), courierFinds(c));
