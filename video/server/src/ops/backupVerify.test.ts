/**
 * M18 backupVerify — uses ephemeral sqlite files only; never touches reel_factory.db.
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import {
  recommendRestore,
  verifyBackupCopy,
  verifySqliteFile,
  walCheckpoint,
} from "./backupVerify.js";

const TMP_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), "m18-backup-verify-test-"));

function cleanupTree(dir: string): void {
  if (!fs.existsSync(dir)) return;
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    try {
      const st = fs.statSync(p);
      if (st.isDirectory()) cleanupTree(p);
      else fs.unlinkSync(p);
    } catch {
      // best-effort
    }
  }
  try {
    fs.rmdirSync(dir);
  } catch {
    // ignore
  }
}

describe("M18 backupVerify", () => {
  before(() => {
    fs.mkdirSync(TMP_ROOT, { recursive: true });
  });

  after(() => {
    cleanupTree(TMP_ROOT);
  });

  it("verifySqliteFile ok on small inserted db", () => {
    const dbPath = path.join(TMP_ROOT, "good.db");
    const db = new DatabaseSync(dbPath);
    db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES ('hello');");
    db.close();

    const result = verifySqliteFile(dbPath);
    assert.equal(result.ok, true);
    assert.equal(result.result.toLowerCase(), "ok");
    assert.equal(result.path, path.resolve(dbPath));
  });

  it("verifySqliteFile ok false for empty file", () => {
    const emptyPath = path.join(TMP_ROOT, "empty.db");
    fs.writeFileSync(emptyPath, "");
    const result = verifySqliteFile(emptyPath);
    assert.equal(result.ok, false);
    assert.match(result.result, /empty/i);
  });

  it("verifySqliteFile ok false for corrupt file", () => {
    const badPath = path.join(TMP_ROOT, "corrupt.db");
    fs.writeFileSync(badPath, Buffer.from("not a sqlite database\x00\x01\x02garbage"));
    const result = verifySqliteFile(badPath);
    assert.equal(result.ok, false);
  });

  it("verifyBackupCopy copies without deleting live and verifies integrity", () => {
    const livePath = path.join(TMP_ROOT, "live.db");
    const db = new DatabaseSync(livePath);
    db.exec("CREATE TABLE items (id INTEGER PRIMARY KEY); INSERT INTO items DEFAULT VALUES;");
    db.close();
    const liveBefore = fs.readFileSync(livePath);

    const destDir = path.join(TMP_ROOT, "backups");
    const copy = verifyBackupCopy(livePath, destDir);
    assert.equal(copy.ok, true);
    assert.equal(copy.integrity.toLowerCase(), "ok");
    assert.ok(fs.existsSync(copy.backupPath));
    assert.ok(copy.backupPath.startsWith(path.resolve(destDir)));

    // Live DB never deleted / truncated.
    assert.ok(fs.existsSync(livePath));
    assert.deepEqual(fs.readFileSync(livePath), liveBefore);
  });

  it("verifyBackupCopy reports failure for corrupt source copy target", () => {
    const badSrc = path.join(TMP_ROOT, "bad-src.db");
    fs.writeFileSync(badSrc, "xxxxx");
    const destDir = path.join(TMP_ROOT, "bad-backups");
    const copy = verifyBackupCopy(badSrc, destDir);
    assert.equal(copy.ok, false);
    assert.ok(copy.backupPath.length > 0 || copy.integrity.includes("not found") || copy.integrity.length > 0);
  });

  it("recommendRestore refuses when integrity fails", () => {
    const refused = recommendRestore({ ok: false, result: "database disk image is malformed" });
    assert.equal(refused.recommend, false);
    assert.match(refused.reason, /refused/i);

    const allowed = recommendRestore({ ok: true, result: "ok" });
    assert.equal(allowed.recommend, true);
  });

  it("walCheckpoint fails closed without M18_ALLOW_WAL_CHECKPOINT=1", () => {
    const dbPath = path.join(TMP_ROOT, "wal.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode=WAL; CREATE TABLE w(x); INSERT INTO w VALUES (1);");
    db.close();

    const prev = process.env.M18_ALLOW_WAL_CHECKPOINT;
    delete process.env.M18_ALLOW_WAL_CHECKPOINT;
    try {
      const denied = walCheckpoint(dbPath);
      assert.equal(denied.ok, false);
      assert.match(String(denied.reason), /M18_ALLOW_WAL_CHECKPOINT/);
    } finally {
      if (prev === undefined) delete process.env.M18_ALLOW_WAL_CHECKPOINT;
      else process.env.M18_ALLOW_WAL_CHECKPOINT = prev;
    }

    process.env.M18_ALLOW_WAL_CHECKPOINT = "1";
    try {
      const allowed = walCheckpoint(dbPath);
      assert.equal(allowed.ok, true);
      assert.equal(typeof allowed.busy, "number");
    } finally {
      if (prev === undefined) delete process.env.M18_ALLOW_WAL_CHECKPOINT;
      else process.env.M18_ALLOW_WAL_CHECKPOINT = prev;
    }
  });
});
