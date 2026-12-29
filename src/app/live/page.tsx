import type { Metadata } from "next";
import { Live } from "@/components/live/live";

export const metadata: Metadata = { title: "Live approvals", robots: { index: false } };

/** Holds no data. Everything comes from /api/live, which checks the person each time. */
export default function LivePage() {
  return <Live />;
}
