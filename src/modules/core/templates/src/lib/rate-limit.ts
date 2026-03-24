import Redis from "ioredis";

let redis: Redis | null = null;
const memoryStore = new Map<string, number[]>();
let memoryCleanupCounter = 0;

function getRedis(): Redis | null {
  if (redis) return redis;
  const url = process.env.REDIS_URL;
  if (!url) return null;
  try {
    redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      connectTimeout: 3000,
      lazyConnect: true,
      enableOfflineQueue: false,
    });
    redis.on("error", (err) => {
      console.warn("[rate-limit] Redis error:", err.message);
    });
    return redis;
  } catch {
    return null;
  }
}

function inMemoryRateLimit(key: string, config: RateLimitConfig): RateLimitResult {
  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const windowStart = now - windowMs;

  const existing = memoryStore.get(key) ?? [];
  const inWindow = existing.filter((timestamp) => timestamp > windowStart);
  inWindow.push(now);
  memoryStore.set(key, inWindow);

  memoryCleanupCounter += 1;
  if (memoryCleanupCounter % 100 === 0) {
    const fiveMinutesAgo = now - 5 * 60 * 1000;
    for (const [storeKey, timestamps] of memoryStore.entries()) {
      const recent = timestamps.filter((timestamp) => timestamp > fiveMinutesAgo);
      if (recent.length === 0) {
        memoryStore.delete(storeKey);
      } else {
        memoryStore.set(storeKey, recent);
      }
    }
  }

  const count = inWindow.length;
  const remaining = Math.max(0, config.limit - count);

  return {
    success: count <= config.limit,
    remaining,
    resetAt: now + windowMs,
  };
}

export interface RateLimitConfig {
  /** Max requests per window */
  limit: number;
  /** Window size in seconds */
  windowSeconds: number;
}

export interface RateLimitResult {
  success: boolean;
  remaining: number;
  resetAt: number;
}

/**
 * Redis-backed sliding window rate limiter.
 * Falls back to an in-memory sliding window if Redis is unavailable.
 */
export async function rateLimit(
  key: string,
  config: RateLimitConfig = { limit: 10, windowSeconds: 60 }
): Promise<RateLimitResult> {
  const client = getRedis();
  if (!client) {
    return inMemoryRateLimit(key, config);
  }

  const now = Date.now();
  const windowMs = config.windowSeconds * 1000;
  const windowStart = now - windowMs;
  const redisKey = `rl:${key}`;

  try {
    // Sliding window counter using a sorted set
    const pipeline = client.pipeline();
    // Remove expired entries
    pipeline.zremrangebyscore(redisKey, 0, windowStart);
    // Add current request
    pipeline.zadd(redisKey, now, `${now}:${Math.random()}`);
    // Count requests in window
    pipeline.zcard(redisKey);
    // Set TTL on the key
    pipeline.pexpire(redisKey, windowMs);

    const results = await pipeline.exec();
    if (!results) {
      console.warn("[rate-limit] Redis pipeline returned null — falling back to in-memory limiter");
      return inMemoryRateLimit(key, config);
    }

    const count = (results[2][1] as number) ?? 0;
    const remaining = Math.max(0, config.limit - count);
    const resetAt = now + windowMs;

    if (count > config.limit) {
      return { success: false, remaining: 0, resetAt };
    }

    return { success: true, remaining, resetAt };
  } catch (err) {
    console.warn("[rate-limit] Redis error — falling back to in-memory limiter:", err);
    return inMemoryRateLimit(key, config);
  }
}

/**
 * Get client IP from request headers.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "127.0.0.1";
}
