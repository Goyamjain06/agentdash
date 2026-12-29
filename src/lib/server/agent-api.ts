import { publicId, statusOf, type ApprovalRow } from "./approvals";
import { getDb, type Db } from "./db";
import { fail, guarded, notSetUp } from "./http";
import { bearerKey, hashKey } from "./keys";
import type { CallFunction } from "./refunds";

type Response = ReturnType<typeof fail>;

/** Lets a request through only with a known key that hasn't been revoked. */
export const withKey = (req: Request, run: (db: Db, keyId: string) => Promise<Response>) =>
  guarded(async () => {
    const db = getDb();
    if (!db) return notSetUp();
    const key = bearerKey(req.headers.get("authorization"));
    const found = key && (await db.findKey(hashKey(key)));
    // One answer for missing, wrong and revoked, so it gives nothing away.
    if (!found) return fail(401, "invalid_key", "The API key is missing or wrong");
    return run(db, found.id);
  });

/** The same, for keys that may also handle refunds. The database checks that on every call. */
export const withRefundKey = (req: Request, run: (call: CallFunction, keyId: string) => Promise<Response>) =>
  withKey(req, async (db, keyId) => {
    try {
      return await run(db.refunds, keyId);
    } catch (e) {
      if ((e as { code?: string }).code === "AD403") return fail(403, "not_allowed", "This API key may not handle refunds");
      throw e;
    }
  });

/** What an agent sees. */
export const forAgent = (r: ApprovalRow) => ({
  approvalId: publicId(r.id),
  status: statusOf(r),
  decision: r.decision,
  approvedBy: r.decision === "approved" ? r.decided_by : null,
  decidedBy: r.decided_by,
  decidedAt: r.decided_at,
  note: r.note,
  createdAt: r.created_at,
  expiresAt: r.expires_at,
});
