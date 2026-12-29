"use client";
import clsx from "clsx";
import { BarChart3, Code2, LayoutDashboard, MessagesSquare, Settings, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { TEAM } from "@/lib/seed";
import { LIVE, activeCount, pendingCount, useStore } from "@/lib/store";
import { Logo } from "../ui/logo";
import { Bell } from "./bell";
import { Connect } from "./connect";
import { DemoBanner } from "./demo-banner";
import { Drawer } from "./drawer";
import { Runtime } from "./runtime";
import { Toasts } from "./toasts";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/chat", label: "Team chat", icon: MessagesSquare },
  { href: "/approvals", label: "Approvals", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/integrate", label: "Integrate", icon: Code2 },
];

function Nav({ mobile }: { mobile?: boolean }) {
  const path = usePathname();
  const pending = useStore(pendingCount);
  return (
    <nav aria-label="Main" className={mobile ? "grid grid-cols-6" : "space-y-0.5"}>
      {NAV.map(({ href, label, icon: Icon }) => {
        const on = path === href;
        const badge = href === "/approvals" && pending > 0;
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={clsx(
              "relative transition-colors",
              mobile
                ? "flex flex-col items-center gap-1 py-2 text-[10px]"
                : "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium",
              on ? (mobile ? "text-primary-soft" : "bg-[#1E1E22] text-ink") : "text-soft hover:text-ink",
            )}
          >
            <Icon size={mobile ? 18 : 16} aria-hidden />
            {label}
            {badge && (
              <span
                className={clsx(
                  "rounded-full bg-warn px-1.5 text-[10px] font-semibold leading-4 text-black tabular-nums",
                  mobile ? "absolute right-1/2 top-1 translate-x-5" : "ml-auto",
                )}
              >
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

const HIDE_BANNER = "agentdash.banner.v1";
const never = () => () => {};
function bannerHidden() {
  try {
    return !!localStorage.getItem(HIDE_BANNER);
  } catch {
    // Storage can be blocked. The banner then comes back on the next visit.
    return false;
  }
}

export function Shell({ children }: { children: React.ReactNode }) {
  const active = useStore(activeCount);
  const setConnecting = useStore((s) => s.setConnecting);
  const [closed, setClosed] = useState(false);
  // The server can't see storage, so its page always has the banner.
  const hidden = useSyncExternalStore(never, bannerHidden, () => false);
  const banner = !LIVE && !hidden && !closed;
  const dismiss = () => {
    setClosed(true);
    try {
      localStorage.setItem(HIDE_BANNER, "1");
    } catch {}
  };

  return (
    <div className={clsx("flex min-h-screen flex-col lg:h-screen lg:overflow-hidden", banner ? "[--banner:52px] sm:[--banner:40px]" : "[--banner:0px]")}>
      <Runtime />
      {banner && <DemoBanner onDismiss={dismiss} />}
      <div className="flex min-h-0 flex-1">
      <aside className="hidden w-[208px] shrink-0 flex-col border-r border-line p-3 lg:flex">
        <Link href="/" className="mb-5 flex h-9 items-center px-2 text-[15px]">
          <Logo size={22} />
        </Link>
        <Nav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-bg/90 px-4 backdrop-blur lg:px-6">
          <Link href="/" className="text-sm lg:hidden" aria-label="AgentDash home">
            <Logo size={22} />
          </Link>
          <span className="hidden text-sm font-medium sm:inline lg:text-ink">{TEAM}</span>
          {!LIVE && !banner && (
            <button type="button" onClick={() => setConnecting(true)} title="Simulated data. See how connecting an agent would work." className="rounded-md border border-primary/40 bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary-soft hover:bg-primary/20">
              Demo
            </button>
          )}
          <span className="ml-auto inline-flex items-center gap-2 text-[13px] text-soft">
            <span className="relative h-2 w-2">
              <span className="absolute inset-0 animate-ring rounded-full bg-ok" />
              <span className="absolute inset-0 rounded-full bg-ok" />
            </span>
            <span>
              <span className="tabular-nums text-ink">{active}</span> agents active
            </span>
          </span>
          <Bell />
        </header>
        <main className="scroll min-w-0 flex-1 p-4 pb-24 lg:overflow-y-auto lg:p-6">{children}</main>
      </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur lg:hidden">
        <Nav mobile />
      </div>
      <Drawer />
      <Toasts />
      <Connect />
    </div>
  );
}
