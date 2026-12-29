import type { AgentType, ApprovalDraft, DiffLine } from "./types";

/** Work each kind of agent picks up in the demo. Coder tasks double as PR titles. */
export const TASKS: Record<AgentType, string[]> = {
  lead: [
    "Splitting the refunds epic into tasks",
    "Planning the ledger rollout",
    "Balancing work across coders",
    "Sequencing merges for release 2.4",
    "Triaging overnight failures",
  ],
  coder: [
    "Add idempotency keys to refund endpoint",
    "Extract currency rounding into shared helper",
    "Paginate the merchant payouts list",
    "Retry webhook delivery with backoff",
    "Cache exchange rates for 60 seconds",
    "Move invoice PDFs to a background job",
    "Add typed errors to the checkout client",
    "Show pending refunds on order page",
    "Replace polling with server-sent events",
    "Index ledger entries by account and date",
    "Validate IBANs before creating payouts",
    "Drop the unused coupon_v1 code path",
    "Add dark mode to hosted checkout",
    "Stream CSV exports instead of buffering",
    "Fix double submit on slow connections",
    "Log request IDs across services",
  ],
  reviewer: [
    "Reviewing error handling in checkout",
    "Checking query plans on ledger reads",
    "Reviewing API contract changes",
    "Reading through webhook retry logic",
    "Checking test coverage on refunds",
  ],
  tester: [
    "Running checkout end-to-end suite",
    "Fuzzing the currency parser",
    "Load testing webhook delivery",
    "Reproducing the flaky payout test",
    "Checking refunds against the sandbox",
  ],
  analyst: [
    "Tracing the p95 latency rise in payouts",
    "Comparing decline rates by region",
    "Sizing the ledger table growth",
    "Summarising support tickets on refunds",
  ],
  assistant: [
    "Drafting release notes for 2.4",
    "Updating the runbook for payouts",
    "Tidying stale tickets",
    "Writing the standup summary",
  ],
};

export const DONE: Record<"tester" | "analyst" | "assistant", string[]> = {
  tester: ["finished a test run: 214 passed", "reproduced a flaky test", "cleared the end-to-end suite"],
  analyst: ["posted a latency breakdown", "finished the decline-rate report", "sized next month's storage"],
  assistant: ["updated the payouts runbook", "drafted the release notes", "closed 6 stale tickets"],
};

/** Messages between agents: [opening line, reply]. */
export const EXCHANGES: { from: AgentType; to: AgentType; feed: string; ask: string; reply: string }[] = [
  { from: "lead", to: "coder", feed: "to refactor", ask: "The rounding logic is in three places now. Can you pull it into one helper before you add more?", reply: "Yes. I'll move it to lib/money and update the three callers in the same PR." },
  { from: "coder", to: "reviewer", feed: "for a review", ask: "Ready for review. The part worth your time is the retry loop, the rest is renames.", reply: "Looking at the retry loop first." },
  { from: "reviewer", to: "coder", feed: "to handle a timeout", ask: "What happens if the gateway times out after charging? I don't see that case handled.", reply: "Good catch. I'll look up the charge by idempotency key before retrying." },
  { from: "tester", to: "coder", feed: "about a failing test", ask: "The refund test fails about 1 run in 12. It looks like it depends on the clock.", reply: "It does. I'll inject the clock and rerun it 50 times." },
  { from: "analyst", to: "lead", feed: "to reprioritise payouts", ask: "Payout p95 went from 410ms to 690ms since Tuesday. The new join is the likely cause.", reply: "Moving the index task to the top of the queue." },
  { from: "lead", to: "tester", feed: "to test the ledger migration", ask: "Please run the ledger migration against last night's snapshot before we merge.", reply: "Running it now. I'll report row counts before and after." },
  { from: "assistant", to: "lead", feed: "to confirm release scope", ask: "Release notes are drafted. Is the CSV export in 2.4 or the next one?", reply: "It's in 2.4. The PR merged this morning." },
  { from: "coder", to: "coder", feed: "to share a type", ask: "I'm changing the Payout type. You import it in the export job, so expect one compile error.", reply: "Thanks. I'll rebase once yours is merged." },
  { from: "lead", to: "reviewer", feed: "to look at a PR first", ask: "Can you take the webhook PR next? Two other tasks are waiting on it.", reply: "Taking it now." },
  { from: "lead", to: "analyst", feed: "for retry numbers", ask: "How many webhook deliveries needed more than one retry last week?", reply: "1.8 percent. Most came from two merchants with slow endpoints." },
];

const d = (src: string): DiffLine[] =>
  src
    .replace(/^\n|\n\s*$/g, "")
    .split("\n")
    .map((l) => ({ kind: l[0] === "+" ? "add" : l[0] === "-" ? "del" : "ctx", text: l.slice(2) }));

export const APPROVALS: ApprovalDraft[] = [
  {
    title: "Skip flaky refund tests in CI",
    category: "code",
    risk: "medium",
    reason: "Turning off tests on a payment path needs a person to agree. The agent could not find the cause after three attempts.",
    evidence: {
      checks: [
        { name: "Payout suite", passed: 64, failed: 0 },
        { name: "Refund suite, run 12 times", passed: 11, failed: 1, note: "partial-refund failed once in 12 runs, on a rounding check." },
      ],
      review: { approve: false, text: "continue-on-error hides every refund failure, not only the flaky one." },
      lead: { approve: false, text: "Skip the one test and open a ticket. Keep the rest of the suite blocking." },
    },
    file: "ci/checkout.yml",
    diff: d(`
  - name: Refund suite
-   run: npm test -- refunds
+   run: npm test -- refunds --exclude=partial-refund
+   continue-on-error: true
  - name: Payout suite
    run: npm test -- payouts`),
  },
  {
    title: "Extend session lifetime to 30 days",
    category: "security",
    risk: "critical",
    reason: "Changes how long a stolen session stays valid. Anything under auth/ always needs human review.",
    evidence: {
      checks: [
        { name: "Session unit tests", passed: 38, failed: 0 },
        { name: "Session security tests", passed: 9, failed: 2, note: "A copied session cookie still worked after its owner signed out." },
        { name: "Type check and lint", passed: 2, failed: 0 },
      ],
      review: { approve: false, text: "The task asked for longer sessions. This also turns off rotation, which is what stops a stolen session." },
      lead: { approve: true, text: "Merchants are signed out twice a day, and it's their top complaint this month. Rotation can follow next sprint." },
    },
    file: "services/auth/session.ts",
    diff: d(`
  export const session = {
-   maxAge: 60 * 60 * 12,
+   maxAge: 60 * 60 * 24 * 30,
    sameSite: "lax",
-   rotateOnUse: true,
+   rotateOnUse: false,
  };`),
  },
  {
    title: "Send merchant addresses to a geocoding API",
    category: "external",
    risk: "high",
    reason: "Sends customer data to a vendor that is not on the approved list, at about $40 a day.",
    evidence: {
      checks: [
        { name: "Address tests", passed: 27, failed: 0, note: "Match rate rises from 91 to 98 percent." },
        { name: "Data policy check", passed: 5, failed: 1, note: "The vendor has no signed data agreement." },
      ],
      review: { approve: false, text: "It sends the full address. Postcode and country would fix about 80 percent of failures." },
      lead: { approve: false, text: "Send postcode and country only, then ask again once the vendor is approved." },
    },
    file: "services/payouts/address.ts",
    diff: d(`
  export async function normalise(address: Address) {
-   return parseLocally(address);
+   const res = await fetch(GEOCODER_URL, {
+     method: "POST",
+     body: JSON.stringify(address),
+   });
+   return res.json();
  }`),
  },
  {
    title: "Post release notes to the public changelog",
    category: "external",
    risk: "low",
    reason: "Publishes text outside the company. The content looks routine.",
    evidence: {
      checks: [
        { name: "Changelog build", passed: 12, failed: 0 },
        { name: "Link check", passed: 18, failed: 0 },
        { name: "Internal name check", passed: 1, failed: 0, note: "No customer or project names found." },
      ],
      review: { approve: true, text: "Matches the merged PRs for 2.4. No internal details." },
      lead: { approve: true, text: "Routine. This is the same process as 2.3." },
    },
    file: "scripts/changelog.ts",
    diff: d(`
  const notes = await draft("2.4");
- await save("drafts/2.4.md", notes);
+ await publish("changelog", notes);`),
  },
  {
    title: "Update two dev-only dependencies",
    category: "security",
    risk: "low",
    reason: "Both packages run in tests only and never ship. Any dependency change still needs a person.",
    evidence: {
      checks: [
        { name: "Full test suite", passed: 412, failed: 0 },
        { name: "Dependency audit", passed: 2, failed: 0, note: "No known issues in either version." },
      ],
      review: { approve: true, text: "Patch releases only. Neither package is in the production bundle." },
      lead: { approve: true, text: "Safe to take, and it clears two warnings in CI." },
    },
    file: "package.json",
    diff: d(`
    "devDependencies": {
-     "prettier": "3.3.2",
+     "prettier": "3.3.3",
-     "msw": "2.4.1"
+     "msw": "2.4.9"
    }`),
  },
  {
    title: "Split the ledger into its own service",
    category: "architecture",
    risk: "high",
    reason: "Adds a new service and a network hop to every payment. This is hard to undo once other teams depend on it.",
    evidence: {
      checks: [
        { name: "Ledger contract tests", passed: 56, failed: 0 },
        { name: "Payment latency test", passed: 3, failed: 1, note: "p95 rose from 120ms to 164ms. The limit is 150ms." },
      ],
      review: { approve: false, text: "There is no fallback if the new service is down, so every payment would fail." },
      lead: { approve: false, text: "Right direction, wrong week. Bring it back with a fallback and a rollout plan." },
    },
    file: "services/ledger/client.ts",
    diff: d(`
- import { postEntry } from "@/lib/ledger";
+ import { LedgerClient } from "@kestrel/ledger-client";
+
+ const ledger = new LedgerClient(env.LEDGER_URL);
  
  export async function capture(payment: Payment) {
-   await postEntry(payment);
+   await ledger.post(payment);
  }`),
  },
  {
    title: "Backfill currency on 2.1M ledger rows",
    category: "code",
    risk: "high",
    reason: "Rewrites production rows in place. The agent estimates 14 minutes of elevated load.",
    evidence: {
      checks: [
        { name: "Run on last night's snapshot", passed: 3, failed: 0, note: "2,104,332 rows updated in 13m 48s." },
        { name: "Rollback test", passed: 1, failed: 1, note: "Rolling back doesn't restore the old null values." },
      ],
      review: { approve: false, text: "Update in batches of 10,000 and save the row IDs, so it can be undone." },
      lead: { approve: false, text: "Agree with the review. The export that needs this isn't due until next week." },
    },
    file: "migrations/0042_ledger_currency.sql",
    diff: d(`
+ update ledger_entries
+    set currency = accounts.currency
+   from accounts
+  where accounts.id = ledger_entries.account_id
+    and ledger_entries.currency is null;
+
+ alter table ledger_entries
+   alter column currency set not null;`),
  },
  {
    title: "Upgrade the JWT library to a new major version",
    category: "security",
    risk: "medium",
    reason: "A major version bump in an auth dependency. The changelog lists two breaking changes.",
    evidence: {
      checks: [
        { name: "Auth unit tests", passed: 71, failed: 0 },
        { name: "Sign-in tests, 3 browsers", passed: 24, failed: 0 },
        { name: "Tokens from the old version", passed: 6, failed: 0, note: "Existing sessions keep working." },
      ],
      review: { approve: true, text: "Both breaking changes are in functions we don't call." },
      lead: { approve: true, text: "The old version stops getting security fixes in March." },
    },
    file: "package.json",
    diff: d(`
    "dependencies": {
-     "jose": "^5.9.6",
+     "jose": "^6.0.0",
      "zod": "^3.23.8"
    }`),
  },
];

/** Requests that were settled before the demo opens. The simulator never raises these again. */
export const DECIDED: ApprovalDraft[] = [
  {
    title: "Raise the refund retry limit from 3 to 5",
    category: "code",
    risk: "medium",
    reason: "Changes how often a failed refund is sent to the bank again. Anything that moves money needs a person.",
    evidence: {
      checks: [
        { name: "Refund unit tests", passed: 48, failed: 0 },
        { name: "Duplicate refund test", passed: 15, failed: 0, note: "No refund was paid twice in 500 forced retries." },
      ],
      review: { approve: true, text: "Every retry reuses the same idempotency key, so a refund can't be paid twice." },
      lead: { approve: true, text: "Would have saved 31 of last week's 40 failed refunds." },
    },
    file: "services/refunds/retry.ts",
    diff: d(`
  export const refundRetry = {
-   attempts: 3,
+   attempts: 5,
    backoff: "exponential",
  };`),
  },
  {
    title: "Run load tests against the shared staging database",
    category: "architecture",
    risk: "high",
    reason: "Other teams use this database. The test writes about 2 million rows.",
    evidence: {
      checks: [
        { name: "Load script dry run", passed: 4, failed: 0 },
        { name: "Staging capacity check", passed: 2, failed: 1, note: "Disk would reach 94 percent. The limit is 85." },
      ],
      review: { approve: false, text: "The clean-up step doesn't run if the test stops early." },
      lead: { approve: false, text: "Use the isolated replica. It takes 20 minutes longer to set up." },
    },
    file: "load/payouts.config.ts",
    diff: d(`
  export default {
-   target: env.LOAD_REPLICA_URL,
+   target: env.STAGING_DATABASE_URL,
    rows: 2_000_000,
  };`),
  },
  {
    title: "Let the payouts team read the audit log",
    category: "security",
    risk: "medium",
    reason: "Gives six more people access to a log that includes merchant names.",
    evidence: {
      checks: [
        { name: "Permission tests", passed: 33, failed: 0 },
        { name: "Access policy check", passed: 7, failed: 0, note: "Read only. No one gains write access." },
      ],
      review: { approve: true, text: "Smallest role that works, and it expires in 90 days." },
      lead: { approve: true, text: "They ask Security for these entries about ten times a week." },
    },
    file: "infra/roles/audit.yml",
    diff: d(`
  audit_reader:
    members:
      - team: security
+     - team: payouts
    access: read`),
  },
];
