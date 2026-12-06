import { DatabaseSync } from "node:sqlite";
const db = new DatabaseSync("C:/Project/video/server/data/reel_factory.db");
const cols = db.prepare("PRAGMA table_info(daily_video_output)").all();
console.log("daily_video_output_cols", JSON.stringify(cols, null, 2));
console.log(
  "daily_video_output_rows",
  JSON.stringify(db.prepare("SELECT * FROM daily_video_output ORDER BY rowid DESC LIMIT 14").all(), null, 2)
);
console.log(
  "indexes",
  JSON.stringify(db.prepare("SELECT name, tbl_name FROM sqlite_master WHERE type='index' ORDER BY name").all(), null, 2)
);
try {
  console.log("provider_quota", JSON.stringify(db.prepare("SELECT * FROM provider_quota LIMIT 20").all(), null, 2));
} catch (e) {
  console.log("provider_quota_err", e.message);
}
