"use client";
import { useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { layout } from "@/lib/layout";
import { STATUS, TYPE } from "@/lib/meta";
import { AGENTS, HUMANS } from "@/lib/seed";

const AT = layout(HUMANS, AGENTS);
const LINKS = AGENTS.map((a) => {
  const from = a.type === "lead" ? a.humanId : AGENTS.find((l) => l.type === "lead" && l.humanId === a.humanId)!.id;
  return { id: a.id, d: `M${AT[from].x} ${AT[from].y}L${AT[a.id].x} ${AT[a.id].y}` };
});

/** A light SVG copy of the dashboard graph, drawn from the same team and layout. */
export function HeroGraph() {
  const still = useReducedMotion();
  const [on, setOn] = useState<number[]>([]);
  useEffect(() => {
    if (still) return;
    const roll = () => setOn(Array.from({ length: 5 }, () => Math.floor(Math.random() * LINKS.length)));
    roll();
    const t = setInterval(roll, 2200);
    return () => clearInterval(t);
  }, [still]);

  return (
    <svg viewBox="-560 -360 1120 720" className="h-full w-full" aria-hidden preserveAspectRatio="xMidYMid meet">
      {LINKS.map((l) => <path key={l.id} d={l.d} stroke="#2E2E36" strokeWidth={1.3} />)}
      {[...new Set(on)].map((i) => (
        <g key={`${i}-${LINKS[i].id}`}>
          <path d={LINKS[i].d} stroke="#818CF8" strokeWidth={1.8} strokeOpacity={0.7} />
          <circle r={4.5} fill="#A5B4FC"><animateMotion dur="1.1s" repeatCount="indefinite" path={LINKS[i].d} /></circle>
        </g>
      ))}
      {AGENTS.map((a) => {
        const r = a.type === "lead" ? 23 : 16;
        const { x, y } = AT[a.id];
        const Icon = TYPE[a.type].icon;
        return (
          <g key={a.id}>
            <circle cx={x} cy={y} r={r} fill="#0A0A0A" stroke={STATUS[a.status].color} strokeWidth={2} />
            <circle cx={x} cy={y} r={r - 4} fill={TYPE[a.type].color} fillOpacity={0.2} />
            <Icon x={x - r * 0.45} y={y - r * 0.45} width={r * 0.9} height={r * 0.9} color={TYPE[a.type].color} />
          </g>
        );
      })}
      {HUMANS.map((h) => {
        const { x, y } = AT[h.id];
        return (
          <g key={h.id}>
            <circle cx={x} cy={y} r={32} fill="#17172B" stroke="#6366F1" strokeWidth={2.5} />
            <text x={x} y={y + 6} textAnchor="middle" fill="#C7D2FE" fontSize={17} fontWeight={600}>{h.initials}</text>
          </g>
        );
      })}
    </svg>
  );
}
