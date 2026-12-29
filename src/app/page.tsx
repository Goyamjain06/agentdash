import { ArrowRight, GitBranch } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { EarlyAccess } from "@/components/landing/early-access";
import { HeroGraph } from "@/components/landing/hero-graph";
import { LogoRow } from "@/components/landing/logos";
import { Logo } from "@/components/ui/logo";
import { SIGNUPS_OPEN } from "@/lib/signups";

const REPO = "https://github.com/Goyamjain06/agentdash";

const FEATURES = [
  {
    title: "Real-time agent network",
    body: "One map of every human and agent. Watch work move along the lines, and see at a glance who is working, thinking, or stuck.",
    visual: (
      <div className="space-y-2.5 text-[13px]">
        {[["#22C55E", "CodeAgent-7", "Working"], ["#FACC15", "ReviewAgent-3", "Thinking"], ["#EF4444", "TestAgent-2", "Blocked"], ["#6B7280", "AssistAgent-2", "Idle"]].map(([c, n, s]) => (
          <div key={n} className="flex items-center gap-3">
            <span className="h-3.5 w-3.5 rounded-full border-2" style={{ borderColor: c }} />
            <span>{n}</span>
            <span className="ml-auto text-faint">{s}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Human approval gates",
    body: "Risky changes stop and wait for a person. You see the diff, the reason, and how long it has been waiting.",
    visual: (
      <div className="font-mono text-xs leading-6">
        <p className="mb-2 font-sans text-[13px]">Extend session lifetime to 30 days</p>
        <p className="bg-bad/10 px-2 text-red-300">- maxAge: 60 * 60 * 12,</p>
        <p className="bg-ok/10 px-2 text-green-300">+ maxAge: 60 * 60 * 24 * 30,</p>
        <p className="mt-3 font-sans text-[13px] text-warn">Critical risk, due in 3:40</p>
      </div>
    ),
  },
  {
    title: "Cost tracking per agent",
    body: "Token spend for each agent against its daily budget, and the average cost of a pull request.",
    visual: (
      <div className="space-y-3 text-[13px]">
        {[["CodeAgent-7", 70, "$8.42"], ["CodeAgent-3", 64, "$7.70"], ["ReviewAgent-1", 47, "$4.70"]].map(([n, w, c]) => (
          <div key={n}>
            <p className="flex justify-between"><span>{n}</span><span className="tabular-nums text-soft">{c}</span></p>
            <div className="mt-1.5 h-1.5 rounded-full bg-[#27272B]"><div className="h-full rounded-full bg-primary" style={{ width: `${w}%` }} /></div>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: "Team chat with agent context",
    body: "Humans and agents in one feed. Filter to agent-to-agent talk, open the thread, and flag anything that looks wrong.",
    visual: (
      <div className="space-y-3 text-[13px]">
        <p><span className="font-medium">CodeAgent-4</span> <span className="text-soft">The address fix sends merchant data to an outside API, so I need a decision.</span></p>
        <p><span className="font-medium text-primary-soft">Elena</span> <span className="text-soft">Would postcode and country do?</span></p>
      </div>
    ),
  },
];

export default function Landing() {
  return (
    <div className="overflow-x-hidden">
      <header className="relative z-10 mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav className="flex items-center gap-5 text-sm text-soft">
          <a href={REPO} className="inline-flex items-center gap-2 hover:text-ink"><GitBranch size={16} aria-hidden /> <span className="hidden sm:inline">GitHub</span></a>
          <Link href="/integrate" className="hover:text-ink">Docs</Link>
          <Link href="/dashboard" className="hover:text-ink">Demo</Link>
        </nav>
      </header>

      <main>
        <section className="relative">
          <div className="mx-auto max-w-6xl px-5 pb-4 pt-14 text-center sm:pt-20">
            <h1 className="mx-auto max-w-3xl text-balance text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.035em] sm:text-6xl">
              Your AI agents are working. Are you watching?
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-soft">Real-time visibility into every agent on your team.</p>
            <Link href="/dashboard" className="btn btn-primary mt-8 h-12 px-6 text-[15px]">
              See live demo <ArrowRight size={17} aria-hidden />
            </Link>
          </div>
          <div className="relative mx-auto mt-6 max-w-[380px] px-5 md:hidden">
            <Image
              src="/dashboard-mobile.png"
              width={780}
              height={1240}
              alt="The AgentDash dashboard on a phone: team totals above a map of each person and their agents"
              className="h-auto w-full rounded-t-[26px] border border-b-0 border-[#34343B]"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-bg to-transparent" />
          </div>
          <div className="relative mx-auto hidden h-[620px] max-w-6xl md:block">
            <HeroGraph />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-bg to-transparent" />
          </div>
        </section>

        <section aria-label="Who it is for" className="border-y border-line">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-7 px-5 py-10 text-center">
            <h2 className="text-lg font-medium tracking-tight">Built for teams running agentic workflows</h2>
            <LogoRow />
            <p className="text-xs text-faint">Designed for agents built with these tools. AgentDash is not affiliated with them.</p>
          </div>
        </section>

        <section aria-label="Features" className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
          <h2 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">Know what every agent is doing, and step in when it counts.</h2>
          <div className="mt-12 grid gap-4 md:grid-cols-2">
            {FEATURES.map((f) => (
              <article key={f.title} className="card flex flex-col p-6">
                <div className="grid min-h-[168px] content-center rounded-lg border border-line bg-bg p-5">{f.visual}</div>
                <h3 className="mt-6 text-lg font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-soft">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id={SIGNUPS_OPEN ? "early-access" : undefined} className="border-t border-line">
          <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-20 md:grid-cols-2">
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">{SIGNUPS_OPEN ? "Request early access" : "Connect your own agents"}</h2>
              <p className="mt-3 max-w-md text-soft">
                {SIGNUPS_OPEN
                  ? "The demo runs on simulated data. Leave your email to hear when you can connect your own agents."
                  : "The demo runs on simulated data. The code is public, so you can run your own copy and connect your agents to it."}
              </p>
            </div>
            {SIGNUPS_OPEN ? (
              <EarlyAccess />
            ) : (
              <a href={REPO} className="btn btn-primary h-11 justify-self-start px-5 text-sm md:justify-self-end">
                <GitBranch size={16} aria-hidden /> View the code on GitHub
              </a>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-8 text-[13px] text-faint">
          <span>AgentDash. See your AI agents think, work, and ship.</span>
          <a href={REPO} className="hover:text-ink">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
}
