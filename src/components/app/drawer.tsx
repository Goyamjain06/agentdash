"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useStore } from "@/lib/store";
import { AgentDetail } from "./agent-detail";
import { EventDetail } from "./event-detail";
import { HumanDetail } from "./human-detail";

export function Drawer() {
  const selection = useStore((s) => s.selection);
  const select = useStore((s) => s.select);
  const path = usePathname();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const open = selection !== null;

  useEffect(() => select(null), [path, select]);

  useEffect(() => {
    if (!open) return;
    opener.current = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && select(null);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener.current?.focus?.({ preventScroll: true });
    };
  }, [open, select]);

  return (
    <AnimatePresence>
      {selection && (
        <motion.aside
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-label="Details"
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{ type: "spring", stiffness: 380, damping: 38 }}
          className="scroll fixed inset-y-0 right-0 z-50 w-full overflow-y-auto border-l border-line bg-surface shadow-2xl shadow-black outline-none sm:w-[400px]"
        >
          <button
            type="button"
            aria-label="Close details"
            onClick={() => select(null)}
            className="absolute right-4 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-soft hover:bg-raised hover:text-ink"
          >
            <X size={16} />
          </button>
          {selection.kind === "agent" && <AgentDetail key={selection.id} id={selection.id} />}
          {selection.kind === "human" && <HumanDetail id={selection.id} />}
          {selection.kind === "event" && <EventDetail id={selection.id} />}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
