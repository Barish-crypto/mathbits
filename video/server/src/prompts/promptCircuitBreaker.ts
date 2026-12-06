/**
 * MCP circuit breaker — fail-closed to local/default when prompts.chat is unhealthy.
 * In-memory process state; $0; no secrets.
 */

export interface CircuitSnapshot {
  open: boolean;
  failures: number;
  openedAtMs?: number;
  lastError?: string;
}

const DEFAULT_THRESHOLD = 3;
const DEFAULT_COOLDOWN_MS = 60_000;

let failures = 0;
let openedAtMs = 0;
let lastError: string | undefined;

function threshold(): number {
  const n = Number(process.env.PROMPTS_MCP_BREAKER_THRESHOLD || DEFAULT_THRESHOLD);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_THRESHOLD;
}

function cooldownMs(): number {
  const n = Number(process.env.PROMPTS_MCP_BREAKER_COOLDOWN_MS || DEFAULT_COOLDOWN_MS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_COOLDOWN_MS;
}

export function isMcpCircuitOpen(nowMs = Date.now()): boolean {
  if (!openedAtMs) return false;
  if (nowMs - openedAtMs >= cooldownMs()) {
    // half-open: allow one probe by clearing open stamp (failures kept until success)
    openedAtMs = 0;
    return false;
  }
  return true;
}

export function recordMcpSuccess(): void {
  failures = 0;
  openedAtMs = 0;
  lastError = undefined;
}

export function recordMcpFailure(error: string, nowMs = Date.now()): CircuitSnapshot {
  failures += 1;
  lastError = String(error || "mcp_error").slice(0, 200);
  if (failures >= threshold()) {
    openedAtMs = nowMs;
  }
  return getMcpCircuitSnapshot(nowMs);
}

export function getMcpCircuitSnapshot(nowMs = Date.now()): CircuitSnapshot {
  return {
    open: isMcpCircuitOpen(nowMs),
    failures,
    openedAtMs: openedAtMs || undefined,
    lastError,
  };
}

/** Test helper — reset process-local breaker state. */
export function resetMcpCircuitBreakerForTests(): void {
  failures = 0;
  openedAtMs = 0;
  lastError = undefined;
}
