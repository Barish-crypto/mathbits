import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getDb, closeDb, getDbPoolSize } from "./index.js";
import { withTransaction } from "./transaction.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/m8_db_test.db");

describe("Database pool and transactions", () => {
  let previousDbPath: string | undefined;

  before(() => {
    previousDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = TEST_DB;
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("creates schema and reuses pooled connection", () => {
    const db1 = getDb(TEST_DB);
    const db2 = getDb(TEST_DB);
    assert.equal(db1, db2);
    assert.ok(getDbPoolSize() >= 1);
    const row = db1.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='video_jobs'").get() as
      | { name: string }
      | undefined;
    assert.equal(row?.name, "video_jobs");
  });

  it("commits withTransaction writes", () => {
    const db = getDb(TEST_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "m8-user",
      "m8@example.com",
      "M8"
    );
    withTransaction((tx) => {
      tx.prepare(
        "INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
      ).run("m8-job-1", "m8-user", "pool test", "created", "faceless", "en");
    });
    const job = db.prepare("SELECT topic FROM video_jobs WHERE id = ?").get("m8-job-1") as
      | { topic: string }
      | undefined;
    assert.equal(job?.topic, "pool test");
  });

  it("rolls back withTransaction on error", () => {
    const db = getDb(TEST_DB);
    assert.throws(() => {
      withTransaction((tx) => {
        tx.prepare(
          "INSERT INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
        ).run("m8-job-rollback", "m8-user", "should rollback", "created", "faceless", "en");
        throw new Error("force rollback");
      });
    }, /force rollback/);
    const job = db.prepare("SELECT id FROM video_jobs WHERE id = ?").get("m8-job-rollback");
    assert.equal(job, undefined);
  });

  it("closeDb removes connection from pool", () => {
    getDb(TEST_DB);
    const before = getDbPoolSize();
    closeDb(TEST_DB);
    assert.ok(getDbPoolSize() < before || getDbPoolSize() === 0);
  });
});
