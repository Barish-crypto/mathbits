import { logger } from "../utils/logger.js";
import { nonNegativeIntOr, positiveIntOr } from "../utils/finiteNumber.js";

export type ProviderMode = "real" | "mock";

export class ProviderNotConfiguredError extends Error {
  readonly code = "PROVIDER_NOT_CONFIGURED";
  constructor(
    public readonly providerName: string,
    message?: string
  ) {
    super(
      message ||
        `${providerName} is not configured. Set real credentials or explicitly set mode=mock.`
    );
    this.name = "ProviderNotConfiguredError";
  }
}

export function isUsableSecret(value?: string | null): boolean {
  if (!value) return false;
  const v = value.trim();
  if (!v) return false;
  const lower = v.toLowerCase();
  if (lower.startsWith("your_")) return false;
  if (lower === "changeme" || lower.startsWith("change_this_")) return false;
  if (lower.endsWith("_here")) return false;
  if (/^https?:\/\/your[-_]/i.test(lower)) return false;
  if (lower === "placeholder" || lower.startsWith("placeholder_")) return false;
  return true;
}

/**
 * Resolve mock vs real.
 * Explicit `*_PROVIDER=mock` or `PROVIDER_MODE=mock` enables mock.
 * Otherwise defaults to real (must have credentials).
 */
export function resolveProviderMode(
  specificEnv?: string,
  fallbackEnv = "PROVIDER_MODE"
): ProviderMode {
  const specific = (specificEnv ? process.env[specificEnv] : undefined)?.trim().toLowerCase();
  if (specific === "mock") return "mock";
  if (specific === "real") return "real";
  const global = process.env[fallbackEnv]?.trim().toLowerCase();
  if (global === "mock") return "mock";
  if (global === "real") return "real";
  return "real";
}

export interface RetryOptions {
  retries?: number;
  timeoutMs?: number;
  baseDelayMs?: number;
  label?: string;
}

/** Sleep helper — NaN/≤0 → no-op (never setTimeout(NaN/Infinity)). */
export async function sleep(ms: number): Promise<void> {
  const budget = typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? Math.floor(ms) : 0;
  if (budget <= 0) return;
  await new Promise((resolve) => setTimeout(resolve, budget));
}

/** Detect HTTP 429 / quota / payment-wall style failures (do not retry; fall through). */
export function isRateLimitedError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /(?:\b429\b|\b402\b|rate.?limit|quota|daily.?limit|exhausted|too many requests|payment.?required)/i.test(
    msg
  );
}

/**
 * FreeLLM image generation — opt-in only.
 * Default off: directed free-produce already uses Pixabay/Pexels → Pollinations → SVG.
 * Set FREELLM_IMAGE=1|true|on to put freellmapi back in the image chain.
 */
export function freeLlmImageEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const v = String(env.FREELLM_IMAGE ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

/**
 * Soft daily cap for FreeLLM image (local tracker).
 * NovAI verified-free upstream is often ~10/day — default 10 so we prefer
 * Pollinations earlier. Override via FREELLM_IMAGE_DAILY_LIMIT.
 */
export function freeLlmImageDailyLimit(): number {
  return positiveIntOr(process.env.FREELLM_IMAGE_DAILY_LIMIT, 10);
}

/** Prefer Pollinations when FreeLLM image remaining ≤ this threshold. */
export function freeLlmImageNearRemaining(): number {
  // 0 is valid (always prefer Pollinations when remaining ≤ 0)
  return nonNegativeIntOr(process.env.FREELLM_IMAGE_NEAR_REMAINING, 5);
}

/** True when remaining quota is at/under the near-exhaustion threshold. */
export function isNearQuota(
  used: number,
  limitValue: number | null | undefined,
  nearRemaining = freeLlmImageNearRemaining()
): boolean {
  if (limitValue == null || !Number.isFinite(limitValue) || limitValue <= 0) return false;
  const usedSafe = typeof used === "number" && Number.isFinite(used) && used >= 0 ? used : 0;
  const nearSafe =
    typeof nearRemaining === "number" && Number.isFinite(nearRemaining) && nearRemaining >= 0
      ? nearRemaining
      : freeLlmImageNearRemaining();
  const remaining = Math.max(0, limitValue - usedSafe);
  return remaining <= nearSafe;
}

/** Cooldown after rate-limit: rest of local day (capped), else short default. */
export function cooldownMsForProviderError(error: unknown, defaultMs = 60_000): number {
  const fallback =
    typeof defaultMs === "number" && Number.isFinite(defaultMs) && defaultMs > 0
      ? Math.floor(defaultMs)
      : 60_000;
  if (!isRateLimitedError(error)) return fallback;
  const now = new Date();
  const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
  const untilMidnight = Math.max(endOfDay - now.getTime(), 60_000);
  // Cap at 12h so overnight batch can retry next morning without waiting a full day skew
  return Math.min(untilMidnight, 12 * 60 * 60 * 1000);
}

/** Redact secret-looking values for logs/status (never print full keys). */
export function redactSecrets<T extends Record<string, unknown>>(obj: T): T {
  const out: Record<string, unknown> = { ...obj };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v !== "string") continue;
    const key = k.toLowerCase();
    if (
      key.includes("key") ||
      key.includes("secret") ||
      key.includes("token") ||
      key.includes("password")
    ) {
      const s = v.trim();
      if (!s) {
        out[k] = "";
      } else if (s.length <= 8) {
        out[k] = "****";
      } else {
        out[k] = `${s.slice(0, 4)}…${s.slice(-4)} (len=${s.length})`;
      }
    }
  }
  return out as T;
}

/** Coerce retry/timeout opts; NaN env Number() must not disable abort or loop forever. */
export function resolveRetryOptions(options: RetryOptions = {}): Required<
  Pick<RetryOptions, "retries" | "timeoutMs" | "baseDelayMs">
> & { label: string } {
  const retriesRaw = options.retries ?? 2;
  const timeoutRaw = options.timeoutMs ?? 30_000;
  const delayRaw = options.baseDelayMs ?? 400;
  return {
    retries: Number.isFinite(retriesRaw) && retriesRaw >= 0 ? Math.floor(retriesRaw) : 2,
    timeoutMs: Number.isFinite(timeoutRaw) && timeoutRaw > 0 ? Math.floor(timeoutRaw) : 30_000,
    baseDelayMs: Number.isFinite(delayRaw) && delayRaw >= 0 ? Math.floor(delayRaw) : 400,
    label: options.label || "provider-call",
  };
}

export async function withRetryAndTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const { retries, timeoutMs, baseDelayMs, label } = resolveRetryOptions(options);

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      logger.debug(`${label} attempt ${attempt + 1}/${retries + 1}`, { timeoutMs });
      const result = await fn(controller.signal);
      clearTimeout(timer);
      return result;
    } catch (e) {
      clearTimeout(timer);
      lastError = e;
      const msg = e instanceof Error ? e.message : String(e);
      const aborted = e instanceof Error && e.name === "AbortError";
      logger.warn(`${label} failed`, { attempt: attempt + 1, aborted, error: msg });
      // Rate limits / payment walls will not recover on immediate retry — fall through to next provider.
      if (isRateLimitedError(e)) break;
      if (attempt < retries) {
        await sleep(baseDelayMs * Math.pow(2, attempt));
      }
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error(`${label} failed: ${String(lastError)}`);
}
