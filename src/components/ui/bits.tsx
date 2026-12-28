"use client";
import clsx from "clsx";
import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { RISK, STATUS } from "@/lib/meta";
import { number } from "@/lib/format";
import type { Risk, Status } from "@/lib/types";

export function StatusPill({ status, paused }: { status: Status; paused?: boolean }) {
  const s = STATUS[status];
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-soft">
      <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
      {paused ? "Paused" : s.label}
    </span>
  );
}

export function RiskBadge({ risk }: { risk: Risk }) {
  const r = RISK[risk];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 text-[11px] font-medium text-ink"
      style={{ borderColor: `${r.color}55`, background: `${r.color}1a` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
      {r.label} risk
    </span>
  );
}

export function Counter({ value }: { value: number }) {
  const reduce = useReducedMotion();
  const from = useRef(0);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (reduce) {
      setShown(value);
      from.current = value;
      return;
    }
    const run = animate(from.current, value, {
      duration: from.current === 0 ? 1 : 0.4,
      ease: "easeOut",
      onUpdate: (v) => {
        from.current = v;
        setShown(Math.round(v));
      },
    });
    return () => run.stop();
  }, [value, reduce]);
  return <span className="tabular-nums">{number(shown)}</span>;
}

export function Tabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; count?: number }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "h-7 rounded-md px-2.5 text-xs font-medium transition-colors",
            value === o.value ? "bg-[#27272B] text-ink" : "text-faint hover:text-ink",
          )}
        >
          {o.label}
          {o.count ? <span className="ml-1.5 tabular-nums text-soft">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={clsx("relative h-5 w-9 shrink-0 rounded-full transition-colors", checked ? "bg-primary" : "bg-[#3A3A41]")}
    >
      <span className={clsx("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform", checked && "translate-x-4")} />
    </button>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub: string; children?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-sm text-soft">{sub}</p>
      </div>
      {children}
    </div>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-[13px] text-faint">{body}</p>
    </div>
  );
}
