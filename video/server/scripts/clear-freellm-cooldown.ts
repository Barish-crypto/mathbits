import { getDb } from "../src/db/index.js";

const db = getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
db.prepare(
  `UPDATE provider_quota SET cooldown_until = NULL, last_error = NULL WHERE provider_id = 'freellmapi'`
).run();
console.log("cleared freellmapi cooldowns");
