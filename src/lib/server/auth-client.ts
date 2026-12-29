import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Supabase sign-in, kept in cookies that page scripts can't read. Null when it isn't set up. */
export async function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && !url.startsWith("http://"), path: "/" },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => all.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  }).auth;
}
