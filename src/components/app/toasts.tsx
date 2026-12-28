"use client";
import { AnimatePresence, motion } from "framer-motion";
import { Undo2, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { UNDO_MS, useStore } from "@/lib/store";
import type { HeldDecision, Toast } from "@/lib/types";

function Item({ toast }: { toast: Toast }) {
  const dismiss = useStore((s) => s.dismiss);
  useEffect(() => {
    const t = setTimeout(() => dismiss(toast.id), 7000);
    return () => clearTimeout(t);
  }, [toast.id, dismiss]);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 24 }}
      className="card flex items-start gap-3 bg-raised p-3 shadow-xl shadow-black/50"
    >
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-warn" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{toast.title}</p>
        <p className="truncate text-xs text-soft">{toast.body}</p>
      </div>
      {toast.href && (
        <Link href={toast.href} onClick={() => dismiss(toast.id)} className="text-xs font-medium text-primary-soft hover:underline">
          Review
        </Link>
      )}
      <button type="button" aria-label="Dismiss" onClick={() => dismiss(toast.id)} className="text-faint hover:text-ink">
        <X size={14} />
      </button>
    </motion.div>
  );
}

function HeldItem({ held }: { held: HeldDecision }) {
  const undo = useStore((s) => s.undo);
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 24 }} className="card relative flex items-center gap-3 overflow-hidden bg-raised p-3 shadow-xl shadow-black/50">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{held.state === "approved" ? "Approving" : "Rejecting"} in 5 seconds</p>
        <p className="truncate text-xs text-soft">{held.title}</p>
      </div>
      <button type="button" onClick={() => undo(held.id)} className="btn h-8 border-primary/50 text-primary-soft"><Undo2 size={14} aria-hidden /> Undo</button>
      <motion.span
        aria-hidden
        className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-primary"
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        transition={{ duration: UNDO_MS / 1000, ease: "linear" }}
      />
    </motion.div>
  );
}

export function Toasts() {
  const held = useStore((s) => s.held);
  const toasts = useStore((s) => s.toasts);
  return (
    <div role="status" className="fixed bottom-[68px] right-3 z-40 w-[min(330px,calc(100vw-1.5rem))] space-y-2 lg:bottom-4 lg:right-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <Item key={t.id} toast={t} />
        ))}
        {held.map((h) => <HeldItem key={h.id} held={h} />)}
      </AnimatePresence>
    </div>
  );
}
