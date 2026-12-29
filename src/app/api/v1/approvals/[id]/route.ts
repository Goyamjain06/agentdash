import { forAgent, withKey } from "@/lib/server/agent-api";
import { databaseId } from "@/lib/server/approvals";
import { fail, json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  withKey(req, async (db, keyId) => {
    const id = databaseId((await params).id);
    const row = id && (await db.get(id, keyId));
    // Someone else's approval looks the same as one that doesn't exist.
    return row ? json(forAgent(row)) : fail(404, "not_found", "No approval has that ID");
  });
