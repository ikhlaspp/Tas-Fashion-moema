import { headers } from "next/headers";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

/**
 * Shared fixed-window rate limiter backed by an atomic PostgreSQL RPC.
 * Keys are hashed before storage so emails and IP addresses are not persisted.
 */
export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };
type FallbackBucket = { count: number; resetAt: number };
const fallbackBuckets = new Map<string, FallbackBucket>();

function fallbackRateLimit(
  keyHash: string,
  opts: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const existing = fallbackBuckets.get(keyHash);
  if (!existing || existing.resetAt <= now) {
    fallbackBuckets.set(keyHash, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true };
  }
  existing.count = Math.min(opts.limit + 1, existing.count + 1);
  return existing.count <= opts.limit
    ? { ok: true }
    : { ok: false, retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1_000)) };
}

export async function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): Promise<RateLimitResult> {
  const keyHash = createHash("sha256").update(key).digest("hex");
  const windowSeconds = Math.max(1, Math.ceil(opts.windowMs / 1_000));
  const { data, error } = await supabaseAdmin.rpc("consume_rate_limit", {
    p_key_hash: keyHash,
    p_limit: opts.limit,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    if (error.code === "PGRST202") {
      console.warn("Shared rate-limit migration is not deployed; using instance-local fallback.");
      return fallbackRateLimit(keyHash, opts);
    }
    console.error("Rate limit unavailable:", { code: error.code });
    // Sensitive mutations fail closed if the shared limiter is unavailable.
    return { ok: false, retryAfterSec: 60 };
  }

  const result = Array.isArray(data) ? data[0] : data;
  if (result?.allowed) return { ok: true };
  return {
    ok: false,
    retryAfterSec: Math.max(1, Number(result?.retry_after_seconds) || windowSeconds),
  };
}

/**
 * Best-effort client IP extraction from request headers.
 * Falls back to "unknown" so the limiter still works (all anonymous callers
 * share one bucket — intentionally conservative).
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const vercelForwarded = h.get("x-vercel-forwarded-for");
  if (vercelForwarded) return vercelForwarded.split(",")[0].trim();
  const real = h.get("x-real-ip");
  if (real) return real.trim();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}
