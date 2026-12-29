import { createHash, randomBytes } from "node:crypto";

/*
 * A key is 32 random bytes, so a plain SHA-256 is enough: there is nothing to guess.
 * (Passwords are different. People choose those, so they need a slow hash.)
 */
const SHAPE = /^ad_live_[A-Za-z0-9_-]{43}$/;

export const newKey = () => `ad_live_${randomBytes(32).toString("base64url")}`;
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** Reads "Authorization: Bearer ad_live_…". Anything else is no key at all. */
export function bearerKey(header: string | null) {
  const key = header?.match(/^Bearer (\S+)$/i)?.[1];
  return key && SHAPE.test(key) ? key : null;
}
