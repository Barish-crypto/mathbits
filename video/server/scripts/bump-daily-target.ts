import { getDb } from "../src/db/index.js";

const dbPath = process.env.DATABASE_PATH || "./data/reel_factory.db";
const target = Number(process.env.DAILY_VIDEO_TARGET || 30);
const db = getDb(dbPath);
const r = db
  .prepare(
    `UPDATE daily_video_output SET target = ?, paused = 0, updated_at = CURRENT_TIMESTAMP
     WHERE window_day = (SELECT window_day FROM daily_video_output ORDER BY window_day DESC LIMIT 1)`
  )
  .run(target);
const rows = db
  .prepare(`SELECT window_day, produced, target, spent_cents, paused FROM daily_video_output ORDER BY window_day DESC LIMIT 3`)
  .all();
console.log(JSON.stringify({ updated: r.changes, target, rows }, null, 2));
