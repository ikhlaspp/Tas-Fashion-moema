import { headers } from "next/headers";

/**
 * Simple in-memory fixed-window rate limiter.
 *
 * Single-instance only — on Vercel Fluid Compute each warm instance keeps its
 * own counter, so a determined attacker can still get N * instance_count
 * requests through. Good enough to stop obvious spam (double-submits, bots
 * hitting the endpoint in a tight loop). For multi-instance hard caps,
 * swap this out for Upstash Redis or a Supabase-backed counter.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export function rateLimit(
  key: string,
  opts: { limit: number; windowMs: number }
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
    return { ok: true };
  }

  if (existing.count >= opts.limit) {
    return { ok: false, retryAfterSec: Math.ceil((existing.resetAt - now) / 1000) };
  }

  existing.count += 1;
  return { ok: true };
}

/**
 * Best-effort client IP extraction from request headers.
 * Falls back to "unknown" so the limiter still works (all anonymous callers
 * share one bucket — intentionally conservative).
 */
export async function getClientIp(): Promise<string> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  const real = h.get("x-real-ip");
  if (real) return real.trim();
  return "unknown";
}
