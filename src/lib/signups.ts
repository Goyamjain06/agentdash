/** The early-access form saves to Supabase, so it only shows when both values were set at build time. */
export const SIGNUPS_OPEN = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
