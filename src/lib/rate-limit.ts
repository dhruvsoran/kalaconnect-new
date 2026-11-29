import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

type Result = { success: boolean; remaining: number; reset: number };

let redis: Redis | null | undefined;
// One limiter per (maxAttempts, window) so each caller's limit is honoured
const limiters = new Map<string, Ratelimit>();

function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  redis = url && token ? new Redis({ url, token }) : null;
  return redis;
}

function getLimiter(maxAttempts: number, windowSec: number): Ratelimit | null {
  const r = getRedis();
  if (!r) return null;
  const key = `${maxAttempts}:${windowSec}`;
  let limiter = limiters.get(key);
  if (!limiter) {
    limiter = new Ratelimit({
      redis: r,
      limiter: Ratelimit.slidingWindow(maxAttempts, `${windowSec} s`),
      prefix: `kc-rl:${key}`,
      analytics: false,
    });
    limiters.set(key, limiter);
  }
  return limiter;
}

const inMemory = new Map<string, { count: number; resetAt: number }>();
let lastSweep = 0;

function checkInMemory(identifier: string, maxAttempts: number, windowMs: number): Result {
  const now = Date.now();
  // Evict expired entries so the map can't grow forever
  if (now - lastSweep > 60_000 || inMemory.size > 10_000) {
    for (const [k, v] of inMemory) if (now > v.resetAt) inMemory.delete(k);
    lastSweep = now;
  }
  const record = inMemory.get(identifier);
  if (!record || now > record.resetAt) {
    inMemory.set(identifier, { count: 1, resetAt: now + windowMs });
    return { success: true, remaining: maxAttempts - 1, reset: now + windowMs };
  }
  if (record.count >= maxAttempts) {
    return { success: false, remaining: 0, reset: record.resetAt };
  }
  record.count++;
  return { success: true, remaining: maxAttempts - record.count, reset: record.resetAt };
}

let warned = false;

export async function checkRateLimit(identifier: string, maxAttempts = 5, windowSec = 60): Promise<Result> {
  const limiter = getLimiter(maxAttempts, windowSec);
  if (!limiter) {
    if (!warned && process.env.NODE_ENV === 'production') {
      console.warn('[rate-limit] Upstash Redis not configured, using in-memory fallback');
      warned = true;
    }
    return checkInMemory(identifier, maxAttempts, windowSec * 1000);
  }
  try {
    const result = await limiter.limit(identifier);
    return { success: result.success, remaining: result.remaining, reset: result.reset };
  } catch (e) {
    // Redis outage must not take auth down — fall back to per-instance limits
    console.error('[rate-limit] Upstash error, falling back to in-memory', e);
    return checkInMemory(identifier, maxAttempts, windowSec * 1000);
  }
}
