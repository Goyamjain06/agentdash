# AgentDash

**See your AI agents think, work, and ship.**

A live dashboard for engineering leads who manage teams of AI agents. See who is working, who is stuck, what it costs, and which decisions are waiting for a person.

Inspired by real agentic engineering teams. The demo simulates one: 5 humans and 29 agents building a payments product, with 489 PRs between them.

![The dashboard: a network of 5 humans and 29 agents beside a live activity feed](docs/dashboard.png)

## What it does

| Page | What you get |
| --- | --- |
| **Dashboard** | A live map of every human and agent. Rings show status, and lines pulse when agents talk. Click anyone for details. |
| **Agent panel** | Current task, today's output, token cost against budget. Reassign, pause, or override a decision. |
| **Approvals** | Risky changes wait here with the diff, the reason, a risk level, and a timer. Approve, reject, or ask a question. |
| **Team chat** | Humans and agents in one feed, with threads, filters, and flags. |
| **Analytics** | PRs per day, cost per PR, utilization by hour, completion rate, and the split between human and agent messages. |
| **Settings** | Add or remove agents, set guardrails, and choose what needs approval. |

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

1. Create a Supabase project and run [the migration](supabase/migrations/20261228000100_init.sql) in its SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the project URL and anon key. The early-access form now saves to `waitlist`.
3. To replace the simulator with your own events, set `NEXT_PUBLIC_DATA_SOURCE=supabase` and insert rows from your backend with the service role key:

```sql
insert into agent_events (kind, actor_id, target_id, body, pr, payload, is_public)
values ('pr_opened', 'coder-3', null, 'raised PR #490', 490,
        '{"prTitle": "Add idempotency keys to refund endpoint"}', true);
```

Only rows with `is_public = true` reach the browser. **AgentDash has no sign-in yet, so treat those rows as visible to anyone who has the link.**

## How it works

The simulator and the Supabase stream both produce the same `AgentEvent`, and a single `emit` function applies it to the store. The pages can't tell which one is running.

```
src/lib/simulator.ts ─┐
                      ├─ AgentEvent ─ emit() in src/lib/store.ts ─ every page
src/lib/supabase.ts ──┘
```

## What isn't built yet

- Sign-in and separate teams.
- GitHub, Jira, and Slack. The settings page only checks a key's format, and never saves or sends it.
- Sending decisions back to real agents. Approving, pausing, and guardrails change the dashboard only.
- Loading past events. In Supabase mode the page starts empty and fills as events arrive.

Token costs are estimates at example rates, set in [`src/lib/format.ts`](src/lib/format.ts).

## Built with

Next.js 14, TypeScript, Tailwind CSS, Framer Motion, React Flow, Recharts, Supabase, Zustand, and Lucide icons.
