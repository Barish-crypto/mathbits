import type { DatabaseSync } from "node:sqlite";

export const TEACHER_MIGRATION_ID = "2026-12-08-ai-teacher-m304";

export function ensureTeacherSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    id TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  db.exec(`
    CREATE TABLE IF NOT EXISTS teacher_learners (
      learner_id TEXT PRIMARY KEY,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS teacher_sessions (
      session_id TEXT PRIMARY KEY,
      learner_id TEXT NOT NULL,
      phase TEXT NOT NULL,
      topic TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (learner_id) REFERENCES teacher_learners(learner_id)
    );
    CREATE INDEX IF NOT EXISTS idx_teacher_sessions_learner ON teacher_sessions(learner_id);
  `);
  try {
    db.prepare("INSERT OR IGNORE INTO schema_migrations (id) VALUES (?)").run(TEACHER_MIGRATION_ID);
  } catch {
    /* ignore */
  }
}
