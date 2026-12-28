import type { Metadata } from "next";
import { Chat } from "@/components/app/chat";

export const metadata: Metadata = { title: "Team chat" };

export default function ChatPage() {
  return <Chat />;
}
