"use client";
import { useState } from "react";

export function SignIn({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/live/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      if (res.ok) return onDone();
      setError((await res.json().catch(() => null))?.error?.message ?? "Sign-in failed. Try again.");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit} className="card mx-auto mt-10 max-w-sm p-6">
      <h1 className="text-xl font-semibold tracking-tight">Sign in to approve</h1>
      <p className="mt-1.5 text-sm text-soft">These are real requests from real agents. Only approvers can see them.</p>
      <label htmlFor="email" className="mt-5 block text-[13px] text-soft">Email</label>
      <input id="email" name="email" type="email" required autoComplete="username" className="field mt-1.5 h-11 text-sm" />
      <label htmlFor="password" className="mt-4 block text-[13px] text-soft">Password</label>
      <input id="password" name="password" type="password" required autoComplete="current-password" className="field mt-1.5 h-11 text-sm" />
      <p role="alert" className={error ? "mt-3 text-[13px] text-red-400" : "sr-only"}>{error}</p>
      <button type="submit" disabled={busy} className="btn btn-primary mt-5 h-11 w-full text-sm">{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
