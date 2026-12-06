import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { describe, after } from "node:test";
import { getDb } from "../db/index.js";
import { SelfHealingEngine } from "./selfHealingEngine.js";
import { ensureTables as ensureCheckpoints, markStageCompleted } from "./jobCheckpoints.js";

function tempDb(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m18-heal-"));
  return path.join(dir, "test.db");
}

describe("SelfHealingEngine", () => {
  const paths: string[] = [];
  after(() => {
    for (const p of paths) {
      try {
        fs.rmSync(path.dirname(p), { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  });

  test("mocked heal is record_only and labeled mocked", async () => {
    const dbPath = tempDb();
    paths.push(dbPath);
    const engine = new SelfHealingEngine(dbPath);
    const r = await engine.heal({
      trigger: "ffmpeg",
      renderJobId: "rj-missing",
      mocked: true,
      idempotencyKey: `mock-${Date.now()}`,
      db: getDb(dbPath),
    });
    assert.equal(r.mocked, true);
    assert.equal(r.action, "record_only");
    assert.match(String(r.detail.note || ""), /MOCKED/i);
  });

  test("duplicate idempotency key suppresses second heal", async () => {
    const dbPath = tempDb();
    paths.push(dbPath);
    const engine = new SelfHealingEngine(dbPath);
    const db = getDb(dbPath);
    const key = `dedupe-${Date.now()}`;
    const a = await engine.heal({ trigger: "stall", idempotencyKey: key, db });
    const b = await engine.heal({ trigger: "stall", idempotencyKey: key, db });
    assert.equal(a.action === "reconcile_stale" || a.action === "abandon_stale", true);
    assert.equal(b.action, "skip_duplicate");
  });

  test("resumeHint reads checkpoints", () => {
    const dbPath = tempDb();
    paths.push(dbPath);
    const db = getDb(dbPath);
    ensureCheckpoints(db);
    markStageCompleted("job-free-test", "wf-1", "script", { ok: true }, db);
    markStageCompleted("job-free-test", "wf-1", "storyboard", { ok: true }, db);
    const engine = new SelfHealingEngine(dbPath);
    const hint = engine.resumeHint("job-free-test", db);
    assert.equal(hint.lastCompletedStage, "storyboard");
    assert.ok(hint.checkpoints.length >= 2);
  });

  test("stall heal runs real reconcile path (no throw)", async () => {
    const dbPath = tempDb();
    paths.push(dbPath);
    const engine = new SelfHealingEngine(dbPath);
    const r = await engine.heal({
      trigger: "stall",
      idempotencyKey: `stall-${Date.now()}`,
      db: getDb(dbPath),
    });
    assert.equal(r.mocked, false);
    assert.ok(r.detail.reconciled);
    assert.ok(r.detail.abandoned);
  });
});
