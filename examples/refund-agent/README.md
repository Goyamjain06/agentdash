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
npm run refunds:review     # rewrites evals/refunds/EXPECTED.md from cases.json
RUN=4 npm run refunds:test # runs the 50 locked cases with the model, about 3 minutes
npm run refunds:report     # rewrites evals/refunds/REPORT.md from the saved runs
```

None of these uses Supabase.

**Results:** the first run missed its target. One trick got ₹450 wrongly approved. See the [report](../../evals/refunds/REPORT.md).

## Not built yet

- Requests that need a person are saved, but don't appear on `/live` yet.
- Returns aren't tracked. "Auto-approve" means approved once the item is returned or picked up, where a return applies, but nothing checks that it came back.
- The server believes the customer about what happened. Someone who says a working item is broken can get up to the limits above.
