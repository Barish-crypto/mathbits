# M6.10 — Database & Storage Reliability Report (Phase I)

**Database Engine:** Node.js native `node:sqlite` (`DatabaseSync`) — `C:/Project/video/server/data/reel_factory.db`.

## 1. Audited Reliability Properties
- **Schema & Indexes**: Idempotent `CREATE TABLE IF NOT EXISTS` + `ensureM69SqliteIndexes(db)` covering `m671_create_jobs`, `m64_artifacts`, `m65_*`, `m66_*`, `m68_*`.
- **Transactions**: M6.4 (`runInTransaction`), M6.5, and M6.6 wrap multi-table mutations in atomic SQLite transactions with rollback on error.
- **Idempotency & Concurrent Submissions**: Tested concurrent `Promise.all` submissions with identical `request_id` (`m610-idemp-key-1`) in `m610.test.ts` → produced exactly ONE job ID (zero duplicates).
- **Measured Live Query Latency (Phase O)**: 10 read-only `SELECT` samples against `reel_factory.db` → **p50 = 0.06 ms**, **p95 = 3.11 ms**.
- **Storage Atomicity**: M6.4 CAS writes to temporary files before atomic rename; SHA256 tampering is immediately detected as `MISMATCH`.

## 2. Backup & Restart Recovery Verification
- **Online Backup Copy Verification (`m610.test.ts`)**: Executed SQLite `VACUUM INTO '<isolated_backup_copy.db>'`, opened the copy independently, verified `PRAGMA integrity_check` = **`"ok"`**, and confirmed persisted `m671_create_jobs` rows match.
- **Restart Recovery Verification (Phase N Exp #8)**: Persisted job `create-1796854227301-edf7a3`, closed SQLite handle, instantiated fresh `M671UnifiedCreateService` against reopened DB → restored job intact in **914 ms**.

## 3. Honest Gap Disclosure
- There is **no automated off-host / cloud backup replication or point-in-time WAL archiving** (local-first architecture). Data-loss recovery beyond local disk requires external host-level backup scheduling.
