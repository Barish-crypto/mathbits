import { DatabaseSync } from "node:sqlite";

const dbPath = process.argv[2] || "C:/Project/video/server/data/reel_factory.db";
const db = new DatabaseSync(dbPath);

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log(JSON.stringify({ dbPath, tableCount: tables.length, tables: tables.map((t) => t.name) }, null, 2));

function safeAll(sql) {
  try {
    return db.prepare(sql).all();
  } catch (e) {
    return { error: e.message };
  }
}
function safeGet(sql) {
  try {
    return db.prepare(sql).get();
  } catch (e) {
    return { error: e.message };
  }
}

for (const t of ["video_jobs", "render_jobs", "workflows", "agent_runs", "qa_reports", "daily_production"]) {
  const row = safeGet(`SELECT COUNT(*) AS c FROM ${t}`);
  console.log(`${t}_count`, row);
}

console.log("video_jobs_by_status", safeAll("SELECT status, COUNT(*) AS c FROM video_jobs GROUP BY status ORDER BY c DESC"));
console.log("render_jobs_by_status", safeAll("SELECT status, COUNT(*) AS c FROM render_jobs GROUP BY status ORDER BY c DESC"));
console.log(
  "completed_video_job_dur_sec",
  safeGet(`SELECT
    COUNT(*) AS n,
    AVG((julianday(updated_at)-julianday(created_at))*86400) AS avg_sec,
    MIN((julianday(updated_at)-julianday(created_at))*86400) AS min_sec,
    MAX((julianday(updated_at)-julianday(created_at))*86400) AS max_sec
  FROM video_jobs
  WHERE status='completed' AND created_at IS NOT NULL AND updated_at IS NOT NULL`)
);
console.log(
  "completed_render_job_dur_sec",
  safeGet(`SELECT
    COUNT(*) AS n,
    AVG((julianday(updated_at)-julianday(created_at))*86400) AS avg_sec,
    MIN((julianday(updated_at)-julianday(created_at))*86400) AS min_sec,
    MAX((julianday(updated_at)-julianday(created_at))*86400) AS max_sec
  FROM render_jobs
  WHERE status='completed' AND created_at IS NOT NULL AND updated_at IS NOT NULL`)
);
console.log(
  "agent_run_dur_sec_by_agent",
  safeAll(`SELECT agent_name,
    COUNT(*) AS n,
    AVG((julianday(completed_at)-julianday(started_at))*86400) AS avg_sec
  FROM agent_runs
  WHERE status='completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL
  GROUP BY agent_name
  ORDER BY avg_sec DESC`)
);
