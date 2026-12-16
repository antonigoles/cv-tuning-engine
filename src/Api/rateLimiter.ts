interface RateBucket {
    count: number;
    resetAt: number;
}

export interface RateLimitResult {
    allowed: boolean;
    remaining: number;
    retryAfterSeconds: number;
}

class RateLimiter {
    private buckets = new Map<string, RateBucket>();
    private lastCleanup = Date.now();

    constructor(
        private maxRequests: number,
        private windowMs: number,
    ) {}

    public check(key: string, now = Date.now()): RateLimitResult {
        if (now - this.lastCleanup > this.windowMs) {
            this.cleanup(now);
        }

        const existing = this.buckets.get(key);
        if (!existing || existing.resetAt <= now) {
            this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
            return {
                allowed: true,
                remaining: Math.max(0, this.maxRequests - 1),
                retryAfterSeconds: 0,
            };
        }

        if (existing.count >= this.maxRequests) {
            return {
                allowed: false,
                remaining: 0,
                retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
            };
        }

        existing.count += 1;
        return {
            allowed: true,
            remaining: Math.max(0, this.maxRequests - existing.count),
            retryAfterSeconds: 0,
        };
    }

    private cleanup(now: number): void {
        for (const [key, bucket] of this.buckets.entries()) {
            if (bucket.resetAt <= now) {
                this.buckets.delete(key);
            }
        }
        this.lastCleanup = now;
    }
}

export default RateLimiter;
