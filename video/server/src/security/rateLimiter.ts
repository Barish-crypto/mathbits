// Simple in-memory rate limiter (no external dependency)
const rateLimitStore = new Map<string, { count: number; resetAt: number }>();

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  keyGenerator?: (req: any) => string;
}

/** Coerce limiter opts — NaN window/max would fail-open (never 429). */
export function resolveRateLimitConfig(config: RateLimitConfig): Required<
  Pick<RateLimitConfig, "windowMs" | "maxRequests">
> & Pick<RateLimitConfig, "keyGenerator"> {
  const windowMs =
    Number.isFinite(config.windowMs) && config.windowMs > 0 ? Math.floor(config.windowMs) : 60_000;
  const maxRequests =
    Number.isFinite(config.maxRequests) && config.maxRequests > 0
      ? Math.floor(config.maxRequests)
      : 60;
  return { windowMs, maxRequests, keyGenerator: config.keyGenerator };
}

export function rateLimit(config: RateLimitConfig) {
  const { windowMs, maxRequests, keyGenerator } = resolveRateLimitConfig(config);

  return (req: any, res: any, next: any) => {
    const key = keyGenerator ? keyGenerator(req) : (req.ip || "unknown");
    const now = Date.now();

    let entry = rateLimitStore.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      rateLimitStore.set(key, entry);
    }

    entry.count++;

    if (entry.count > maxRequests) {
      return res.status(429).json({
        error: "Too many requests",
        retryAfter: Math.ceil((entry.resetAt - now) / 1000),
      });
    }

    next();
  };
}

// Preset limiters
export const videoCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 10,
});

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 60,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 5,
});
