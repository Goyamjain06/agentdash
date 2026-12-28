import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
/** Social sites need a full address for the preview image, so this never falls back to localhost. */
const SITE = process.env.NEXT_PUBLIC_URL || (vercel ? `https://${vercel}` : "https://agentdash-phi.vercel.app");
const OG = { url: `${SITE.replace(/\/$/, "")}/og.png`, width: 1200, height: 630, alt: "AgentDash. See your AI agents think, work, and ship." };

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "AgentDash: see your AI agents think, work, and ship", template: "%s · AgentDash" },
  description: "Real-time visibility into every AI agent on your engineering team.",
  openGraph: {
    title: "AgentDash",
    description: "See your AI agents think, work, and ship.",
    type: "website",
    siteName: "AgentDash",
    images: [OG],
  },
  twitter: { card: "summary_large_image", images: [OG] },
};

export const viewport: Viewport = { themeColor: "#0A0A0A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
