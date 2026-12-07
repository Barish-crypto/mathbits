import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Connection pool: Map of dbPath -> DatabaseSync instance
const dbPool = new Map<string, DatabaseSync>();

export function getDb(dbPath: string = process.env.DATABASE_PATH || "./data/reel_factory.db"): DatabaseSync {
  // Normalize path for consistent caching
  const normalizedPath = path.resolve(dbPath);

  if (dbPool.has(normalizedPath)) {
    return dbPool.get(normalizedPath)!;
  }

  const dir = path.dirname(normalizedPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(normalizedPath);
  db.exec("PRAGMA foreign_keys = ON;");
  try {
    db.exec("PRAGMA busy_timeout = 8000;");
    db.exec("PRAGMA journal_mode = WAL;");
  } catch {
    // ignore pragma failures on exotic builds
  }

  // Run schema
  const schemaPath = path.resolve(__dirname, "schema.sql");
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, "utf-8");
    db.exec(schema);
  }

  // Lightweight migrations for existing SQLite files (IF NOT EXISTS cannot add columns)
  try {
    db.exec("ALTER TABLE render_jobs ADD COLUMN error TEXT");
  } catch {
    // column already exists
  }
  try {
    db.exec("ALTER TABLE render_jobs ADD COLUMN config_json TEXT");
  } catch {
    // column already exists
  }
  try {
    db.exec("ALTER TABLE video_jobs ADD COLUMN duration_target INTEGER");
  } catch {
    // column already exists
  }

  // schema_migrations ledger for future additive migrations
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  try {
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run("2026-12-06-render-config-json");
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run("2026-12-06-oauth-persist");
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run("2026-12-06-video-jobs-duration-target");
  } catch {
    // ignore
  }

  // 2026-12-06: multi-tenant AuthZ + orphan publishing_jobs cleanup (FK hygiene)
  try {
    const applied = db
      .prepare("SELECT 1 AS ok FROM schema_migrations WHERE id = ?")
      .get("2026-12-06-authz-fk-cleanup") as { ok: number } | undefined;
    if (!applied) {
      db.exec("PRAGMA foreign_keys = ON;");
      // Drop orphan publishing_jobs that reference missing video_jobs (pre-FK soft inserts)
      db.exec(`
        DELETE FROM publishing_jobs
        WHERE video_job_id IS NOT NULL
          AND video_job_id NOT IN (SELECT id FROM video_jobs)
      `);
      db.exec(`
        DELETE FROM render_jobs
        WHERE video_job_id IS NOT NULL
          AND video_job_id NOT IN (SELECT id FROM video_jobs)
      `);
      db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(
        "2026-12-06-authz-fk-cleanup"
      );
    }
  } catch {
    // Existing DBs without those tables yet — ignore
  }

  // Helpful index for tenant-scoped queries (IF NOT EXISTS)
  try {
    db.exec("CREATE INDEX IF NOT EXISTS idx_social_accounts_user ON social_accounts(user_id)");
    db.exec("CREATE INDEX IF NOT EXISTS idx_render_jobs_status ON render_jobs(status)");
    // M17: hot path for tenant job lists ordered by created_at
    db.exec(
      "CREATE INDEX IF NOT EXISTS idx_video_jobs_user_created ON video_jobs(user_id, created_at DESC)"
    );
  } catch {
    // ignore
  }

  // M30.3: kg_* tables are created lazily via knowledgeGraph/migrate.ensureKnowledgeGraphSchema

  dbPool.set(normalizedPath, db);
  return db;
}

export function closeDb(dbPath?: string): void {
  if (dbPath) {
    const normalizedPath = path.resolve(dbPath);
    const db = dbPool.get(normalizedPath);
    if (db) {
      db.close();
      dbPool.delete(normalizedPath);
    }
  } else {
    // Close all connections
    for (const [path, db] of dbPool) {
      db.close();
    }
    dbPool.clear();
  }
}

export function getDbPoolSize(): number {
  return dbPool.size;
}

export default { getDb, closeDb, getDbPoolSize };