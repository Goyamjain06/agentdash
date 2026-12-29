import type { LiveQueue } from "@/lib/live";
import { withApprover } from "@/lib/server/approver";
import { forApprover } from "@/lib/server/for-approver";
import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const GET = () =>
  withApprover(async (db, email) => {
    const { waiting, done } = await db.list();
    return json({ email, waiting: waiting.map(forApprover), done: done.map(forApprover) } satisfies LiveQueue);
  });
