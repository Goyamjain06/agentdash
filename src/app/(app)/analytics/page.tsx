import type { Metadata } from "next";
import { LazyAnalytics } from "@/components/analytics/lazy";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return <LazyAnalytics />;
}
