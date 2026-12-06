/**
 * M18 backup verification helpers — PRAGMA integrity_check gates for SQLite
 * backup / restore drills. Never deletes the live DB. No competing scheduler.
 *
 * Safe maintenance:
 * - walCheckpoint() runs PRAGMA wal_checkpoint(TRUNCATE) only when
 *   M18_ALLOW_WAL_CHECKPOINT=1 (fail closed otherwise). Operators must opt in;
 *   checkpointing can block writers and is intentionally not scheduled here.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export type SqliteIntegrityResult = {
  ok: boolean;
  result: string;
  path: string;
};

export type BackupCopyVerifyResult = {
  ok: boolean;
  backupPath: string;
  integrity: string;
};

export type WalCheckpointResult = {
  ok: boolean;
  path: string;
  busy?: number;
  log?: number;
  checkpointed?: number;
  reason?: string;
};

export type RestoreRecommendation = {
  /** False when integrity failed — restore must not be recommended. */
  recommend: boolean;
  reason: string;
};

const SQLITE_SIDECARS = ["-wal", "-shm", "-journal"] as const;

function openReadonlyPreferred(dbPath: string): DatabaseSync {
  try {
    return new DatabaseSync(dbPath, { readOnly: true });
  } catch {
    // Some builds / locked states reject readOnly; fall back to a normal open
    // for integrity_check only (caller must not write through this path).
    return new DatabaseSync(dbPath);
  }
}

/** SQLite database header is 100 bytes; empty / truncated files are not restorable. */
const SQLITE_HEADER_MIN_BYTES = 100;
const SQLITE_MAGIC = Buffer.from("SQLite format 3\0", "utf8");

function preflightSqliteFile(resolved: string): string | null {
  let st: fs.Stats;
  try {
    st = fs.statSync(resolved);
  } catch {
    return `file not found: ${resolved}`;
  }
  if (!st.isFile()) {
    return `not a file: ${resolved}`;
  }
  if (st.size === 0) {
    return "empty file";
  }
  if (st.size < SQLITE_HEADER_MIN_BYTES) {
    return `file too small for sqlite header (${st.size} bytes)`;
  }
  const fd = fs.openSync(resolved, "r");
  try {
    const buf = Buffer.alloc(SQLITE_MAGIC.length);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    if (n < SQLITE_MAGIC.length || !buf.equals(SQLITE_MAGIC)) {
      return "missing sqlite header magic";
    }
  } finally {
    fs.closeSync(fd);
  }
  return null;
}

function runIntegrityCheck(dbPath: string): SqliteIntegrityResult {
  const resolved = path.resolve(dbPath);
  if (!fs.existsSync(resolved)) {
    return { ok: false, result: `file not found: ${resolved}`, path: resolved };
  }

  const preflight = preflightSqliteFile(resolved);
  if (preflight) {
    return { ok: false, result: preflight, path: resolved };
  }

  let db: DatabaseSync | undefined;
  try {
    db = openReadonlyPreferred(resolved);
    const row = db.prepare("PRAGMA integrity_check").get() as
      | { integrity_check?: string }
      | undefined;
    const result = String(row?.integrity_check ?? "unknown").trim() || "unknown";
    const ok = result.toLowerCase() === "ok";
    return { ok, result, path: resolved };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, result: message, path: resolved };
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
  }
}

/** Open read-only when possible and run PRAGMA integrity_check. */
export function verifySqliteFile(dbPath: string): SqliteIntegrityResult {
  return runIntegrityCheck(dbPath);
}

function copySqliteWithSidecars(srcPath: string, destPath: string): void {
  fs.copyFileSync(srcPath, destPath);
  for (const side of SQLITE_SIDECARS) {
    const sideSrc = `${srcPath}${side}`;
    if (fs.existsSync(sideSrc)) {
      fs.copyFileSync(sideSrc, `${destPath}${side}`);
    }
  }
}

/**
 * Copy src DB (never mutate/delete live) into destDir or a temp dir, then
 * integrity_check the copy. Live DB is left untouched.
 */
export function verifyBackupCopy(srcPath: string, destDir?: string): BackupCopyVerifyResult {
  const src = path.resolve(srcPath);
  if (!fs.existsSync(src)) {
    return {
      ok: false,
      backupPath: "",
      integrity: `source not found: ${src}`,
    };
  }

  const outDir = destDir
    ? path.resolve(destDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), "m18-backup-verify-"));
  fs.mkdirSync(outDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const base = path.basename(src, path.extname(src)) || "backup";
  const backupPath = path.join(outDir, `${base}-verify-${stamp}.db`);

  try {
    copySqliteWithSidecars(src, backupPath);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, backupPath, integrity: `copy failed: ${message}` };
  }

  const verified = runIntegrityCheck(backupPath);
  return {
    ok: verified.ok,
    backupPath: verified.path,
    integrity: verified.result,
  };
}

/**
 * PRAGMA wal_checkpoint(TRUNCATE) — fail closed unless M18_ALLOW_WAL_CHECKPOINT=1.
 * Does not schedule itself; call only from explicit operator/maintenance paths.
 */
export function walCheckpoint(dbPath: string): WalCheckpointResult {
  const resolved = path.resolve(dbPath);
  if (process.env.M18_ALLOW_WAL_CHECKPOINT !== "1") {
    return {
      ok: false,
      path: resolved,
      reason: "refused: set M18_ALLOW_WAL_CHECKPOINT=1 to allow wal_checkpoint(TRUNCATE)",
    };
  }
  if (!fs.existsSync(resolved)) {
    return { ok: false, path: resolved, reason: `file not found: ${resolved}` };
  }

  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync(resolved);
    const row = db.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get() as
      | { busy?: number; log?: number; checkpointed?: number }
      | undefined;
    return {
      ok: true,
      path: resolved,
      busy: Number(row?.busy ?? 0),
      log: Number(row?.log ?? 0),
      checkpointed: Number(row?.checkpointed ?? 0),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, path: resolved, reason: message };
  } finally {
    try {
      db?.close();
    } catch {
      // ignore
    }
  }
}

/** Refuse restore recommendation when integrity_check did not return ok. */
export function recommendRestore(integrity: {
  ok: boolean;
  result?: string;
  integrity?: string;
}): RestoreRecommendation {
  if (!integrity.ok) {
    const detail = integrity.result ?? integrity.integrity ?? "integrity_check failed";
    return {
      recommend: false,
      reason: `restore refused: backup failed integrity_check (${detail})`,
    };
  }
  return {
    recommend: true,
    reason: "integrity_check ok — restore may proceed with existing .bak safety",
  };
}
