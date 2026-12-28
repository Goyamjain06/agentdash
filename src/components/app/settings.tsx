"use client";
import { ArrowRight, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORY, TYPE, TYPES } from "@/lib/meta";
import { DEFAULT_SETTINGS, HUMANS } from "@/lib/seed";
import { BLOCK, CURL } from "@/lib/snippets";
import { NAME_MAX, defaultName, nameOf, nameProblem, useStore } from "@/lib/store";
import type { AgentType, Category, Guardrail, Settings } from "@/lib/types";
import { Avatar } from "../ui/avatar";
import { PageHeader, StatusPill, Switch, Tabs } from "../ui/bits";
import { CodeBlock } from "../ui/code";

type Tab = "agents" | "guardrails" | "triggers" | "notify" | "api";
const TABS: { value: Tab; label: string }[] = [
  { value: "agents", label: "Agents" },
  { value: "guardrails", label: "Guardrails" },
  { value: "triggers", label: "Approval triggers" },
  { value: "notify", label: "Notifications" },
  { value: "api", label: "API" },
];

function Row({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-line px-4 py-3.5 last:border-0">
      <div>
        <p className="text-[13px] font-medium">{title}</p>
        <p className="mt-0.5 text-xs text-faint">{hint}</p>
      </div>
      {children}
    </div>
  );
}

function RenameForm({ id, onDone }: { id: string; onDone: () => void }) {
  const s = useStore();
  const a = s.agents[id];
  const [name, setName] = useState(a.name);
  const [error, setError] = useState<string>();
  const usual = defaultName(a);
  return (
    <form
      className="min-w-0 flex-1"
      onKeyDown={(e) => e.key === "Escape" && onDone()}
      onSubmit={(e) => {
        e.preventDefault();
        const problem = nameProblem(s, name, id);
        if (problem) return setError(problem);
        s.rename(id, name);
        onDone();
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input
          autoFocus
          aria-label={`New name for ${a.name}`}
          aria-invalid={!!error}
          maxLength={NAME_MAX}
          autoComplete="off"
          className="field h-8 min-w-[140px] flex-1"
          value={name}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setName(e.target.value);
            setError(undefined);
          }}
        />
        <button type="submit" className="btn btn-primary h-8">Save</button>
        <button type="button" className="btn h-8" onClick={onDone}>Cancel</button>
        {a.name !== usual && (
          <button type="button" className="btn h-8" onClick={() => { s.rename(id, ""); onDone(); }}>Use {usual}</button>
        )}
      </div>
      {error && <p role="alert" className="mt-1.5 text-xs text-red-400">{error}</p>}
    </form>
  );
}

function Agents() {
  const s = useStore();
  const [type, setType] = useState<AgentType>("coder");
  const [human, setHuman] = useState(HUMANS[0].id);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [added, setAdded] = useState("");
  return (
    <>
      <form
        className="card mb-4 flex flex-wrap items-end gap-3 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          const id = s.addAgent(type, human);
          setAdded(`${nameOf(useStore.getState(), id)} joined and works with ${nameOf(s, human)}.`);
        }}
      >
        <label className="min-w-[140px] flex-1 text-xs text-soft">
          Agent type
          <select className="field mt-1.5" value={type} onChange={(e) => setType(e.target.value as AgentType)}>
            {TYPES.map((t) => <option key={t} value={t}>{TYPE[t].label}</option>)}
          </select>
        </label>
        <label className="min-w-[140px] flex-1 text-xs text-soft">
          Works with
          <select className="field mt-1.5" value={human} onChange={(e) => setHuman(e.target.value)}>
            {HUMANS.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </label>
        <button type="submit" className="btn btn-primary"><Plus size={15} /> Add agent</button>
        <p role="status" className={added ? "w-full text-xs text-green-400" : "sr-only"}>{added}</p>
      </form>
      <div className="card">
        <p className="border-b border-line px-4 py-3 text-[13px] font-medium">{s.order.length} agents</p>
        <p className="border-b border-line px-4 py-2 text-xs text-faint">New names show everywhere and are saved in this browser.</p>
        <ul>
          {s.order.map((id) => {
            const a = s.agents[id];
            return (
              <li key={id} className="flex items-center gap-3 border-b border-line px-4 py-2.5 last:border-0">
                <Avatar id={id} />
                {editing === id ? (
                  <RenameForm id={id} onDone={() => setEditing(null)} />
                ) : (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{a.name}</p>
                    <p className="text-xs text-faint">{TYPE[a.type].label}, works with {nameOf(s, a.humanId)}</p>
                  </div>
                )}
                {editing === id ? null : confirm === id ? (
                  <span className="flex gap-2">
                    <button type="button" className="btn btn-danger h-8" onClick={() => { s.removeAgent(id); setConfirm(null); }}>Remove</button>
                    <button type="button" className="btn h-8" onClick={() => setConfirm(null)}>Keep</button>
                  </span>
                ) : (
                  <>
                    <span className="hidden sm:block"><StatusPill status={a.status} paused={a.paused} /></span>
                    <button type="button" aria-label={`Rename ${a.name}`} onClick={() => { setEditing(id); setConfirm(null); }} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-ink">
                      <Pencil size={14} />
                    </button>
                    <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setConfirm(id)} className="grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-raised hover:text-red-400">
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

function Guardrails() {
  const guardrails = useStore((s) => s.settings.guardrails);
  const setSettings = useStore((s) => s.setSettings);
  const [type, setType] = useState<AgentType>("coder");
  const g = guardrails[type];
  const set = (patch: Partial<Guardrail>) =>
    setSettings((s) => ({ ...s, guardrails: { ...s.guardrails, [type]: { ...s.guardrails[type], ...patch } } }));
  const num = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  return (
    <>
      <div className="mb-3">
        <Tabs label="Agent type" value={type} onChange={setType} options={TYPES.map((t) => ({ value: t, label: TYPE[t].plural }))} />
      </div>
      <div className="card">
        <Row title="Daily token budget" hint="In USD per agent. Shown against spend in the agent panel.">
          <input aria-label="Daily token budget in USD" type="number" min={0} max={1000} className="field w-24" value={g.dailyBudget} onChange={(e) => set({ dailyBudget: num(e.target.value, 1000) })} />
        </Row>
        <Row title="Files per PR" hint="Larger changes should be split up.">
          <input aria-label="Files per PR" type="number" min={0} max={500} className="field w-24" value={g.maxFiles} onChange={(e) => set({ maxFiles: num(e.target.value, 500) })} />
        </Row>
        <Row title="Protected paths" hint="Any change here needs a person. Separate paths with commas.">
          <input aria-label="Protected paths" className="field w-40 font-mono text-xs sm:w-64" value={g.protectedPaths} onChange={(e) => set({ protectedPaths: e.target.value })} />
        </Row>
        <Row title="Call external APIs" hint="Allow requests that leave your network.">
          <Switch label="Call external APIs" checked={g.externalCalls} onChange={(externalCalls) => set({ externalCalls })} />
        </Row>
        <Row title="Merge without a second review" hint="Allow merging once one agent has approved.">
          <Switch label="Merge without a second review" checked={g.selfMerge} onChange={(selfMerge) => set({ selfMerge })} />
        </Row>
      </div>
      <p className="mt-3 text-xs text-faint">
        Guardrails are saved in this browser. Your own agents need to read them before they take effect outside the dashboard.
      </p>
    </>
  );
}

function Triggers() {
  const triggers = useStore((s) => s.settings.triggers);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="card">
      {(Object.keys(CATEGORY) as Category[]).map((c) => (
        <Row key={c} title={CATEGORY[c].label} hint={CATEGORY[c].hint}>
          <Switch label={`Require approval for ${CATEGORY[c].label}`} checked={triggers[c]} onChange={(v) => setSettings((s) => ({ ...s, triggers: { ...s.triggers, [c]: v } }))} />
        </Row>
      ))}
    </div>
  );
}

const NOTIFY: { key: keyof Settings["notify"]; title: string; hint: string }[] = [
  { key: "blocked", title: "An agent is blocked", hint: "Shows an alert as soon as a decision is needed." },
  { key: "sla", title: "A decision is late", hint: "Shows an alert once an approval passes its time limit." },
  { key: "merged", title: "A PR is merged", hint: "Off by default. Busy teams merge a lot." },
];

function Notifications() {
  const notify = useStore((s) => s.settings.notify);
  const setSettings = useStore((s) => s.setSettings);
  return (
    <div className="card">
      {NOTIFY.map((n) => (
        <Row key={n.key} title={n.title} hint={n.hint}>
          <Switch label={n.title} checked={notify[n.key]} onChange={(v) => setSettings((s) => ({ ...s, notify: { ...s.notify, [n.key]: v } }))} />
        </Row>
      ))}
    </div>
  );
}

function Api() {
  const [lang, setLang] = useState<"ts" | "curl">("ts");
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-[52ch] text-[13px] text-soft">
          Your agent asks before a risky change, then waits for someone to decide in AgentDash.
        </p>
        <Tabs label="Language" value={lang} onChange={setLang} options={[{ value: "ts", label: "TypeScript" }, { value: "curl", label: "cURL" }]} />
      </div>
      {lang === "ts" ? <CodeBlock title="agent.ts" code={BLOCK} /> : <CodeBlock title="POST /api/v1/approvals" code={CURL} />}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-faint">Preview. The SDK and API aren&apos;t released yet.</p>
        <Link href="/integrate" className="btn">Read the docs <ArrowRight size={14} aria-hidden /></Link>
      </div>
    </>
  );
}

export function SettingsPage() {
  const [tab, setTab] = useState<Tab>("agents");
  const setSettings = useStore((s) => s.setSettings);
  const custom = useStore((s) => JSON.stringify(s.settings) !== JSON.stringify(DEFAULT_SETTINGS));
  return (
    <div className="mx-auto max-w-[780px]">
      <PageHeader title="Settings" sub="Who is on the team, and what they may do alone.">
        {custom && <button type="button" className="btn" onClick={() => setSettings(() => DEFAULT_SETTINGS)}>Restore defaults</button>}
      </PageHeader>
      <div className="mb-5 border-b border-line pb-3"><Tabs label="Settings section" value={tab} onChange={setTab} options={TABS} /></div>
      {tab === "agents" && <Agents />}
      {tab === "guardrails" && <Guardrails />}
      {tab === "triggers" && <Triggers />}
      {tab === "notify" && <Notifications />}
      {tab === "api" && <Api />}
    </div>
  );
}
