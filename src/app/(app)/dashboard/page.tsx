import type { Metadata } from "next";
import { Feed } from "@/components/dashboard/feed";
import { NetworkPanel } from "@/components/dashboard/network-panel";
import { Stats } from "@/components/dashboard/stats";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <div className="grid gap-4 xl:h-full xl:min-h-[640px] xl:grid-cols-[minmax(0,1fr)_316px]">
      <h1 className="sr-only">Dashboard</h1>
      <div className="flex min-w-0 flex-col gap-4 xl:min-h-0">
        <Stats />
        <NetworkPanel />
      </div>
      <Feed />
    </div>
  );
}
