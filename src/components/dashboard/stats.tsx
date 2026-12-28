"use client";
import Link from "next/link";
import { activeCount, pendingCount, useStore } from "@/lib/store";
import { Counter } from "../ui/bits";

export function Stats() {
  const active = useStore(activeCount);
  const total = useStore((s) => s.order.length);
  const prs = useStore((s) => s.prsToday);
  const tasks = useStore((s) => s.tasksDone);
  const pending = useStore(pendingCount);
  const box = "block bg-surface px-4 py-3.5";
  const big = "mt-1 text-[26px] font-semibold leading-none tracking-tight";
  return (
    <div className="card grid grid-cols-2 gap-px overflow-hidden bg-line md:grid-cols-4">
      <div className={box}>
        <p className="text-xs text-soft">Active agents</p>
        <p className={big}><Counter value={active} /> <span className="text-sm font-normal tracking-normal text-faint">of {total}</span></p>
      </div>
      <div className={box}>
        <p className="text-xs text-soft">PRs today</p>
        <p className={big}><Counter value={prs} /></p>
      </div>
      <div className={box}>
        <p className="text-xs text-soft">Tasks completed</p>
        <p className={big}><Counter value={tasks} /></p>
      </div>
      <Link href="/approvals" className={`${box} transition-colors hover:bg-raised`}>
        <p className="text-xs text-soft">Human approvals needed</p>
        <p className={`${big} ${pending ? "text-warn" : ""}`}><Counter value={pending} /></p>
      </Link>
    </div>
  );
}
