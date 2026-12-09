import { getDb } from "../db/index.js";
import type { DatabaseSync } from "node:sqlite";
import { positiveIntOr } from "../utils/finiteNumber.js";

export interface QuotaSnapshot {
  providerId: string;
  capability: string;
  windowDay: string; // YYYY-MM-DD local
  used: number;
  limitValue: number | null;
  cooldownUntil: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
}

/** DAILY_VIDEO_TARGET must be a positive int — NaN would fail-open the daily cap. */
export function resolveDailyVideoTarget(env: NodeJS.ProcessEnv = process.env): number {
  return positiveIntOr(env.DAILY_VIDEO_TARGET, 20);
}

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export class QuotaStore {
  private db: DatabaseSync;
  /** Process-local in-flight free-produce count — prevents overshooting daily target under concurrency. */
  private static inFlightProduces = 0;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.ensureSchema();
  }

  /** How many free-produce runs are currently holding a daily slot in this process. */
  static getInFlightProduces(): number {
    return QuotaStore.inFlightProduces;
  }

  /**
   * Reserve a daily production slot (produced + in-flight < target).
   * Call `endProduceAttempt()` in a finally block.
   */
  beginProduceAttempt(day = todayLocal()): void {
    this.ensureDailyRow(day);
    const daily = this.getDailyOutput(day);
    if (daily.produced + QuotaStore.inFlightProduces >= daily.target) {
      throw new Error(
        `Daily target reached (${daily.produced}/${daily.target}) — extend target or wait for next day`
      );
    }
    if (daily.paused) {
      throw new Error(
        "Daily production paused (quotas exhausted or manual pause) — POST /api/scheduler/daily/resume"
      );
    }
    QuotaStore.inFlightProduces += 1;
  }

  endProduceAttempt(): void {
    if (QuotaStore.inFlightProduces > 0) QuotaStore.inFlightProduces -= 1;
  }

  /** Test-only: clear process-local in-flight counter between cases. */
  static resetInFlightForTests(): void {
    QuotaStore.inFlightProduces = 0;
  }

  /** Effective remaining slots after subtracting in-flight reservations. */
  getEffectiveRemaining(day = todayLocal()): number {
    const daily = this.getDailyOutput(day);
    return Math.max(0, daily.target - daily.produced - QuotaStore.inFlightProduces);
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS provider_quota (
        provider_id TEXT NOT NULL,
        capability TEXT NOT NULL,
        window_day TEXT NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        limit_value INTEGER,
        cooldown_until TEXT,
        last_success_at TEXT,
        last_error TEXT,
        PRIMARY KEY (provider_id, capability, window_day)
      );
      CREATE TABLE IF NOT EXISTS daily_video_output (
        window_day TEXT PRIMARY KEY,
        produced INTEGER NOT NULL DEFAULT 0,
        target INTEGER NOT NULL DEFAULT 20,
        spent_cents INTEGER NOT NULL DEFAULT 0,
        paused INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP
      );
    `);
    try {
      this.db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(
        "2026-12-06-provider-quota"
      );
    } catch {
      // schema_migrations may not exist in tiny test DBs before getDb runs
    }
  }

  getProviderQuota(providerId: string, capability: string, day = todayLocal()): QuotaSnapshot {
    const row = this.db
      .prepare(
        `SELECT provider_id, capability, window_day, used, limit_value, cooldown_until, last_success_at, last_error
         FROM provider_quota WHERE provider_id = ? AND capability = ? AND window_day = ?`
      )
      .get(providerId, capability, day) as
      | {
          provider_id: string;
          capability: string;
          window_day: string;
          used: number;
          limit_value: number | null;
          cooldown_until: string | null;
          last_success_at: string | null;
          last_error: string | null;
        }
      | undefined;

    if (!row) {
      return {
        providerId,
        capability,
        windowDay: day,
        used: 0,
        limitValue: null,
        cooldownUntil: null,
        lastSuccessAt: null,
        lastError: null,
      };
    }
    const used =
      typeof row.used === "number" && Number.isFinite(row.used) && row.used >= 0
        ? Math.floor(row.used)
        : 0;
    const limitValue =
      typeof row.limit_value === "number" && Number.isFinite(row.limit_value) && row.limit_value > 0
        ? Math.floor(row.limit_value)
        : null;
    return {
      providerId: row.provider_id,
      capability: row.capability,
      windowDay: row.window_day,
      used,
      limitValue,
      cooldownUntil: row.cooldown_until,
      lastSuccessAt: row.last_success_at,
      lastError: row.last_error,
    };
  }

  recordSuccess(providerId: string, capability: string, limitValue?: number | null): void {
    const day = todayLocal();
    this.db
      .prepare(
        `INSERT INTO provider_quota (provider_id, capability, window_day, used, limit_value, last_success_at, last_error)
         VALUES (?, ?, ?, 1, ?, CURRENT_TIMESTAMP, NULL)
         ON CONFLICT(provider_id, capability, window_day) DO UPDATE SET
           used = used + 1,
           limit_value = COALESCE(excluded.limit_value, provider_quota.limit_value),
           last_success_at = CURRENT_TIMESTAMP,
           last_error = NULL`
      )
      .run(providerId, capability, day, limitValue ?? null);
  }

  recordFailure(providerId: string, capability: string, error: string, cooldownMs?: number): void {
    const day = todayLocal();
    const cooldownUntil =
      typeof cooldownMs === "number" && Number.isFinite(cooldownMs) && cooldownMs > 0
        ? new Date(Date.now() + cooldownMs).toISOString()
        : null;
    this.db
      .prepare(
        `INSERT INTO provider_quota (provider_id, capability, window_day, used, last_error, cooldown_until)
         VALUES (?, ?, ?, 0, ?, ?)
         ON CONFLICT(provider_id, capability, window_day) DO UPDATE SET
           last_error = excluded.last_error,
           cooldown_until = COALESCE(excluded.cooldown_until, provider_quota.cooldown_until)`
      )
      .run(providerId, capability, day, error.slice(0, 500), cooldownUntil);
  }

  isInCooldown(providerId: string, capability: string): boolean {
    const q = this.getProviderQuota(providerId, capability);
    if (!q.cooldownUntil) return false;
    const until = Date.parse(q.cooldownUntil);
    return Number.isFinite(until) && until > Date.now();
  }

  isExhausted(providerId: string, capability: string): boolean {
    const q = this.getProviderQuota(providerId, capability);
    if (q.limitValue == null) return false;
    return q.used >= q.limitValue;
  }

  /**
   * Persist / sync a soft daily limit so the board shows remaining.
   * Always aligns `limit_value` to the configured soft cap (allows lowering
   * when env default is safer than a prior inflated value, e.g. FreeLLM 10).
   */
  ensureLimit(providerId: string, capability: string, limitValue: number): void {
    if (!Number.isFinite(limitValue) || limitValue <= 0) return;
    const day = todayLocal();
    const capped = Math.floor(limitValue);
    this.db
      .prepare(
        `INSERT INTO provider_quota (provider_id, capability, window_day, used, limit_value)
         VALUES (?, ?, ?, 0, ?)
         ON CONFLICT(provider_id, capability, window_day) DO UPDATE SET
           limit_value = excluded.limit_value`
      )
      .run(providerId, capability, day, capped);
  }

  /** Clear cooldown (+ optional last_error) for a provider capability. */
  clearCooldown(providerId: string, capability?: string): number {
    if (capability) {
      const r = this.db
        .prepare(
          `UPDATE provider_quota SET cooldown_until = NULL, last_error = NULL
           WHERE provider_id = ? AND capability = ?`
        )
        .run(providerId, capability);
      return Number(r.changes || 0);
    }
    const r = this.db
      .prepare(
        `UPDATE provider_quota SET cooldown_until = NULL, last_error = NULL WHERE provider_id = ?`
      )
      .run(providerId);
    return Number(r.changes || 0);
  }

  /** Drop expired cooldown timestamps so the board stays clean. */
  clearExpiredCooldowns(day = todayLocal()): number {
    const nowIso = new Date().toISOString();
    const r = this.db
      .prepare(
        `UPDATE provider_quota SET cooldown_until = NULL
         WHERE window_day = ? AND cooldown_until IS NOT NULL AND cooldown_until <= ?`
      )
      .run(day, nowIso);
    return Number(r.changes || 0);
  }

  /**
   * Raise today's daily video target and clear pause (safe local continue).
   * `delta` defaults to +5; never lowers target below produced+1.
   */
  extendDailyTarget(delta = 5, day = todayLocal()): {
    windowDay: string;
    produced: number;
    target: number;
    spentCents: number;
    paused: boolean;
  } {
    this.ensureDailyRow(day);
    const daily = this.getDailyOutput(day);
    const bump = Number.isFinite(delta) && delta > 0 ? Math.floor(delta) : 5;
    const next = Math.max(daily.target + bump, daily.produced + 1);
    this.db
      .prepare(
        `UPDATE daily_video_output
         SET target = ?, paused = 0, updated_at = CURRENT_TIMESTAMP
         WHERE window_day = ?`
      )
      .run(next, day);
    return this.getDailyOutput(day);
  }

  remaining(providerId: string, capability: string): number | null {
    const q = this.getProviderQuota(providerId, capability);
    if (q.limitValue == null) return null;
    return Math.max(0, q.limitValue - q.used);
  }

  getDailyOutput(day = todayLocal()): {
    windowDay: string;
    produced: number;
    target: number;
    spentCents: number;
    paused: boolean;
  } {
    const row = this.db
      .prepare(
        `SELECT window_day, produced, target, spent_cents, paused FROM daily_video_output WHERE window_day = ?`
      )
      .get(day) as
      | { window_day: string; produced: number; target: number; spent_cents: number; paused: number }
      | undefined;
    if (!row) {
      const target = resolveDailyVideoTarget();
      return { windowDay: day, produced: 0, target, spentCents: 0, paused: false };
    }
    const target =
      typeof row.target === "number" && Number.isFinite(row.target) && row.target > 0
        ? Math.floor(row.target)
        : resolveDailyVideoTarget();
    const produced =
      typeof row.produced === "number" && Number.isFinite(row.produced) && row.produced >= 0
        ? Math.floor(row.produced)
        : 0;
    const spentCents =
      typeof row.spent_cents === "number" && Number.isFinite(row.spent_cents) && row.spent_cents >= 0
        ? Math.floor(row.spent_cents)
        : 0;
    return {
      windowDay: row.window_day,
      produced,
      target,
      spentCents,
      paused: !!row.paused,
    };
  }

  ensureDailyRow(day = todayLocal()): void {
    const target = resolveDailyVideoTarget();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO daily_video_output (window_day, produced, target, spent_cents, paused)
         VALUES (?, 0, ?, 0, 0)`
      )
      .run(day, target);
  }

  incrementDailyProduced(day = todayLocal()): number {
    this.ensureDailyRow(day);
    this.db
      .prepare(
        `UPDATE daily_video_output SET produced = produced + 1, updated_at = CURRENT_TIMESTAMP WHERE window_day = ?`
      )
      .run(day);
    return this.getDailyOutput(day).produced;
  }

  setDailyPaused(paused: boolean, day = todayLocal()): void {
    this.ensureDailyRow(day);
    this.db
      .prepare(
        `UPDATE daily_video_output SET paused = ?, updated_at = CURRENT_TIMESTAMP WHERE window_day = ?`
      )
      .run(paused ? 1 : 0, day);
  }

  /**
   * Reset today's daily production counter to 0, restore default target, unpause,
   * and clear temporary provider cooldowns so new videos can be produced immediately.
   * Never alters spent_cents accounting.
   */
  resetDailyWindow(day = todayLocal()): {
    windowDay: string;
    produced: number;
    target: number;
    spentCents: number;
    paused: boolean;
  } {
    this.ensureDailyRow(day);
    const target = resolveDailyVideoTarget();
    this.db
      .prepare(
        `UPDATE daily_video_output
         SET produced = 0, target = ?, paused = 0, updated_at = CURRENT_TIMESTAMP
         WHERE window_day = ?`
      )
      .run(target, day);
    this.db
      .prepare(
        `UPDATE provider_quota
         SET cooldown_until = NULL, last_error = NULL
         WHERE window_day = ?`
      )
      .run(day);
    return this.getDailyOutput(day);
  }

  /** Spending must remain $0 in free_only — this only records explicit cents (always 0 for free). */
  assertZeroSpend(day = todayLocal()): void {
    this.ensureDailyRow(day);
    const out = this.getDailyOutput(day);
    if (out.spentCents !== 0) {
      throw new Error(`Budget violation: spent_cents=${out.spentCents} on ${day}`);
    }
  }

  listAllQuotas(day = todayLocal()): QuotaSnapshot[] {
    const rows = this.db
      .prepare(
        `SELECT provider_id, capability, window_day, used, limit_value, cooldown_until, last_success_at, last_error
         FROM provider_quota WHERE window_day = ?`
      )
      .all(day) as Array<{
      provider_id: string;
      capability: string;
      window_day: string;
      used: number;
      limit_value: number | null;
      cooldown_until: string | null;
      last_success_at: string | null;
      last_error: string | null;
    }>;
    // Same finite coerce as getProviderQuota — never leak NaN/Infinity used/limit to board.
    return rows.map((row) => {
      const used =
        typeof row.used === "number" && Number.isFinite(row.used) && row.used >= 0
          ? Math.floor(row.used)
          : 0;
      const limitValue =
        typeof row.limit_value === "number" &&
        Number.isFinite(row.limit_value) &&
        row.limit_value > 0
          ? Math.floor(row.limit_value)
          : null;
      return {
        providerId: row.provider_id,
        capability: row.capability,
        windowDay: row.window_day,
        used,
        limitValue,
        cooldownUntil: row.cooldown_until,
        lastSuccessAt: row.last_success_at,
        lastError: row.last_error,
      };
    });
  }
}

let _quotaStore: QuotaStore | undefined;
export function getQuotaStore(dbPath?: string): QuotaStore {
  if (dbPath) return new QuotaStore(dbPath);
  if (!_quotaStore) _quotaStore = new QuotaStore();
  return _quotaStore;
}
export const quotaStore = new Proxy({} as QuotaStore, {
  get(_t, prop, receiver) {
    const inst = getQuotaStore();
    const value = Reflect.get(inst, prop, receiver);
    return typeof value === "function" ? value.bind(inst) : value;
  },
});
