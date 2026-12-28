"use client";
import { TYPE } from "@/lib/meta";
import { HUMANS } from "@/lib/seed";
import { useStore } from "@/lib/store";

/** Initials for humans, a typed icon for agents. */
export function Avatar({ id, size = 28 }: { id: string; size?: number }) {
  const human = HUMANS.find((h) => h.id === id);
  const type = useStore((s) => s.agents[id]?.type);
  if (human) {
    return (
      <span
        aria-hidden
        className="grid shrink-0 place-items-center rounded-full border border-primary bg-primary/20 font-semibold text-primary-soft"
        style={{ width: size, height: size, fontSize: size * 0.36 }}
      >
        {human.initials}
      </span>
    );
  }
  const meta = TYPE[type ?? "assistant"];
  const Icon = meta.icon;
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-lg"
      style={{ width: size, height: size, background: `${meta.color}22`, color: meta.color }}
    >
      <Icon size={size * 0.54} />
    </span>
  );
}
