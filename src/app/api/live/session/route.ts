import { mayApprove, sameSite, wrongSite } from "@/lib/server/approver";
import { authClient } from "@/lib/server/auth-client";
import { fail, guarded, json, notSetUp, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** Sign in. Every failure looks the same, so no one can find out which emails are on the list. */
export const POST = (req: Request) =>
  guarded(async () => {
    if (!sameSite(req)) return wrongSite();
    const auth = await authClient();
    if (!auth) return notSetUp();
    const read = await readJson(req, 4096);
    if ("response" in read) return read.response;
    const { email, password } = (read.body ?? {}) as Record<string, unknown>;
    const wrong = () => fail(401, "wrong_login", "That email and password don't match an approver");
    if (typeof email !== "string" || typeof password !== "string" || !mayApprove(email)) return wrong();
    const { error } = await auth.signInWithPassword({ email: email.trim(), password });
    if (error?.status === 429) return fail(429, "slow_down", "Too many tries. Wait a minute, then try again");
    if (error && (!error.status || error.status >= 500)) throw error;
    return error ? wrong() : json({ ok: true });
  });

export const DELETE = (req: Request) =>
  guarded(async () => {
    if (!sameSite(req)) return wrongSite();
    // Only this browser. Other devices stay signed in.
    await (await authClient())?.signOut({ scope: "local" });
    return json({ ok: true });
  });
