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