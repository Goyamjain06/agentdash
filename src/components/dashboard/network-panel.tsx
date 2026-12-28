"use client";
import dynamic from "next/dynamic";
import { Legend } from "./legend";

const Network = dynamic(() => import("./network"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-[13px] text-faint">Drawing the network…</p>,
});

export function NetworkPanel() {
  return (
    <section aria-label="Agent network" className="card flex flex-1 flex-col overflow-hidden xl:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3">
        <h2 className="text-[13px] font-medium">Agent network</h2>
        <Legend />
      </div>
      <div className="h-[420px] bg-bg/60 sm:h-[560px] xl:h-auto xl:min-h-0 xl:flex-1">
        <Network />
      </div>
    </section>
  );
}
