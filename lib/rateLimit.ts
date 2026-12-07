type Bucket = { stamps: number[] };

const MAX_BUCKETS = 2000;
const buckets = new Map<string, Bucket>();

/** Sliding window. `ok` is false when this key is over `limit` in `windowMs`. */
export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const existing = buckets.get(key);
  if (existing) buckets.delete(key);
  const bucket = existing ?? { stamps: [] };
  bucket.stamps = bucket.stamps.filter((stamp) => now - stamp < windowMs);
  if (bucket.stamps.length >= limit) {
    buckets.set(key, bucket);
    trim();
    const retryAfterSec = Math.max(1, Math.ceil((bucket.stamps[0] + windowMs - now) / 1000));
    return { ok: false, retryAfterSec };
  }
  bucket.stamps.push(now);
  buckets.set(key, bucket);
  trim();
  return { ok: true, retryAfterSec: 0 };
}

function trim() {
  while (buckets.size > MAX_BUCKETS) {
    const oldest = buckets.keys().next().value;
    if (oldest === undefined) break;
    buckets.delete(oldest);
  }
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  return first || request.headers.get("x-real-ip") || "local";
}

export function tooMany(retryAfterSec: number): Response {
  return Response.json(
    { error: "Too many requests. Wait a moment and try again." },
    { status: 429, headers: { "retry-after": String(retryAfterSec) } },
  );
}

/** Search can follow a debounced typeahead. */
export const SEARCH_LIMIT = { limit: 60, windowMs: 60_000 };
/** A desk load plus a few rebuilds. Video export stays in the browser. */
export const STORY_LIMIT = { limit: 24, windowMs: 60_000 };
/** The chart asks once per story, with room for a couple of repeats. */
export const LIQUIDATION_LIMIT = { limit: 30, windowMs: 60_000 };
/** The market strip loads once per desk visit. */
export const MARKET_LIMIT = { limit: 30, windowMs: 60_000 };
/** Narrative drafts are optional. Over this, the template is used instead. */
export const OPENAI_LIMIT = { limit: 6, windowMs: 10 * 60_000 };
export const OPENAI_CACHE_TTL = 15 * 60_000;
