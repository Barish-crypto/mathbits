import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";

export type RepairStrategyId =
  | "regenerate_asset"
  | "fallback_asset"
  | "remix_audio"
  | "rerender"
  | "regenerate_subtitles"
  | "retry_provider";

export type RepairStatus = "pending" | "running" | "success" | "failed" | "skipped";

export const REPAIR_STRATEGIES: readonly RepairStrategyId[] = [
  "regenerate_asset",
  "fallback_asset",
  "remix_audio",
  "rerender",
  "regenerate_subtitles",
  "retry_provider",
] as const;

const DEFAULT_MAX_ATTEMPTS = 3;

export interface RepairStrategy {
  id: string;
  findingId: string;
  strategy: RepairStrategyId;
  status: RepairStatus;
  attempts: number;
  max_attempts: number;
  next_retry_at?: string;
  idempotency_key: string;
  result?: string;
  created_at?: string;
  updated_at?: string;
}

export interface RequestRepairOpts {
  /** Stable key; defaults to `${findingId}:${strategy}`. Same key returns the existing row. */
  idempotencyKey?: string;
  maxAttempts?: number;
  nextRetryAt?: string;
}

interface RepairAttemptRow {
  id: string;
  finding_id: string;
  strategy: string;
  status: string;
  attempts: number;
  max_attempts: number;
  next_retry_at: string | null;
  idempotency_key: string;
  result: string | null;
  created_at?: string;
  updated_at?: string;
}

function isRepairStrategyId(value: string): value is RepairStrategyId {
  return (REPAIR_STRATEGIES as readonly string[]).includes(value);
}

function isRepairStatus(value: string): value is RepairStatus {
  return (
    value === "pending" ||
    value === "running" ||
    value === "success" ||
    value === "failed" ||
    value === "skipped"
  );
}

function mapRow(row: RepairAttemptRow): RepairStrategy {
  if (!isRepairStrategyId(row.strategy)) {
    throw new Error(`Unknown repair strategy in DB: ${row.strategy}`);
  }
  if (!isRepairStatus(row.status)) {
    throw new Error(`Unknown repair status in DB: ${row.status}`);
  }
  return {
    id: row.id,
    findingId: row.finding_id,
    strategy: row.strategy,
    status: row.status,
    attempts: row.attempts ?? 0,
    max_attempts: row.max_attempts ?? DEFAULT_MAX_ATTEMPTS,
    next_retry_at: row.next_retry_at ?? undefined,
    idempotency_key: row.idempotency_key,
    result: row.result ?? undefined,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/**
 * Persists repair_attempts rows and status transitions only.
 * Does not execute heal actions — that belongs to SelfHealingEngine.
 */
export class RepairEngine {
  private db: DatabaseSync;

  constructor(dbPath?: string) {
    this.db = getDb(dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db");
  }

  async requestRepair(
    findingId: string,
    strategy: RepairStrategyId,
    opts: RequestRepairOpts = {}
  ): Promise<RepairStrategy> {
    if (!findingId?.trim()) {
      throw new Error("findingId is required");
    }
    if (!isRepairStrategyId(strategy)) {
      throw new Error(`Unsupported repair strategy: ${String(strategy)}`);
    }

    const finding = this.db
      .prepare("SELECT id FROM qa_findings WHERE id = ?")
      .get(findingId) as { id: string } | undefined;
    if (!finding) {
      throw new Error(`qa_finding not found: ${findingId}`);
    }

    const idempotencyKey = (opts.idempotencyKey?.trim() || `${findingId}:${strategy}`).slice(0, 256);
    const existing = this.findByIdempotencyKey(idempotencyKey);
    if (existing) {
      return existing;
    }

    const maxAttempts =
      typeof opts.maxAttempts === "number" && Number.isFinite(opts.maxAttempts) && opts.maxAttempts > 0
        ? Math.floor(opts.maxAttempts)
        : DEFAULT_MAX_ATTEMPTS;

    const id = randomUUID();
    try {
      this.db
        .prepare(
          `INSERT INTO repair_attempts
            (id, finding_id, strategy, status, attempts, max_attempts, next_retry_at, idempotency_key)
           VALUES (?, ?, ?, 'pending', 0, ?, ?, ?)`
        )
        .run(id, findingId, strategy, maxAttempts, opts.nextRetryAt ?? null, idempotencyKey);
    } catch (err) {
      // Concurrent insert with same idempotency_key — return the winner.
      const raced = this.findByIdempotencyKey(idempotencyKey);
      if (raced) return raced;
      throw err;
    }

    const created = await this.getRepair(id);
    if (!created) {
      throw new Error(`Failed to persist repair attempt: ${id}`);
    }
    return created;
  }

  async getRepair(id: string): Promise<RepairStrategy | null> {
    const row = this.db
      .prepare("SELECT * FROM repair_attempts WHERE id = ?")
      .get(id) as RepairAttemptRow | undefined;
    return row ? mapRow(row) : null;
  }

  /**
   * Transition pending/failed → running and increment attempts.
   * Refuses when attempts >= max_attempts (no fake heal execution).
   */
  async markRunning(id: string): Promise<RepairStrategy> {
    const current = await this.requireRepair(id);
    if (current.attempts >= current.max_attempts) {
      throw new Error(
        `Repair ${id} refused: attempts (${current.attempts}) >= max_attempts (${current.max_attempts})`
      );
    }
    this.db
      .prepare(
        `UPDATE repair_attempts
         SET status = 'running',
             attempts = attempts + 1,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(id);
    return this.requireRepair(id);
  }

  async markSuccess(id: string, result?: string): Promise<RepairStrategy> {
    return this.setStatus(id, "success", result);
  }

  async markFailed(
    id: string,
    result?: string,
    opts?: { nextRetryAt?: string }
  ): Promise<RepairStrategy> {
    this.db
      .prepare(
        `UPDATE repair_attempts
         SET status = 'failed',
             result = COALESCE(?, result),
             next_retry_at = COALESCE(?, next_retry_at),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(result ?? null, opts?.nextRetryAt ?? null, id);
    return this.requireRepair(id);
  }

  async markSkipped(id: string, result?: string): Promise<RepairStrategy> {
    return this.setStatus(id, "skipped", result);
  }

  async listPending(limit = 50): Promise<RepairStrategy[]> {
    const safeLimit =
      typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 500) : 50;
    const rows = this.db
      .prepare(
        `SELECT * FROM repair_attempts
         WHERE status = 'pending'
         ORDER BY created_at ASC
         LIMIT ?`
      )
      .all(safeLimit) as unknown as RepairAttemptRow[];
    return rows.map(mapRow);
  }

  private async setStatus(
    id: string,
    status: Extract<RepairStatus, "success" | "skipped">,
    result?: string
  ): Promise<RepairStrategy> {
    await this.requireRepair(id);
    this.db
      .prepare(
        `UPDATE repair_attempts
         SET status = ?,
             result = COALESCE(?, result),
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`
      )
      .run(status, result ?? null, id);
    return this.requireRepair(id);
  }

  private findByIdempotencyKey(key: string): RepairStrategy | null {
    const row = this.db
      .prepare("SELECT * FROM repair_attempts WHERE idempotency_key = ?")
      .get(key) as RepairAttemptRow | undefined;
    return row ? mapRow(row) : null;
  }

  private async requireRepair(id: string): Promise<RepairStrategy> {
    const row = await this.getRepair(id);
    if (!row) {
      throw new Error(`repair_attempt not found: ${id}`);
    }
    return row;
  }
}
