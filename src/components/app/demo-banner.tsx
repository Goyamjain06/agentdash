"use client";
import { X } from "lucide-react";
import { useStore } from "@/lib/store";

export function DemoBanner({ onDismiss }: { onDismiss: () => void }) {
  const setConnecting = useStore((s) => s.setConnecting);
  return (
    <div className="flex h-[var(--banner)] shrink-0 items-center gap-2 bg-primary-deep pl-4 pr-2 text-white">
      <button type="button" onClick={() => setConnecting(true)} className="flex-1 text-left text-[13px] font-medium leading-snug underline-offset-4 hover:underline sm:text-center">
        Demo: simulated data. See how connecting an agent would work →
      </button>
      <button type="button" aria-label="Dismiss demo banner" onClick={onDismiss} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-white/15">
        <X size={16} />
      </button>
    </div>
  );
}
