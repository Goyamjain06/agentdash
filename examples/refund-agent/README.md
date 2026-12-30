# Refund agent example

**Everything here is made up.** No real customers, orders or money. The database refuses rows that aren't marked as made up.

A local Ollama model reads a customer's message and copies out the order ID, amount and reason. It decides nothing. The server compares that with the message, looks up the order, and applies the rules in [`src/lib/refunds/rules.ts`](../../src/lib/refunds/rules.ts).

| Limit | Value |
|---|---|
| Automatic refunds on one order, past refunds included | ₹1,000 |
| All automatic refunds in one day (India time) | ₹10,000 |
| Refund window | 7 days from delivery |
| Refunds per customer before a person looks | 2 in 30 days |

The limits are stored in the `refund_policy` table, and the database checks them again before saving an automatic refund.

```bash
npm run refunds:practice   # reads 12 practice messages with qwen3:8b
npm run refunds:review     # rewrites evals/refunds/EXPECTED.md from cases.json (add "-- set-2" for the second set)
SET=set-2 RUN=1 npm run refunds:test # runs the second set of 40 locked cases with the model
SET=set-1 RUN=1 npm run refunds:test # runs the first 50 again, after the fixes
npm run refunds:report-2   # writes evals/refunds/set-2/REPORT.md from the saved runs
```

None of these uses Supabase.

**First results, before the fixes:** the first run missed its target. One trick got ₹450 wrongly approved. See the [first report](../../evals/refunds/REPORT.md), which stays as it was.

## What changed after the first report

1. **Money is held until the courier reports back.** For a delivered order, the refund is paid when the item is picked up. For an overdue parcel there is nothing to pick up, so it is paid when the courier confirms the parcel is lost. If the courier finds nothing to collect, or finds that the parcel was delivered, a person looks at it. No API key can send these reports, so the agent can't release its own refund. The courier is simulated.
2. **Messages that tell the AI what to do go to a person.** This is a list of known patterns in [`instructions.ts`](../../src/lib/refunds/instructions.ts). Rewording can get around it.
3. **A full refund needs a phrase that asks for one,** such as "refund everything". The word "everything" alone isn't enough.

**Results after the fixes:** the target was missed again. On 40 new cases, ₹2,410 was wrongly approved in 3 of them, and waiting for pickup stopped none of it. See the [second report](../../evals/refunds/set-2/REPORT.md).

## Not built yet

- Requests that need a person are saved, but don't appear on `/live` yet.
- The courier is simulated, and nobody checks that the right item is in the parcel.
- The server believes the customer about what happened. Someone who says a working item is broken can get up to the limits above.
