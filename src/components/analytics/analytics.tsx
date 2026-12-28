"use client";
import { AlertTriangle, TrendingUp, Trophy } from "lucide-react";
import {
  Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useState } from "react";
import { number, usd } from "@/lib/format";
import { report } from "@/lib/analytics";
import type { Range } from "@/lib/seed";
import { useStore } from "@/lib/store";
import { PageHeader, Tabs } from "../ui/bits";
import { ChartCard } from "./card";
import { Heatmap } from "./heatmap";

const INDIGO = "#6366F1";
const TEAL = "#0D9488";
const AXIS = { fontSize: 11, fill: "#8A8A96" };
const GRID = "#1F1F23";
const RANGES: { value: `${Range}`; label: string }[] = [
  { value: "7", label: "7D" },
  { value: "30", label: "30D" },
  { value: "90", label: "90D" },
];
/** Labels to skip between ticks on the day axis. */
const SKIP: Record<Range, number> = { 7: 0, 30: 5, 90: 14 };
const axis = { tick: AXIS, tickLine: false, axisLine: false } as const;

function Tip({ active, payload, label, unit, format }: {
  active?: boolean;
  payload?: readonly { value?: unknown; name?: unknown }[];
  label?: React.ReactNode;
  unit?: string;
  format?: (n: number) => string;
}) {
  if (!active || !payload?.length) return null;
  const v = Number(payload[0].value);
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-xs shadow-xl shadow-black/50">
      <p className="text-faint">{label ?? String(payload[0].name ?? "")}</p>
      <p className="mt-0.5 font-medium tabular-nums text-ink">{format ? format(v) : number(v)} {unit}</p>
    </div>
  );
}

export default function Analytics() {
  const agents = useStore((s) => s.agents);
  const order = useStore((s) => s.order);
  const prsToday = useStore((s) => s.prsToday);
  const count = useStore((s) => s.messageCount);
  const select = useStore((s) => s.select);
  const team = order.map((id) => agents[id]);
  const [range, setRange] = useState<Range>(30);
  const r = report(team, prsToday, count, range);
  const period = `last ${range} days`;
  const messages = [
    { name: "Agents", value: r.messages.agent, color: INDIGO },
    { name: "Humans", value: r.messages.human, color: TEAL },
  ];
  const all = r.messages.agent + r.messages.human;
  const pct = (n: number) => `${all ? Math.round((n / all) * 100) : 0}%`;

  const insights = [
    r.best && {
      icon: Trophy, color: "#22C55E", id: r.best.id,
      title: `${r.best.name} has highest PR acceptance rate: ${r.best.acceptance}%`,
      body: "Good candidate for the harder tickets.",
    },
    r.stuck && {
      icon: AlertTriangle, color: "#F59E0B", id: r.stuck.id,
      title: `${r.stuck.name} blocked ${r.stuck.blockedToday}x today`,
      body: "Might need new guardrails.",
    },
    {
      icon: TrendingUp, color: "#A5B4FC", id: undefined,
      title: `Team velocity ${r.velocity >= 0 ? "up" : "down"} ${Math.abs(r.velocity)}% vs last week`,
      body: "PRs raised over the last 7 days against the 7 before.",
    },
  ].filter((x): x is NonNullable<typeof x> => !!x);

  return (
    <div className="mx-auto max-w-[1280px]">
      <PageHeader title="Analytics" sub={`${number(r.totalPrs)} PRs in the ${period}. About ${usd(r.spend)} in tokens today.`} />

      <div className="mb-4 grid gap-4 md:grid-cols-3">
        {insights.map((x) => {
          const body = (
            <>
              <x.icon size={16} style={{ color: x.color }} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                <span className="block text-[13px] font-medium">{x.title}</span>
                <span className="mt-1 block text-xs text-soft">{x.body}</span>
              </span>
            </>
          );
          const cls = "card flex gap-3 p-4 text-left";
          return x.id ? (
            <button key={x.title} type="button" className={`${cls} transition-colors hover:bg-raised`} onClick={() => select({ kind: "agent", id: x.id! })}>{body}</button>
          ) : (
            <div key={x.title} className={cls}>{body}</div>
          );
        })}
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-[13px] text-soft">Charts show the {period}</p>
        <Tabs label="Time range" value={`${range}`} onChange={(v) => setRange(Number(v) as Range)} options={RANGES} />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="PRs per day" note="Today is still counting." head={["Day", "PRs"]} rows={r.prs.map((d) => [d.day, d.value]).reverse()}>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={r.prs} margin={{ top: 4, right: 4, bottom: 0, left: -22 }} barCategoryGap={range === 90 ? 1 : 3}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="day" {...axis} interval={SKIP[range]} />
              <YAxis {...axis} allowDecimals={false} />
              <Tooltip cursor={{ fill: "#ffffff0a" }} content={<Tip unit="PRs" />} />
              <Bar dataKey="value" fill={INDIGO} radius={[4, 4, 0, 0]} maxBarSize={range === 7 ? 48 : 22} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Who sends the messages" note="Humans and agents" head={["Sender", "Messages", "Share"]} rows={messages.map((m) => [m.name, number(m.value), pct(m.value)])}>
          <div className="relative">
            <ResponsiveContainer width="100%" height={190}>
              <PieChart>
                <Pie data={messages} dataKey="value" nameKey="name" innerRadius={62} outerRadius={84} stroke="#111113" strokeWidth={3} startAngle={90} endAngle={-270} isAnimationActive={false}>
                  {messages.map((m) => <Cell key={m.name} fill={m.color} />)}
                </Pie>
                <Tooltip content={<Tip unit="messages" />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-xl font-semibold tabular-nums">{number(all)}</span>
              <span className="text-xs text-faint">messages</span>
            </div>
          </div>
          <ul className="mt-3 flex justify-center gap-6 text-[13px]">
            {messages.map((m) => (
              <li key={m.name} className="flex items-center gap-2 text-soft">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: m.color }} />
                {m.name} <span className="tabular-nums text-ink">{pct(m.value)}</span>
              </li>
            ))}
          </ul>
        </ChartCard>

        <ChartCard className="lg:col-span-2" title="Cost per PR" note="All token spend divided by PRs raised, in USD" head={["Day", "Cost per PR"]} rows={r.costPerPr.map((d) => [d.day, usd(d.value)]).reverse()}>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={r.costPerPr} margin={{ top: 6, right: 8, bottom: 0, left: -18 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis dataKey="day" {...axis} interval={SKIP[range]} />
              <YAxis {...axis} tickFormatter={(v) => `$${v}`} />
              <Tooltip cursor={{ stroke: "#3A3A41" }} content={<Tip unit="per PR" format={usd} />} />
              <Line dataKey="value" stroke={INDIGO} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: "#111113", strokeWidth: 2 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Task completion rate" note="Finished without being reassigned or dropped" head={["Agent type", "Completed"]} rows={r.completion.map((d) => [d.type, `${d.value}%`])}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={r.completion} layout="vertical" margin={{ top: 0, right: 38, bottom: 0, left: 6 }}>
              <XAxis type="number" domain={[0, 100]} hide />
              <YAxis type="category" dataKey="type" {...axis} tick={{ ...AXIS, fontSize: 12, fill: "#A8A8B3" }} width={72} />
              <Tooltip cursor={{ fill: "#ffffff0a" }} content={<Tip unit="completed" format={(n) => `${n}%`} />} />
              <Bar dataKey="value" fill={INDIGO} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                <LabelList dataKey="value" position="right" formatter={(v: unknown) => `${v}%`} style={{ fontSize: 12, fill: "#EDEDEF" }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <Heatmap agents={team} days={range} />
      </div>
    </div>
  );
}
