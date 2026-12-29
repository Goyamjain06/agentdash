import { NextResponse } from "next/server";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
export const fail = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

export const notSetUp = () => fail(503, "not_configured", "This server isn't connected to a database yet");

/** Reads a JSON body, giving up early if it is too big. */
export async function readJson(req: Request, maxBytes: number): Promise<{ body: unknown } | { response: NextResponse }> {
  const tooBig = () => ({ response: fail(413, "too_large", `The body must be under ${Math.round(maxBytes / 1024)} KB`) });
  if (Number(req.headers.get("content-length")) > maxBytes) return tooBig();
  const reader = req.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return tooBig();
    }
    parts.push(value);
  }
  try {
    return { body: JSON.parse(Buffer.concat(parts).toString("utf8")) };
  } catch {
    return { response: fail(400, "invalid_json", "The body isn't valid JSON") };
  }
}

/** Runs a route. If anything unexpected breaks, the caller learns that it failed and the log says why. */
export async function guarded(run: () => Promise<NextResponse>) {
  try {
    return await run();
  } catch (e) {
    console.error("api:", e instanceof Error ? e.message : e);
    return fail(503, "unavailable", "Something went wrong. Nothing was approved. Try again in a minute");
  }
}
