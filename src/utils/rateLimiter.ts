export interface RateLimitRule {
  windowMs: number;
  maxRequests: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

/**
 * Pure in-memory sliding-window rate limiter supporting multiple time windows per key.
 * Prunes expired timestamps automatically to keep memory usage bounded.
 */
export class SlidingWindowRateLimiter {
  private readonly buckets = new Map<string, number[]>();
  private readonly rules: RateLimitRule[];
  private readonly maxWindowMs: number;
  private opsSincePrune = 0;

  constructor(rules: RateLimitRule[]) {
    if (rules.length === 0) {
      throw new Error('At least one rate limit rule is required.');
    }
    this.rules = rules;
    this.maxWindowMs = Math.max(...rules.map((r) => r.windowMs));
  }

  check(key: string, nowMs: number = Date.now()): RateLimitResult {
    const cutoff = nowMs - this.maxWindowMs;
    const existing = this.buckets.get(key) || [];
    const active = existing.filter((ts) => ts > cutoff);

    let worstRetryMs = 0;
    let minRemaining = Infinity;

    for (const rule of this.rules) {
      const ruleCutoff = nowMs - rule.windowMs;
      const windowHits = active.filter((ts) => ts > ruleCutoff);
      const remaining = Math.max(0, rule.maxRequests - windowHits.length);
      minRemaining = Math.min(minRemaining, remaining);

      if (windowHits.length >= rule.maxRequests) {
        const oldestInWindow = windowHits[0];
        const retryMs = Math.max(1000, oldestInWindow + rule.windowMs - nowMs);
        worstRetryMs = Math.max(worstRetryMs, retryMs);
      }
    }

    if (worstRetryMs > 0) {
      this.buckets.set(key, active);
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(worstRetryMs / 1000),
        remaining: 0,
      };
    }

    active.push(nowMs);
    this.buckets.set(key, active);
    this.opsSincePrune += 1;

    if (this.opsSincePrune >= 200) {
      this.prune(nowMs);
      this.opsSincePrune = 0;
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, minRemaining - 1),
    };
  }

  prune(nowMs: number = Date.now()): void {
    const cutoff = nowMs - this.maxWindowMs;
    for (const [key, timestamps] of this.buckets.entries()) {
      const active = timestamps.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }

  get size(): number {
    return this.buckets.size;
  }
}
