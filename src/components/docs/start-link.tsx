"use client";
import Link from "next/link";
import { useStore } from "@/lib/store";

/** Goes to the dashboard with the setup steps open. */
export function StartLink({ children }: { children: React.ReactNode }) {
  const setConnecting = useStore((s) => s.setConnecting);
  return <Link href="/dashboard" onClick={() => setConnecting(true)} className="btn btn-primary">{children}</Link>;
}
