import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number;
}

const MAX_REQUESTS = 15;
const WINDOW_MS = 60_000;

let upstashLimiter: Ratelimit | null = null;

function getUpstashLimiter(): Ratelimit | null {
  if (upstashLimiter) return upstashLimiter;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const redis = new Redis({ url, token });
  upstashLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(MAX_REQUESTS, "1 m"),
    analytics: true,
    prefix: "local_service_ai_chat",
  });
  return upstashLimiter;
}

// In-memory sliding window fallback for local development or when Upstash is unconfigured
const memoryStore = new Map<string, number[]>();

function memoryRateLimit(identifier: string): RateLimitResult {
  const now = Date.now();
  const windowStart = now - WINDOW_MS;
  const timestamps = (memoryStore.get(identifier) ?? []).filter((ts) => ts > windowStart);

  if (timestamps.length >= MAX_REQUESTS) {
    const oldest = timestamps[0] ?? now;
    return {
      success: false,
      remaining: 0,
      reset: oldest + WINDOW_MS,
    };
  }

  timestamps.push(now);
  memoryStore.set(identifier, timestamps);

  // Light cleanup to prevent unbounded growth in long-running processes
  if (memoryStore.size > 5000) {
    for (const [key, list] of memoryStore.entries()) {
      if (list.every((ts) => ts <= windowStart)) {
        memoryStore.delete(key);
      }
    }
  }

  return {
    success: true,
    remaining: Math.max(0, MAX_REQUESTS - timestamps.length),
    reset: now + WINDOW_MS,
  };
}

export async function checkChatRateLimit(identifier: string): Promise<RateLimitResult> {
  const limiter = getUpstashLimiter();
  if (limiter) {
    const result = await limiter.limit(identifier);
    return {
      success: result.success,
      remaining: result.remaining,
      reset: result.reset,
    };
  }
  return memoryRateLimit(identifier);
}
