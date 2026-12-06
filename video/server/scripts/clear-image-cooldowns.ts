import { getDb } from "../src/db/index.js";

const dbPath = process.env.DATABASE_PATH || "./data/reel_factory.db";
const db = getDb(dbPath);
const r = db
  .prepare(
    `UPDATE provider_quota SET cooldown_until = NULL, last_error = NULL
     WHERE provider_id IN ('freellmapi', 'pollinations')`
  )
  .run();
const rows = db
  .prepare(
    `SELECT provider_id, capability, used, cooldown_until, substr(last_error,1,80) AS err
     FROM provider_quota WHERE provider_id IN ('freellmapi','pollinations')`
  )
  .all();
console.log(JSON.stringify({ cleared: r.changes, rows }, null, 2));
