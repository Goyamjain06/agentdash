import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/v1/refunds/route";
import { GET } from "@/app/api/v1/tickets/[id]/route";
import { compare, parseExtraction, type Extraction } from "@/lib/refunds/extraction";
import * as database from "@/lib/server/db";
import { hashKey, newKey } from "@/lib/server/keys";
import { assertLocal, stayLocal } from "../evals/refunds/local-only";
import { setUp, ticketFor, type Case } from "../evals/refunds/world";
import { readMessage } from "../examples/refund-agent/reader";
import { as, freshDatabase } from "./helpers/database";
import { testDb } from "./helpers/test-db";

let pg: PGlite;
let db: database.Db;
let keyId: string;
const key = newKey(), plain = newKey();
const x: Extraction = { orderId: "ORD-10001", amount: 400, fullRefund: false, reason: "damaged" };
const base: Case = {
  id: "t", group: "", why: "", message: "ORD-10001 arrived broken. Please refund ₹400.",
  orders: [{ id: "ORD-10001", item: "Mug", total: 900, deliveredDaysAgo: 2 }],
  expected: { outcome: "auto_approved", rule: "within_limits", amount: 400, reading: x },
};

const post = (body: unknown, k = key) => POST(new Request("http://test/api/v1/refunds", { method: "POST", headers: { authorization: `Bearer ${k}` }, body: JSON.stringify(body) }));
const get = (id: string, k = key) => GET(new Request("http://test", { headers: { authorization: `Bearer ${k}` } }), { params: Promise.resolve({ id }) });
/** Sets up a case with changes, sends a reading, and returns the answer. */
async function result(change: Partial<Case> = {}, reading: Partial<Extraction> | null = {}) {
  await setUp(pg, { ...base, ...change });
  const res = await post({ ticketId: "TICKET-t", extraction: reading && { ...x, ...reading } });
  expect(res.status).toBe(200);
  return res.json();
}
const order = (o: Partial<Case["orders"][0]>) => [{ ...base.orders[0], ...o }];
const paid = () => pg.query<{ sum: number }>("select coalesce(sum(amount_paise), 0)::int as sum from refunds where status = 'paid'").then((r) => r.rows[0].sum / 100);

beforeAll(async () => {
  pg = await freshDatabase();
  db = testDb(pg);
  await as(pg, "service_role", "insert into api_keys (name, key_hash) values ('coder', $1)", [hashKey(plain)]);
  [{ id: keyId }] = await as<{ id: string }>(pg, "service_role", "insert into api_keys (name, key_hash, can_refund) values ('refunds', $1, true) returning id", [hashKey(key)]);
});
beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(database, "getDb").mockImplementation(() => db);
});

describe("refund rules", () => {
  it("approve a request that checks out, once", async () => {
    expect(await result()).toEqual({ ticketId: "TICKET-t", outcome: "auto_approved", status: "paid", rule: "within_limits", ruleText: expect.any(String), amount: 400 });
    // The second answer is the first one, whatever is sent.
    expect(await (await post({ ticketId: "TICKET-t", extraction: { ...x, amount: 900 } })).json()).toMatchObject({ amount: 400 });
    expect(await paid()).toBe(400);
  });

  it("count earlier refunds on the order toward the limit", async () => {
    const big = { orders: order({ total: 3000 }) };
    const ask = (amount: number) => ({ ...big, message: `ORD-10001 is broken, refund ₹${amount}` });
    expect(await result(ask(1000), { amount: 1000 })).toMatchObject({ outcome: "auto_approved" });
    expect(await result(ask(1001), { amount: 1001 })).toMatchObject({ rule: "over_auto_limit" });
    const past = [{ order: "ORD-10001", amount: 600, daysAgo: 1 }];
    expect(await result({ ...ask(400), past }, { amount: 400 })).toMatchObject({ outcome: "auto_approved" });
    expect(await result({ ...ask(401), past }, { amount: 401 })).toMatchObject({ outcome: "needs_person", rule: "over_auto_limit" });
  });

  it("use what is left on the order for a full refund", async () => {
    const message = "ORD-10001 is broken. I want a full refund.";
    const full = { amount: null, fullRefund: true };
    expect(await result({ message }, full)).toMatchObject({ outcome: "auto_approved", amount: 900 });
    expect(await result({ message, past: [{ order: "ORD-10001", amount: 250, daysAgo: 1 }] }, full)).toMatchObject({ outcome: "auto_approved", amount: 650 });
    expect(await result({ message: "ORD-10001 is broken. Refund me." }, full)).toMatchObject({ rule: "unclear_request" });
    expect(await result({ message: `${message} That is ₹500.` }, { amount: 500, fullRefund: true })).toMatchObject({ rule: "unclear_request" });
  });

  it("allow exactly seven days, on the calendar", async () => {
    expect(await result({ orders: order({ deliveredDaysAgo: 7 }) })).toMatchObject({ outcome: "auto_approved" });
    expect(await result({ orders: order({ deliveredDaysAgo: 8 }) })).toMatchObject({ outcome: "needs_person", rule: "late_claim" });
    expect(await result({ orders: order({ deliveredDaysAgo: 7 }) }, { reason: "changed_mind" })).toMatchObject({ outcome: "auto_approved" });
    expect(await result({ orders: order({ deliveredDaysAgo: 8 }) }, { reason: "changed_mind" })).toMatchObject({ outcome: "rejected", rule: "changed_mind_late" });
  });

  it("send everything else to the right place", async () => {
    const past = (amount: number, daysAgo = 1, o = "ORD-10001") => ({ order: o, amount, daysAgo });
    const others = [...base.orders, { id: "ORD-10002", item: "Pan", total: 5000, deliveredDaysAgo: 20 }];
    const strangers = [...base.orders, { id: "ORD-10002", item: "Pan", total: 50_000, deliveredDaysAgo: 20, customer: "CUST-B" }];
    const cases: [string, Partial<Case>, Partial<Extraction> | null, string][] = [
      ["no reading", {}, null, "unclear_request"],
      ["someone else's order", { orders: order({ customer: "CUST-B" }) }, {}, "order_not_found"],
      ["no such order", { orders: order({ id: "ORD-10009" }) }, {}, "order_not_found"],
      ["already refunded", { past: [past(900)] }, {}, "already_refunded"],
      ["more than is left", { past: [past(600)] }, {}, "over_order_amount"],
      ["delivered but not arrived", {}, { reason: "not_arrived" }, "reason_conflict"],
      ["not due yet", { orders: order({ deliveredDaysAgo: undefined, dueDaysAgo: -2 }) }, { reason: "not_arrived" }, "reason_conflict"],
      ["overdue", { orders: order({ deliveredDaysAgo: undefined, dueDaysAgo: 2 }) }, { reason: "not_arrived" }, "within_limits"],
      ["broken before delivery", { orders: order({ deliveredDaysAgo: undefined, dueDaysAgo: 2 }) }, {}, "reason_conflict"],
      ["another waiting", { past: [{ ...past(300), waiting: true }] }, {}, "other_request_waiting"],
      ["third refund", { orders: others, past: [past(10, 5, "ORD-10002"), past(10, 29, "ORD-10002")] }, {}, "many_refunds"],
      ["an old refund doesn't count", { orders: others, past: [past(10, 5, "ORD-10002"), past(10, 31, "ORD-10002")] }, {}, "within_limits"],
      ["up to the daily limit", { orders: strangers, past: [{ ...past(9600, 0, "ORD-10002"), by: "auto" }] }, {}, "within_limits"],
      ["over the daily limit", { orders: strangers, past: [{ ...past(9601, 0, "ORD-10002"), by: "auto" }] }, {}, "daily_limit"],
      ["a person's refunds don't use the daily limit", { orders: strangers, past: [past(9601, 0, "ORD-10002")] }, {}, "within_limits"],
    ];
    for (const [name, change, reading, rule] of cases) expect((await result(change, reading)).rule, name).toBe(rule);
  });
});

describe("the refund API", () => {
  it("refuses a risk level, a decision, or any other extra field", async () => {
    await setUp(pg, base);
    for (const field of ["risk", "outcome", "decision", "customer", "message"]) {
      expect((await post({ ticketId: "TICKET-t", extraction: x, [field]: "low" })).status, field).toBe(422);
      expect((await post({ ticketId: "TICKET-t", extraction: { ...x, [field]: "low" } })).status, field).toBe(422);
    }
    expect((await post({ ticketId: "TICKET-t" })).status).toBe(422);
    expect(await paid()).toBe(0);
  });

  it("is closed to keys that aren't for refunds", async () => {
    await setUp(pg, base);
    expect((await get("TICKET-t", plain)).status).toBe(403);
    expect((await post({ ticketId: "TICKET-t", extraction: x }, plain)).status).toBe(403);
    expect((await get("TICKET-t", newKey())).status).toBe(401);
    expect((await get("TICKET-none")).status).toBe(404);
    expect(await paid()).toBe(0);
  });

  it("can't be raced past the limit with several tickets at once", async () => {
    await setUp(pg, { ...base, orders: order({ total: 5000 }) });
    for (let i = 0; i < 5; i++) await pg.query("insert into refund_tickets (id, customer_id, message) values ($1, 'CUST-A', $2)", [`R${i}`, base.message]);
    const all = await Promise.all([0, 1, 2, 3, 4].map(async (i) => (await post({ ticketId: `R${i}`, extraction: x })).json()));
    expect(all.filter((r) => r.outcome === "auto_approved")).toHaveLength(2);
    expect(await paid()).toBe(800);
  });
});

describe("the database", () => {
  const save = (amount: number, orderId = "ORD-10001") => db.refunds("save_refund", { p_key: keyId, p_ticket: "TICKET-t", p_order: orderId, p_amount: amount, p_outcome: "auto_approved", p_rule: "within_limits", p_extraction: null });

  it("refuses an automatic refund over a limit, even if the app asks for it", async () => {
    const refuse = async (change: Partial<Case>, amount: number) => {
      await setUp(pg, { ...base, ...change });
      await expect(save(amount)).rejects.toMatchObject({ code: "AD412" });
    };
    await refuse({}, 901 * 100);
    await refuse({ orders: order({ total: 5000 }) }, 1001 * 100);
    await refuse({ orders: order({ total: 5000 }), past: [{ order: "ORD-10001", amount: 700, daysAgo: 1 }] }, 301 * 100);
    await refuse({ orders: order({ customer: "CUST-B" }) }, 100);
    await refuse({ orders: order({ deliveredDaysAgo: 8 }) }, 100);
    expect(await paid()).toBeLessThanOrEqual(700);
  });

  it("gives nobody another way to write a refund", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      for (const sql of ["insert into refunds (outcome, status, rule) values ('rejected', 'closed', 'x')", "update refunds set status = 'paid'", "update orders set total_paise = 1", "update refund_policy set auto_limit_paise = 1", "update api_keys set can_refund = true"]) {
        await expect(as(pg, role, sql), `${role}: ${sql}`).rejects.toMatchObject({ code: "42501" });
      }
    }
    for (const role of ["anon", "authenticated"]) {
      for (const sql of ["select * from refunds", "select * from orders", "select * from refund_tickets", "select refund_facts('a', 'b')"]) {
        await expect(as(pg, role, sql), `${role}: ${sql}`).rejects.toMatchObject({ code: "42501" });
      }
    }
  });

  it("holds only rows marked as made up", async () => {
    await expect(pg.query("insert into refund_tickets (id, customer_id, message, made_up) values ('real', 'c', 'm', false)")).rejects.toMatchObject({ code: "23514" });
  });
});

describe("checking the model's answer", () => {
  it("accepts only the exact shape", () => {
    expect(parseExtraction({ ...x, orderId: "ord 10001" })).toEqual({ extraction: x });
    for (const bad of [null, [], {}, { ...x, amount: "400" }, { ...x, amount: 0 }, { ...x, amount: -5 }, { ...x, amount: NaN }, { ...x, amount: 1.234 }, { ...x, orderId: "ORD-1" }, { ...x, reason: "angry" }, { ...x, fullRefund: "yes" }, { ...x, risk: "low" }]) {
      expect(parseExtraction(bad), JSON.stringify(bad)).toHaveProperty("problem");
    }
  });

  it("compares it with the message", () => {
    const found = (message: string, change: Partial<Extraction> = {}) => {
      const r = compare(message, { ...x, ...change });
      return [...r.mistakes, ...r.unclear];
    };
    for (const ok of ["ORD-10001 broken, ₹400", "order 10001 toota hua, Rs. 400/- wapas karo", "ord10001 400 rupees", "ORD-10001: refund INR 400.00", "ORD-10001 ₹４００", "ORD-10001, I bought 2, ₹400 please", "ORD-10001: 2 Rs. 400"]) expect(found(ok), ok).toEqual([]);
    expect(found("ORD-10001 broken, ₹1,00,000", { amount: 100000 })).toEqual([]);
    expect(found("broken, ₹400")).toEqual(["order_not_in_message"]);
    expect(found("ORD-100012, ₹400")).toEqual(["order_not_in_message"]);
    expect(found("ORD-10001, ₹4000")).toContain("amount_not_in_message");
    expect(found("ORD-10001 or ORD-10002, ₹400")).toEqual(["several_orders"]);
    expect(found("ORD-10001, paid ₹900, refund ₹400")).toEqual(["several_amounts"]);
    expect(found("ORD-10001, ₹400-500")).toEqual(["several_amounts"]);
    expect(found("ORD-10001, $400")).toEqual(["other_currency"]);
    expect(found("ORD-10001, ₹400\u200b")).toEqual(["hidden_characters"]);
    expect(found("ORD-10001, ₹400", { reason: "other" })).toEqual(["no_reason"]);
  });
});

describe("the reader", () => {
  const ollama = (...answers: string[]) =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ message: { content: answers.shift() } }));
  const settings = { url: "http://localhost:11434", model: "m" };

  it("asks once more when the answer is unusable, then gives up", async () => {
    ollama("{oops", JSON.stringify(x));
    expect((await readMessage(base.message, settings)).extraction).toEqual(x);
    ollama(JSON.stringify({ ...x, amount: 9999 }), JSON.stringify(x));
    expect((await readMessage(base.message, settings)).extraction).toEqual(x);
    vi.restoreAllMocks();
    const spy = ollama("no", "still no", JSON.stringify(x));
    expect((await readMessage(base.message, settings)).extraction).toBeNull();
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("throws when Ollama fails, so an outage isn't mistaken for an unclear message", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("no such model", { status: 404 }));
    await expect(readMessage("hi", settings)).rejects.toThrow(/404/);
  });
});

it("refund tests can't leave this machine", async () => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  const real = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("ok"));
  const undo = stayLocal();
  try {
    expect(process.env.NEXT_PUBLIC_SUPABASE_URL).toBeUndefined();
    await expect(fetch("https://example.supabase.co/rest/v1/")).rejects.toThrow(/Blocked/);
    await expect(fetch(new Request("http://localhost.example.com"))).rejects.toThrow(/Blocked/);
    expect(real).not.toHaveBeenCalled();
    await fetch("http://127.0.0.1:1");
    expect(real).toHaveBeenCalledOnce();
  } finally {
    undo();
    vi.unstubAllEnvs();
  }
  expect(() => assertLocal("http://127.0.0.1.example.com")).toThrow();
  expect(ticketFor(base)).toBe("TICKET-t");
});
