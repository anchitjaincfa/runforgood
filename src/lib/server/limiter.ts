import "server-only";

export interface Limiter {
  consume(key: string, action: string, capacity: number, refillSeconds: number, cost?: number): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }>;
}

const MAX_BUCKETS = 5000;

/**
 * In-memory token bucket. Bucket holds up to `capacity` tokens and refills linearly so that an empty bucket is full again
 * after `refillSeconds`. `now` is injectable (ms) for deterministic tests. Per-instance only (preview adapter).
 */
export function createLimiter(now: () => number = () => Date.now()): Limiter {
  const buckets = new Map<string, { tokens: number; at: number }>();
  return {
    async consume(key, action, capacity, refillSeconds, cost = 1) {
      const id = `${key}|${action}`;
      const t = now();
      const rate = capacity / (refillSeconds * 1000); // tokens per ms
      const b = buckets.get(id) ?? { tokens: capacity, at: t };
      const tokens = Math.min(capacity, b.tokens + Math.max(0, t - b.at) * rate);
      let result: { allowed: boolean; remaining: number; retryAfterSeconds: number };
      let next = tokens;
      if (tokens >= cost) {
        next = tokens - cost;
        result = { allowed: true, remaining: Math.floor(next), retryAfterSeconds: 0 };
      } else {
        result = { allowed: false, remaining: Math.floor(tokens), retryAfterSeconds: Math.max(1, Math.ceil((cost - tokens) / rate / 1000)) };
      }
      buckets.delete(id); // re-insert => Map order == recency
      buckets.set(id, { tokens: next, at: t });
      if (buckets.size > MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest !== undefined) buckets.delete(oldest);
      }
      return result;
    },
  };
}

export const fixtureLimiter: Limiter = createLimiter();
