import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";

  if (!EMAIL.test(email) || email.length > 254) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  // Hidden field that only bots fill in.
  if (body.company) return NextResponse.json({ ok: true });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json(
      { error: "Sign-ups aren't open yet, so your email was not saved. The demo is open to everyone." },
      { status: 503 },
    );
  }

  const { error } = await createClient(url, key, { auth: { persistSession: false } })
    .from("waitlist")
    .insert({ email });

  // 23505: already on the list, which is a success for the person signing up.
  if (error && error.code !== "23505") {
    console.error("waitlist insert failed:", error.code, error.message);
    return NextResponse.json({ error: "We couldn't save your email. Try again in a minute." }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
