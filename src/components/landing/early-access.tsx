"use client";
import { useState } from "react";

export function EarlyAccess() {
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setState("sending");
    setError("");
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), company: form.get("company") }),
      });
      if (res.ok) return setState("done");
      const data = await res.json().catch(() => null);
      setError(data?.error ?? "We couldn't save your email. Try again in a minute.");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    }
    setState("idle");
  }

  if (state === "done") return <p role="status" className="text-lg font-medium">You&apos;re on the list. We&apos;ll email you when your spot opens.</p>;

  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input name="email" type="email" required maxLength={254} autoComplete="email" aria-label="Work email" placeholder="you@company.com" className="field h-11 text-sm" />
        <input name="company" tabIndex={-1} autoComplete="off" aria-hidden className="hidden" />
        <button type="submit" disabled={state === "sending"} className="btn btn-primary h-11 px-5 text-sm">
          {state === "sending" ? "Sending…" : "Request early access"}
        </button>
      </div>
      <p role="alert" className="mt-3 min-h-5 text-[13px] text-amber-300">{error}</p>
    </form>
  );
}
