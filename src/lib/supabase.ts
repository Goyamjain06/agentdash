import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useStore } from "./store";
import type { AgentEvent } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;
export function supabase() {
  if (!url || !key) return null;
  return (client ??= createClient(url, key, { auth: { persistSession: false } }));
}

/** One row of public.agent_events. See supabase/migrations. */
interface EventRow {
  kind: AgentEvent["kind"];
  actor_id: string;
  target_id: string | null;
  body: string;
  pr: number | null;
  payload: Pick<AgentEvent, "prTitle" | "detail" | "threadId" | "approval"> | null;
}

export const toEvent = (row: EventRow): AgentEvent => ({
  ...(row.payload ?? {}),
  kind: row.kind,
  actorId: row.actor_id,
  targetId: row.target_id ?? undefined,
  text: row.body,
  pr: row.pr ?? undefined,
});

/** Streams new events into the store. Returns a function that stops the stream. */
export function streamEvents() {
  const db = supabase();
  if (!db) {
    console.error("NEXT_PUBLIC_DATA_SOURCE is 'supabase' but the Supabase URL or key is missing.");
    return () => {};
  }
  const channel = db
    .channel("agent-events")
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "agent_events" }, ({ new: row }) => {
      const event = toEvent(row as EventRow);
      const { emit, patchAgent, agents } = useStore.getState();
      emit(event);
      if (event.kind !== "blocked" && agents[event.actorId]) {
        patchAgent(event.actorId, { status: "working", ...(event.prTitle ? { task: event.prTitle } : {}) });
      }
    })
    .subscribe();
  return () => void db.removeChannel(channel);
}
