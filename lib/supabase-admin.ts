import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined" && process.env.NODE_ENV !== "test") {
  throw new Error("The Supabase service-role client must never run in the browser.");
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_KEY) {
  throw new Error("Missing server-side Supabase configuration.");
}

// This client bypasses RLS. Import it only from trusted server modules.
export const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
