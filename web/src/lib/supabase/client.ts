import { createBrowserClient } from "@supabase/ssr";

/** Browser Supabase client (anon). Prefer server actions for this MVP. */
export function createBrowserSupabase() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
