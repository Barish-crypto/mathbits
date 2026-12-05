import { DatabaseSync } from "node:sqlite";
import { getDb } from "./index.js";

export function withTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  try {
    db.exec("BEGIN TRANSACTION");
    const result = fn(db);
    db.exec("COMMIT");
    return result;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
