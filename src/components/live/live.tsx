"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveQueue } from "@/lib/live";
import { Empty, Tabs } from "../ui/bits";
import { Logo } from "../ui/logo";
import { LiveCard } from "./card";
import { SignIn } from "./sign-in";

const EVERY = 3000;
/** Green is only for approvals. Red is for something that went wrong. */
const TONE = { approved: "border-ok/40 text-green-300", rejected: "border-line bg-raised text-ink", problem: "border-bad/40 text-red-300" };
type View = "loading" | "signed-out" | "not-allowed" | "not-set-up" | "ready";

export function Live() {
  const [view, setView] = useState<View>("loading");
  const [queue, setQueue] = useState<LiveQueue>();
  const [tab, setTab] = useState<"waiting" | "done">("waiting");
  const [stale, setStale] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: keyof typeof TONE }>();
  // Counts down between refreshes. The database still has the last word.
  const [age, setAge] = useState(0);
  const loadedAt = useRef(0);
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const res = await fetch("/api/live/approvals", { cache: "no-store" });
      const body = await res.json();
      // A newer refresh is on its way, so this answer is already old.
      if (mine !== turn.current) return;
      if (res.ok) {
        loadedAt.current = Date.now();
        setAge(0);
        setQueue(body);
        setStale(false);
        return setView("ready");
      }
      if (res.status === 401 || res.status === 403 || body?.error?.code === "not_configured") {
        setQueue(undefined);
        return setView(res.status === 401 ? "signed-out" : res.status === 403 ? "not-allowed" : "not-set-up");
      }
      setStale(true);
    } catch {
      if (mine === turn.current) setStale(true);
    }
  }, []);

  // The rule can't see that load() only sets state after the server has answered.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (view !== "ready") return;
    const refresh = setInterval(() => !document.hidden && void load(), EVERY);
    const tick = setInterval(() => setAge((Date.now() - loadedAt.current) / 1000), 1000);
    const back = () => !document.hidden && void load();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(refresh);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", back);
    };
  }, [view, load]);

  async function decide(id: string, decision: "approved" | "rejected", note: string) {
    setMessage(undefined);
    try {
      const res = await fetch(`/api/live/approvals/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, note }),
      });
      const body = await res.json().catch(() => null);
      setMessage(res.ok ? { text: `${decision === "approved" ? "Approved" : "Rejected"}: ${body.approval.title}`, tone: decision } : { text: `${body?.error?.message ?? "Your decision was not saved. Try again"}.`, tone: "problem" });
    } catch {
      setMessage({ text: "We couldn't reach the server, so we don't know if your decision was saved. Check the list before trying again.", tone: "problem" });
    }
    await load();
  }

  async function signOut() {
    turn.current++;
    const ok = await fetch("/api/live/session", { method: "DELETE" }).then((r) => r.ok, () => false);
    if (!ok) return setMessage({ text: "You're still signed in. Try signing out again.", tone: "problem" });
    setQueue(undefined);
    setMessage(undefined);
    setView("signed-out");
  }

  const items = queue?.[tab] ?? [];
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex min-h-14 max-w-[860px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <Link href="/" aria-label="AgentDash home" className="text-[15px]"><Logo size={22} /></Link>
          {(queue || view === "not-allowed") && (
            <div className="ml-auto flex min-w-0 items-center gap-3">
              {queue && <span className="hidden min-w-0 truncate text-[13px] text-soft sm:block">{queue.email}</span>}
              <button type="button" className="btn h-8" onClick={signOut}>Sign out</button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-[860px] px-4 py-6">
        {view === "loading" && <p className="py-20 text-center text-[13px] text-faint">{stale ? "We couldn't reach the server. Reload the page to try again." : "Loading…"}</p>}
        {view === "not-set-up" && <Empty title="Live approvals aren't set up here" body="This site has no approval database connected. The demo works without one." />}
        {view === "not-allowed" && <Empty title="This account can't approve changes" body="Ask the person who runs AgentDash to add your email, or sign out and use another account." />}
        {view === "signed-out" && <SignIn onDone={load} />}
        {view === "ready" && queue && (
          <>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-semibold tracking-tight">Live approvals</h1>
                <p className="mt-1 text-sm text-soft">Real agents are waiting for these. A decision is final.</p>
              </div>
              <Tabs label="Status" value={tab} onChange={setTab} options={[{ value: "waiting", label: "Waiting", count: queue.waiting.length }, { value: "done", label: "Finished", count: queue.done.length }]} />
            </div>
            <div role="status">
              {message && <p className={`mb-4 rounded-lg border px-4 py-2.5 text-[13px] ${TONE[message.tone]}`}>{message.text}</p>}
              {stale && <p className="mb-4 rounded-lg border border-warn/40 px-4 py-2.5 text-[13px] text-warn">We can&apos;t reach the server right now, so this list may be out of date.</p>}
            </div>
            <div className="space-y-4">
              {items.map((a) => <LiveCard key={a.id} a={a} left={Math.max(0, a.secondsLeft - age)} onDecide={tab === "waiting" ? decide : undefined} />)}
              {items.length === 0 && (
                <div className="card">
                  {tab === "waiting" ? <Empty title="Nothing is waiting on you" body="Requests from your agents show up here within a few seconds." /> : <Empty title="Nothing finished yet" body="Decided and expired requests are kept here." />}
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
