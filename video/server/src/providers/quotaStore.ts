import { getDb } from "../db/index.js";
import type { DatabaseSync } from "node:sqlite";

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

function todayLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export class QuotaStore {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.ensureSchema();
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
    return {
      providerId: row.provider_id,
      capability: row.capability,
      windowDay: row.window_day,
      used: row.used,
      limitValue: row.limit_value,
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
      cooldownMs && cooldownMs > 0 ? new Date(Date.now() + cooldownMs).toISOString() : null;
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
    return Date.parse(q.cooldownUntil) > Date.now();
  }

  isExhausted(providerId: string, capability: string): boolean {
    const q = this.getProviderQuota(providerId, capability);
    if (q.limitValue == null) return false;
    return q.used >= q.limitValue;
  }

  /** Ensure a soft daily limit is persisted so the board can show remaining. */
  ensureLimit(providerId: string, capability: string, limitValue: number): void {
    if (!Number.isFinite(limitValue) || limitValue <= 0) return;
    const day = todayLocal();
    this.db
      .prepare(
        `INSERT INTO provider_quota (provider_id, capability, window_day, used, limit_value)
         VALUES (?, ?, ?, 0, ?)
         ON CONFLICT(provider_id, capability, window_day) DO UPDATE SET
           limit_value = COALESCE(provider_quota.limit_value, excluded.limit_value)`
      )
      .run(providerId, capability, day, Math.floor(limitValue));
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
      const target = Number(process.env.DAILY_VIDEO_TARGET || 20);
      return { windowDay: day, produced: 0, target, spentCents: 0, paused: false };
    }
    return {
      windowDay: row.window_day,
      produced: row.produced,
      target: row.target,
      spentCents: row.spent_cents,
      paused: !!row.paused,
    };
  }

  ensureDailyRow(day = todayLocal()): void {
    const target = Number(process.env.DAILY_VIDEO_TARGET || 20);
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
    return rows.map((row) => ({
      providerId: row.provider_id,
      capability: row.capability,
      windowDay: row.window_day,
      used: row.used,
      limitValue: row.limit_value,
      cooldownUntil: row.cooldown_until,
      lastSuccessAt: row.last_success_at,
      lastError: row.last_error,
    }));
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
