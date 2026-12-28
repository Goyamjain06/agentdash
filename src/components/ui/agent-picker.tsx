"use client";
import clsx from "clsx";
import { Check, ChevronDown, Search, Users } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { TYPE } from "@/lib/meta";
import { useStore } from "@/lib/store";
import { Avatar } from "./avatar";

/** Picks one agent, or everyone when the value is empty. Opens upward. */
export function AgentPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const order = useStore((s) => s.order);
  const agents = useStore((s) => s.agents);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const uid = useId();

  const q = query.trim().toLowerCase();
  const options = ["", ...order].filter((id) => !q || (id ? `${agents[id].name} ${TYPE[agents[id].type].label}` : "everyone").toLowerCase().includes(q));

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEffect(() => {
    if (open) list.current?.children[at]?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  const show = () => {
    setQuery("");
    setAt(Math.max(0, ["", ...order].indexOf(value)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (id: string) => {
    onChange(id);
    close();
  };

  return (
    <div ref={box} className="relative" onBlur={(e) => open && e.relatedTarget && !box.current?.contains(e.relatedTarget) && setOpen(false)}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Send to ${value ? agents[value].name : "everyone"}`}
        onClick={() => (open ? close() : show())}
        className={clsx("inline-flex h-8 max-w-[220px] items-center gap-2 rounded-lg px-2 text-xs hover:bg-raised hover:text-ink", open ? "bg-raised text-ink" : "text-soft")}
      >
        {value ? <Avatar id={value} size={18} /> : <Users size={14} aria-hidden />}
        <span className="truncate">To {value ? agents[value].name : "everyone"}</span>
        <ChevronDown size={13} aria-hidden className={clsx("shrink-0 transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="absolute bottom-full left-0 z-20 mb-2 w-[264px] overflow-hidden rounded-xl border border-line bg-raised shadow-2xl shadow-black/60">
          <div className="relative border-b border-line">
            <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              autoFocus
              role="combobox"
              aria-expanded
              aria-controls={`${uid}-list`}
              aria-activedescendant={options.length ? `${uid}-${at}` : undefined}
              aria-label="Find an agent"
              autoComplete="off"
              placeholder="Find an agent"
              className="h-10 w-full bg-transparent pl-9 pr-3 text-[13px] outline-none placeholder:text-faint"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setAt(0);
              }}
              onKeyDown={(e) => {
                const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
                if (step && options.length) {
                  e.preventDefault();
                  setAt((at + step + options.length) % options.length);
                } else if (e.key === "Enter") {
                  // Never let this submit the message form.
                  e.preventDefault();
                  if (!e.nativeEvent.isComposing && options[at] !== undefined) pick(options[at]);
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  close();
                }
              }}
            />
          </div>
          <ul ref={list} id={`${uid}-list`} role="listbox" aria-label="Agents" className="scroll max-h-[232px] overflow-y-auto p-1">
            {options.map((id, i) => (
              <li
                key={id}
                id={`${uid}-${i}`}
                role="option"
                aria-selected={id === value}
                onPointerMove={() => at !== i && setAt(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(id)}
                className={clsx("flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px]", i === at && "bg-[#27272B]")}
              >
                {id ? <Avatar id={id} size={22} /> : <span className="grid h-[22px] w-[22px] place-items-center text-soft"><Users size={14} aria-hidden /></span>}
                <span className="min-w-0 flex-1 truncate">{id ? agents[id].name : "Everyone"}</span>
                {id === value ? <Check size={14} aria-hidden className="text-primary-soft" /> : id && <span className="text-xs text-faint">{TYPE[agents[id].type].label}</span>}
              </li>
            ))}
          </ul>
          {options.length === 0 && <p className="px-3 pb-3 text-[13px] text-faint">No agent matches.</p>}
        </div>
      )}
    </div>
  );
}
