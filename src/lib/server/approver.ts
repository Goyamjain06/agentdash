import { authClient } from "./auth-client";
import { getDb, type Db } from "./db";
import { fail, guarded, notSetUp } from "./http";

type Response = ReturnType<typeof fail>;

/** APPROVER_EMAILS decides who may approve. Empty means nobody. */
export function mayApprove(email: string) {
  const allowed = (process.env.APPROVER_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

/** True only when the request was sent by a page on this same site. */
export function sameSite(req: Request) {
  const origin = req.headers.get("origin");
  try {
    return !!origin && new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export const wrongSite = () => fail(403, "wrong_site", "This request didn't come from AgentDash");

/** Checks the person on every request: signed in according to Supabase, and on the list right now. */
export const withApprover = (run: (db: Db, email: string) => Promise<Response>) =>
  guarded(async () => {
    const db = getDb();
    const auth = await authClient();
    if (!db || !auth) return notSetUp();
    // getUser asks Supabase. Reading the cookie alone would trust something the visitor can edit.
    const { data } = await auth.getUser();
    const user = data.user;
    if (!user?.email || !user.email_confirmed_at) return fail(401, "signed_out", "Sign in to continue");
    if (!mayApprove(user.email)) return fail(403, "not_allowed", "This account isn't allowed to approve changes");
    return run(db, user.email);
  });
