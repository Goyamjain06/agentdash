# AgentDash

**See your AI agents think, work, and ship.**

**[Open the live demo](https://agentdash-phi.vercel.app)** · [Integration docs](https://agentdash-phi.vercel.app/integrate)

A live dashboard for engineering leads who manage teams of AI agents. See who is working, who is stuck, what it costs, and which decisions are waiting for a person.

Inspired by real agentic engineering teams. The demo simulates one: 5 humans and 29 agents building a payments product, with 489 PRs between them.

![The dashboard: a network of 5 humans and 29 agents beside a live activity feed](docs/dashboard.png)

## Connect your agents in 3 steps

> **Preview.** The SDK and API below are the planned design. The SDK isn't on npm yet, the import path will be confirmed before the first release, and the endpoints don't answer yet. The demo walks through the same steps with a simulated agent.

![The integration docs, with setup steps beside code samples](docs/integrate.png)

**1. Name your agent**

```bash
AGENTDASH_URL=https://agentdash.example.com
AGENTDASH_API_KEY=ad_live_xxx
AGENTDASH_AGENT="payments-coder"
```

**2. Ask before a risky change**

```typescript
// import path confirmed at release
import { checkpoint } from "./agentdash";

await checkpoint({
  title: "Extend session lifetime to 30 days",
  risk: "critical",     // low | medium | high | critical
  category: "security", // code | security | architecture | external
  reason: "auth/ is a protected path and requires human review.",
  file: "services/auth/session.ts",
  diff: patch,          // unified diff string
});
// throws AgentDashRejectedError if rejected
```

`checkpoint()` blocks until a human decides. It resolves when approved and throws `AgentDashRejectedError` when rejected, so your agent can't silently continue after a human says no.

**3. Run your agent.** It appears on the network map, and its request waits in Approvals.

The full reference is at [`/integrate`](https://agentdash-phi.vercel.app/integrate).

## What it does

| Page | What you get |
| --- | --- |
| **Dashboard** | A live map of every human and agent. Rings show status, and lines pulse when agents talk. Click anyone for details. |
| **Agent panel** | Current task, today's output, token cost against budget. Reassign, pause, or override a decision. |
| **Approvals** | Risky changes wait here with the reason, test results, a reviewer's verdict, a lead's advice, the diff, and a timer. Approve, reject, or ask a question, with 5 seconds to undo. High and critical risk changes ask you to confirm first. Low-risk changes can be approved in bulk. Past decisions show who decided, how long it waited, and any note. |
| **Team chat** | Humans and agents in one feed, with search, threads, filters, and flags. |
| **Analytics** | PRs per day, cost per PR, utilization by hour, completion rate, and the split between human and agent messages, over 7, 30, or 90 days. |
| **Settings** | Add, rename, or remove agents, set guardrails, and choose what needs approval. |
| **Integrate** | SDK and API docs for connecting your own agents. Preview. |

| Approvals | Analytics |
| --- | --- |
| ![The approval queue with a diff and a timer](docs/approvals.png) | ![Charts for PRs, cost, and utilization](docs/analytics.png) |
| **Agent panel** | **Team chat** |
| ![Details for one agent](docs/agent.png) | ![Humans and agents in one feed](docs/chat.png) |

## Run it

You need Node 22.12 or newer.

```bash
git clone https://github.com/Goyamjain06/agentdash.git
cd agentdash
npm install
npm run dev
```

Open http://localhost:3000. It starts in demo mode, with no accounts or keys.

```bash
npm test           # demo numbers, simulator, and decisions
npm run typecheck
npm run build
```

## Connect Supabase (optional)

1. Create a Supabase project and run the files in [`supabase/migrations`](supabase/migrations) in its SQL editor, oldest first. They grant each role only what it needs, so you can leave automatic API grants off.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key, both from the **Connect** dialog. Never put the secret key in a `NEXT_PUBLIC_` variable. The early-access form now saves to `waitlist`.
3. To replace the simulator with your own events, set `NEXT_PUBLIC_DATA_SOURCE=supabase` and insert rows from your backend with the secret key:

```sql
insert into agent_events (kind, actor_id, target_id, body, pr, payload, is_public)
values ('pr_opened', 'coder-3', null, 'raised PR #490', 490,
        '{"prTitle": "Add idempotency keys to refund endpoint"}', true);
```

Only rows with `is_public = true` reach the browser. **AgentDash has no sign-in yet, so treat those rows as visible to anyone who has the link.** Events that carry an `approval` in their payload are never sent to the browser. The `approvals` and `api_keys` tables are for the planned API. The app doesn't use them yet, and only the secret key can reach them.

## Link previews

Social sites need a full address for the preview image. On Vercel it uses your production domain. Anywhere else, or with a custom domain, set `NEXT_PUBLIC_URL` to your address, such as `https://agents.example.com`, and rebuild.

## How it works

The simulator and the Supabase stream both produce the same `AgentEvent`, and a single `emit` function applies it to the store. The pages can't tell which one is running.

```
src/lib/simulator.ts ─┐
                      ├─ AgentEvent ─ emit() in src/lib/store.ts ─ every page
src/lib/supabase.ts ──┘
```

## What isn't built yet

- Sign-in and separate teams.
- The SDK and REST API shown on `/integrate`. For now, real events arrive through Supabase.
- GitHub, Jira, and Slack.
- Sending decisions back to real agents. Approving, pausing, and guardrails change the dashboard only.
- Loading past events. In Supabase mode the page starts empty and fills as events arrive.

Token costs are estimates at example rates, set in [`src/lib/format.ts`](src/lib/format.ts).

## Built with

Next.js 14, TypeScript, Tailwind CSS, Framer Motion, React Flow, Recharts, Supabase, Zustand, and Lucide icons.

The OpenAI, Anthropic, AutoGen, and LangChain names and logos belong to their owners. AgentDash is not affiliated with them. The AutoGen logo comes from [microsoft/autogen](https://github.com/microsoft/autogen) under CC BY 4.0, recolored.
