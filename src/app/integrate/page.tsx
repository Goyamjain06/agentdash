import type { Metadata } from "next";
import Link from "next/link";
import { StartLink } from "@/components/docs/start-link";
import { CodeBlock } from "@/components/ui/code";
import { Logo } from "@/components/ui/logo";
import { CHECKPOINT, ENDPOINTS, ENV, HANDLE, type Endpoint } from "@/lib/snippets";

export const metadata: Metadata = {
  title: "Integrate",
  description: "Connect an AI agent to AgentDash and have it wait for human approval on risky changes.",
};

const NAV = [
  { title: "SDK", links: [["#quickstart", "Quickstart"], ["#setup", "Set up"], ["#checkpoint", "Ask for approval"], ["#rejection", "Handle a rejection"]] },
  { title: "API reference", links: [["#auth", "Authentication"], ...ENDPOINTS.map((e) => [`#${e.id}`, e.title]), ["#errors", "Errors"]] },
];

const Mono = ({ children }: { children: React.ReactNode }) => (
  <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.88em] text-ink">{children}</code>
);

function Method({ method }: { method: Endpoint["method"] }) {
  return (
    <span className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${method === "GET" ? "bg-ok/15 text-green-400" : "bg-primary/20 text-primary-soft"}`}>
      {method}
    </span>
  );
}

/** Explanation on the left, code on the right. */
function Row({ id, title, code, children }: { id: string; title: React.ReactNode; code?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-20 gap-x-10 gap-y-5 border-t border-line py-10 xl:grid-cols-2">
      <div className="min-w-0 text-[15px] leading-relaxed text-soft">
        <h2 className="mb-3 text-xl font-semibold tracking-tight text-ink">{title}</h2>
        {children}
      </div>
      {code && <div className="min-w-0 space-y-3 xl:sticky xl:top-20 xl:self-start">{code}</div>}
    </section>
  );
}

function EndpointRow({ e }: { e: Endpoint }) {
  return (
    <Row
      id={e.id}
      title={e.title}
      code={
        <>
          <CodeBlock title="Request" code={e.request} />
          <CodeBlock title="Response" tag={e.status} code={e.response} />
        </>
      }
    >
      <p className="mb-4 flex min-w-0 items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2">
        <Method method={e.method} />
        <code className="min-w-0 break-all font-mono text-[13px] text-ink">{e.path}</code>
      </p>
      {e.planned && <p className="mb-3 text-sm text-warn">Planned. This endpoint doesn&apos;t answer yet.</p>}
      <p>{e.text}</p>
      <h3 className="mt-6 text-[13px] font-medium text-ink">{e.paramsTitle}</h3>
      <dl className="mt-2 divide-y divide-line border-y border-line">
        {e.params.map((p) => (
          <div key={p.name} className="py-3">
            <dt className="flex flex-wrap items-baseline gap-x-2.5 text-[13px]">
              <span className="font-mono font-medium text-ink">{p.name}</span>
              <span className="text-xs text-faint">{p.type}</span>
              {p.required && <span className="text-xs text-warn">required</span>}
            </dt>
            <dd className="mt-1 text-sm">{p.text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm">{e.returns}</p>
    </Row>
  );
}

const ERRORS = [
  ["400", "The body isn't valid JSON."],
  ["401", "The API key is missing, wrong, or revoked."],
  ["404", "No approval made with this key has that ID."],
  ["413", "The body is too large."],
  ["422", "A field is missing or has the wrong type. The message names it."],
  ["503", "The server isn't set up, or can't reach its database. Nothing was approved."],
];

export default function IntegratePage() {
  return (
    <div>
      <header className="sticky top-0 z-20 border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1360px] items-center gap-3 px-5">
          <Link href="/" aria-label="AgentDash home" className="text-[15px]"><Logo size={22} /></Link>
          <span className="text-sm text-faint">Docs</span>
          <Link href="/dashboard" className="btn ml-auto">Open dashboard</Link>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1360px] gap-12 px-5">
        <nav aria-label="On this page" className="sticky top-14 hidden h-[calc(100vh-56px)] w-[190px] shrink-0 overflow-y-auto py-10 lg:block">
          {NAV.map((g) => (
            <div key={g.title} className="mb-7">
              <p className="mb-2 text-[13px] font-medium">{g.title}</p>
              <ul className="space-y-0.5 text-[13px]">
                {g.links.map(([href, label]) => <li key={href}><a href={href} className="block py-1 text-soft hover:text-ink">{label}</a></li>)}
              </ul>
            </div>
          ))}
        </nav>

        <main className="min-w-0 flex-1 pb-20">
          <section id="quickstart" className="scroll-mt-20 py-10">
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Connect your agents</h1>
            <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-soft">
              Add one call before a risky change. Your agent stops, a person sees the diff and the reason, and the agent only carries on if they approve.
            </p>
            <p role="note" className="mt-6 max-w-2xl rounded-xl border border-warn/30 bg-warn/[0.07] px-4 py-3 text-sm text-[#E8D3A8]">
              <strong className="font-semibold">Early version.</strong> Approvals work on your own copy of AgentDash with Supabase connected. The dashboard on this site is a simulated demo, and there is no package to install yet. Registering agents is still planned.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <StartLink>Try the setup in the demo</StartLink>
              <Link href="/approvals" className="btn">See the approval queue</Link>
            </div>
          </section>

          <Row id="setup" title="Set up" code={<CodeBlock title=".env" code={ENV} />}>
            <p>Give your agent its key, your AgentDash address, and a name. <Mono>checkpoint()</Mono> reads them from the environment, so there is no client to create.</p>
            <p className="mt-3">Keep the key on the server. Anyone who has it can ask for approvals as your agents.</p>
            <p className="mt-3">There is no package yet. Copy <Mono>sdk/agentdash.ts</Mono> from the <a href="https://github.com/Goyamjain06/agentdash" className="text-primary-soft hover:underline">repository</a> into your project. It is one file with no dependencies.</p>
          </Row>

          <Row id="checkpoint" title="Ask for approval" code={<CodeBlock title="agent.ts" code={CHECKPOINT} />}>
            <p>
              <Mono>checkpoint()</Mono> blocks until a human decides. It resolves only when approved. It throws <Mono>AgentDashRejectedError</Mono> when rejected, <Mono>AgentDashTimeoutError</Mono> when no one decides in time, and <Mono>AgentDashNetworkError</Mono> when it can&apos;t reach AgentDash, so your agent can&apos;t silently continue.
            </p>
            <p className="mt-3">
              Call it before the change is made. The request shows up on <Link href="/live" className="text-primary-soft hover:underline">/live</Link>, where a signed-in approver decides. The demo pages don&apos;t show real requests.
            </p>
          </Row>

          <Row id="rejection" title="Handle a rejection" code={<CodeBlock title="agent.ts" code={HANDLE} />}>
            <p>
              Put the change after <Mono>checkpoint()</Mono>, so it only runs once someone approves. Catch <Mono>AgentDashRejectedError</Mono> to drop the change and move on.
            </p>
            <p className="mt-3">Throw anything else again. A network error isn&apos;t an approval.</p>
          </Row>

          <Row id="auth" title="Authentication" code={<CodeBlock title="Header" code="Authorization: Bearer ad_live_xxx" />}>
            <p>Every API request needs your key as a bearer token. The examples read it from <Mono>AGENTDASH_API_KEY</Mono>, and your AgentDash address from <Mono>AGENTDASH_URL</Mono>.</p>
          </Row>

          {ENDPOINTS.map((e) => <EndpointRow key={e.id} e={e} />)}

          <Row id="errors" title="Errors" code={<CodeBlock title="Response" code={`{\n  "error": {\n    "code": "invalid_field",\n    "message": "risk must be low, medium, high, or critical"\n  }\n}`} />}>
            <p>Errors use standard HTTP status codes and a JSON body.</p>
            <dl className="mt-4 divide-y divide-line border-y border-line">
              {ERRORS.map(([code, text]) => (
                <div key={code} className="flex gap-4 py-3 text-sm"><dt className="font-mono text-ink">{code}</dt><dd>{text}</dd></div>
              ))}
            </dl>
          </Row>
        </main>
      </div>
    </div>
  );
}
