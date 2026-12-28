"use client";
import { Bell as BellIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clock } from "@/lib/format";
import { nameOf, useStore } from "@/lib/store";
import { Avatar } from "../ui/avatar";

export function Bell() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const approvals = useStore((s) => s.approvals);
  const agents = useStore((s) => s.agents);
  const now = useStore((s) => s.now);
  const pending = approvals.filter((a) => a.state === "pending");

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Blocked agents: ${pending.length}`}
        onClick={() => setOpen(!open)}
        className="relative grid h-9 w-9 place-items-center rounded-lg text-soft hover:bg-raised hover:text-ink"
      >
        <BellIcon size={17} />
        {pending.length > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] font-semibold text-white tabular-nums">
            {pending.length}
          </span>
        )}
      </button>
      {open && (
        <div className="card absolute right-0 top-11 z-40 w-[min(340px,calc(100vw-2rem))] overflow-hidden bg-raised shadow-2xl shadow-black/60">
          <p className="border-b border-line px-4 py-3 text-[13px] font-medium">Blocked agents</p>
          {pending.length === 0 && <p className="px-4 py-6 text-[13px] text-faint">No one is blocked right now.</p>}
          {pending.map((a) => (
            <Link
              key={a.id}
              href="/approvals"
              onClick={() => setOpen(false)}
              className="flex gap-3 border-b border-line px-4 py-3 last:border-0 hover:bg-[#222226]"
            >
              <Avatar id={a.agentId} />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-[13px]">
                  <span className="font-medium">{nameOf({ agents }, a.agentId)}</span>
                  <span className="text-xs tabular-nums text-faint">{clock(now - a.createdAt)}</span>
                </span>
                <span className="block truncate text-xs text-soft">{a.title}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
