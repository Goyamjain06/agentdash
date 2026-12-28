"use client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Eye, Gavel, GitMerge, GitPullRequest, MessageSquare, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { ago } from "@/lib/format";
import { fill, isHuman, nameOf, useStore } from "@/lib/store";
import type { EventKind, FeedItem } from "@/lib/types";
import { Empty, Tabs } from "../ui/bits";

const ICON: Record<EventKind, { icon: LucideIcon; color: string }> = {
  pr_opened: { icon: GitPullRequest, color: "#60A5FA" },
  pr_approved: { icon: Eye, color: "#4ADE80" },
  pr_merged: { icon: GitMerge, color: "#C084FC" },
  task_done: { icon: CheckCircle2, color: "#4ADE80" },
  message: { icon: MessageSquare, color: "#A5B4FC" },
  blocked: { icon: AlertTriangle, color: "#F59E0B" },
  decision: { icon: Gavel, color: "#EDEDEF" },
};

type Filter = "all" | "agents" | "human" | "prs";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "agents", label: "Agents only" },
  { value: "human", label: "Needs human" },
  { value: "prs", label: "PRs" },
];

const TEST: Record<Filter, (f: FeedItem) => boolean> = {
  all: () => true,
  agents: (f) => !isHuman(f.actorId),
  human: (f) => !!f.escalated,
  prs: (f) => f.kind.startsWith("pr_"),
};

export function Feed() {
  const feed = useStore((s) => s.feed);
  const now = useStore((s) => s.now);
  const agents = useStore((s) => s.agents);
  const select = useStore((s) => s.select);
  const [filter, setFilter] = useState<Filter>("all");
  const items = feed.filter(TEST[filter]).slice(0, 40);

  return (
    <section aria-label="Live activity" className="card flex h-[520px] flex-col overflow-hidden xl:h-auto xl:min-h-0">
      <div className="border-b border-line px-3 pb-2.5 pt-3">
        <h2 className="mb-2 px-1 text-[13px] font-medium">Live activity</h2>
        <Tabs label="Filter activity" value={filter} onChange={setFilter} options={FILTERS} />
      </div>
      <div className="scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
        {items.length === 0 && <Empty title="Nothing here yet" body="New activity shows up as it happens." />}
        <AnimatePresence initial={false}>
          {items.map((f) => {
            const { icon: Icon, color } = ICON[f.kind];
            return (
              <motion.button
                key={f.id}
                type="button"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.25 }}
                onClick={() => select({ kind: "event", id: f.id })}
                className="block w-full overflow-hidden border-b border-line/60 text-left hover:bg-raised"
              >
                <span className="flex gap-2.5 px-4 py-2.5">
                  <Icon size={15} className="mt-0.5 shrink-0" style={{ color }} aria-hidden />
                  <span className="min-w-0 text-[13px] leading-snug text-soft">
                    <span className="font-medium text-ink">{nameOf({ agents }, f.actorId)}</span> {fill({ agents }, f.text)}
                    <span className="mt-0.5 block text-xs tabular-nums text-faint">{ago(now - f.t)}</span>
                  </span>
                </span>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}
