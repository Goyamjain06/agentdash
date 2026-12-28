"use client";
import clsx from "clsx";
import { ArrowUp, Flag, MessageSquareReply, Search, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ago } from "@/lib/format";
import { TYPE } from "@/lib/meta";
import { HUMANS, YOU } from "@/lib/seed";
import { replyTo } from "@/lib/simulator";
import { LIVE, fill, isHuman, nameOf, useStore } from "@/lib/store";
import type { ChatMessage } from "@/lib/types";
import { Avatar } from "../ui/avatar";
import { Empty, Tabs } from "../ui/bits";

type Filter = "all" | "humans" | "agents" | "escalated";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "humans", label: "Show humans only" },
  { value: "agents", label: "Show agent-to-agent only" },
  { value: "escalated", label: "Show blocked/escalated only" },
];

const TEST: Record<Filter, (m: ChatMessage) => boolean> = {
  all: () => true,
  humans: (m) => isHuman(m.authorId),
  agents: (m) => !isHuman(m.authorId) && !!m.toId && !isHuman(m.toId),
  escalated: (m) => !!m.escalated || !!m.flagged,
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Marked({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  // Splitting on a captured group puts every match at an odd index.
  return (
    <>
      {text.split(new RegExp(`(${escape(query)})`, "gi")).map((part, i) =>
        i % 2 ? <mark key={i} className="rounded-sm bg-warn/80 text-black">{part}</mark> : part,
      )}
    </>
  );
}

function Message({ m, replies, onThread, query = "" }: { m: ChatMessage; replies?: number; onThread?: () => void; query?: string }) {
  const agents = useStore((s) => s.agents);
  const now = useStore((s) => s.now);
  const flag = useStore((s) => s.flag);
  const select = useStore((s) => s.select);
  const human = HUMANS.find((h) => h.id === m.authorId);
  const agent = agents[m.authorId];
  const role = human ? human.role : agent ? `${TYPE[agent.type].label} agent` : "Agent";
  return (
    <article className={clsx("group flex gap-3 px-4 py-2.5 hover:bg-[#141416]", (m.escalated || m.flagged) && "bg-warn/[0.05]")}>
      <button
        type="button"
        aria-label={`Open ${nameOf({ agents }, m.authorId)}`}
        className="h-8"
        onClick={() => select({ kind: human ? "human" : "agent", id: m.authorId })}
      >
        <Avatar id={m.authorId} size={32} />
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
          <span className="font-semibold">{nameOf({ agents }, m.authorId)}{m.authorId === YOU && " (you)"}</span>
          <span className="text-xs" style={{ color: agent ? TYPE[agent.type].color : "#A5B4FC" }}>{role}</span>
          <span className="text-xs tabular-nums text-faint">{ago(now - m.t)}</span>
          {m.escalated && <span className="text-xs font-medium text-warn">Blocked</span>}
          {m.flagged && <span className="text-xs font-medium text-warn">Flagged for review</span>}
        </p>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#D6D6DB]">
          {m.toId && <span className="text-primary-soft">@{nameOf({ agents }, m.toId)} </span>}
          <Marked text={fill({ agents }, m.text)} query={query} />
        </p>
        <div className="mt-1 flex gap-4 text-xs">
          {onThread && (
            <button type="button" onClick={onThread} className={clsx("inline-flex items-center gap-1 hover:text-ink", replies ? "font-medium text-primary-soft" : "text-faint")}>
              <MessageSquareReply size={13} aria-hidden />
              {replies ? `${replies} ${replies === 1 ? "reply" : "replies"}` : "Reply"}
            </button>
          )}
          {!human && (
            <button type="button" aria-pressed={!!m.flagged} onClick={() => flag(m.id)} className="inline-flex items-center gap-1 text-faint hover:text-warn">
              <Flag size={12} aria-hidden /> {m.flagged ? "Remove flag" : "Flag for review"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function Composer({ threadId, defaultTo }: { threadId?: string; defaultTo?: string }) {
  const [text, setText] = useState("");
  const order = useStore((s) => s.order);
  const agents = useStore((s) => s.agents);
  const say = useStore((s) => s.say);
  const [to, setTo] = useState("");

  const send = () => {
    const body = text.trim();
    if (!body) return;
    const target = to || defaultTo || undefined;
    const id = say(body, { threadId, toId: target });
    if (!LIVE && target && agents[target]) replyTo(target, threadId ?? id, body);
    setText("");
  };

  return (
    <form
      className="border-t border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div className="rounded-xl border border-line bg-bg focus-within:border-primary">
        <textarea
          rows={threadId ? 2 : 1}
          value={text}
          aria-label={threadId ? "Reply in thread" : "Message the team"}
          placeholder={threadId ? "Reply in thread" : "Message the team"}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="block w-full resize-none bg-transparent px-3 pt-3 text-sm outline-none placeholder:text-faint"
        />
        <div className="flex items-center justify-between p-2">
          {threadId ? (
            <span />
          ) : (
            <select aria-label="Send to" value={agents[to] ? to : ""} onChange={(e) => setTo(e.target.value)} className="h-7 max-w-[200px] rounded-md bg-transparent px-1 text-xs text-soft">
              <option value="">To everyone</option>
              {order.map((id) => <option key={id} value={id}>To {agents[id].name}</option>)}
            </select>
          )}
          <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid h-7 w-7 place-items-center rounded-lg bg-primary-deep text-white hover:bg-primary disabled:opacity-40">
            <ArrowUp size={15} />
          </button>
        </div>
      </div>
    </form>
  );
}

export function Chat() {
  const chat = useStore((s) => s.chat);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const query = search.trim();
  const agents = useStore((s) => s.agents);
  const [threadId, setThreadId] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);

  const replies = new Map<string, number>();
  for (const m of chat) if (m.threadId) replies.set(m.threadId, (replies.get(m.threadId) ?? 0) + 1);
  // Everyone shows one row per conversation. Filters and search look inside threads too.
  const found = query.toLowerCase();
  const shown = chat.filter(
    (m) => TEST[filter](m) && (query ? fill({ agents }, m.text).toLowerCase().includes(found) : filter !== "all" || !m.threadId),
  );
  const root = chat.find((m) => m.id === threadId);
  const thread = threadId ? chat.filter((m) => m.threadId === threadId) : [];
  const threadAgent = root && [root.authorId, root.toId, ...thread.map((m) => m.authorId)].find((x) => x && agents[x]);

  useLayoutEffect(() => {
    if (pinned.current && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [shown.length, chat.length]);
  useEffect(() => {
    pinned.current = true;
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [filter, query]);

  return (
    <div className="flex h-[calc(100dvh-164px-var(--banner,0px))] gap-4 lg:h-full">
      <section aria-label="Team chat" className={clsx("card min-w-0 flex-1 flex-col overflow-hidden", threadId ? "hidden md:flex" : "flex")}>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3">
          <h1 className="text-[15px] font-semibold">Team chat</h1>
          <div className="relative w-full sm:w-[280px]">
            <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input
              type="text"
              role="searchbox"
              aria-label="Search messages"
              placeholder="Search messages"
              className="field pl-9 pr-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setSearch("")}
            />
            {search && (
              <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-1 top-1 grid h-7 w-7 place-items-center rounded-md text-faint hover:text-ink">
                <X size={14} />
              </button>
            )}
          </div>
          <Tabs label="Filter messages" value={filter} onChange={setFilter} options={FILTERS} />
          <p role="status" className={query ? "text-xs tabular-nums text-faint" : "sr-only"}>{query && `${shown.length} ${shown.length === 1 ? "message" : "messages"} found`}</p>
        </div>
        <div
          ref={box}
          className="scroll min-h-0 flex-1 overflow-y-auto py-2"
          onScroll={(e) => {
            const el = e.currentTarget;
            pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
          }}
        >
          {shown.length === 0 && (
            <Empty title={query ? `Nothing matches "${query}"` : "No messages match"} body={query ? "Try a shorter word, or switch the filter to Everyone." : "Try another filter, or write the first one."} />
          )}
          {shown.map((m) => (
            <Message key={m.id} m={m} query={query} replies={replies.get(m.threadId ?? m.id)} onThread={() => setThreadId(m.threadId ?? m.id)} />
          ))}
        </div>
        <Composer />
      </section>

      {threadId && (
        <section aria-label="Thread" className="card flex w-full flex-col overflow-hidden md:w-[340px] md:shrink-0">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="text-[13px] font-medium">Thread</h2>
            <button type="button" aria-label="Close thread" onClick={() => setThreadId(null)} className="text-soft hover:text-ink">
              <X size={16} />
            </button>
          </div>
          <div className="scroll min-h-0 flex-1 overflow-y-auto py-2">
            {root ? <Message m={root} query={query} /> : <p className="px-4 py-2 text-[13px] text-faint">The first message is no longer loaded.</p>}
            {thread.length > 0 && <div className="mx-4 my-2 border-t border-line" />}
            {thread.map((m) => <Message key={m.id} m={m} query={query} />)}
          </div>
          <Composer key={threadId} threadId={threadId} defaultTo={threadAgent} />
        </section>
      )}
    </div>
  );
}
