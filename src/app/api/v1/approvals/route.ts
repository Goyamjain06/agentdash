import { forAgent, withKey } from "@/lib/server/agent-api";
import { parseApproval } from "@/lib/server/approvals";
import { fail, json, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export const POST = (req: Request) =>
  withKey(req, async (db, keyId) => {
    const read = await readJson(req, 512 * 1024);
    if ("response" in read) return read.response;
    const parsed = parseApproval(read.body);
    if ("problem" in parsed) return fail(422, "invalid_field", parsed.problem);
    const row = await db.create(keyId, parsed.input);
    // Only bookkeeping, so it must not fail a request that was already saved.
    await db.touchKey(keyId).catch((e) => console.error("api: last_used_at", e.message));
    return json(forAgent(row), 201);
  });
