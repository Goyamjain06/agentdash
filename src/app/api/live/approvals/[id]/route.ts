import { databaseId } from "@/lib/server/approvals";
import { sameSite, withApprover, wrongSite } from "@/lib/server/approver";
import { forApprover } from "@/lib/server/for-approver";
import { fail, json, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Approve or reject. Who decided comes from the session, never from the request. */
export const POST = async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!sameSite(req)) return wrongSite();
  return withApprover(async (db, email) => {
    const read = await readJson(req, 16 * 1024);
    if ("response" in read) return read.response;
    const { decision, note } = (read.body ?? {}) as Record<string, unknown>;
    if (decision !== "approved" && decision !== "rejected") return fail(422, "invalid_field", "decision must be approved or rejected");
    if (note !== undefined && (typeof note !== "string" || note.length > 1000 || note.includes("\0"))) {
      return fail(422, "invalid_field", "note must be text of up to 1000 characters");
    }
    const id = databaseId((await params).id);
    if (!id) return fail(404, "not_found", "No approval has that ID");

    const result = await db.decide(id, decision, email, note?.trim() || null);
    if (result.ok) return json({ approval: forApprover(result.row) });
    if (result.why === "missing") return fail(404, "not_found", "No approval has that ID");
    const message = result.why === "expired" ? "This request expired before you decided. Your choice was not saved" : `Already ${result.row?.decision} by ${result.row?.decided_by}. Your choice was not saved`;
    return json({ error: { code: result.why, message }, approval: result.row && forApprover(result.row) }, 409);
  });
};
