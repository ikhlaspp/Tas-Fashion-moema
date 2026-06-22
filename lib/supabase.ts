import { createClient } from '@supabase/supabase-js'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Public, read-only client. All access remains constrained by Supabase RLS.
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
