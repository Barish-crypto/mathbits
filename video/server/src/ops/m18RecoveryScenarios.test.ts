/**
 * M18 recovery scenario tests — distinguish mocked vs real.
 * These are unit/integration against temp SQLite + in-process helpers (not live 20/day).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { describe, after } from "node:test";
import { getDb } from "../db/index.js";
import { AutonomousOperationsCore } from "./autonomousOperationsCore.js";
import { SelfHealingEngine } from "./selfHealingEngine.js";
import {
  claimStage,
  ensureTables as ensureCheckpoints,
  shouldSkipStage,
  markStageCompleted,
} from "./jobCheckpoints.js";
import {
  ensureTables as ensureHeartbeats,
  beat,
  findStaleWorkers,
  recoverStaleWorkers,
  defaultWorkerId,
} from "./workerHeartbeat.js";
import { verifySqliteFile, recommendRestore } from "./backupVerify.js";
import { DatabaseSync } from "node:sqlite";
import { QuotaStore } from "../providers/quotaStore.js";

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe("M18 recovery scenarios", () => {
  const dirs: string[] = [];
  after(() => {
    for (const d of dirs) {
      try {
        fs.rmSync(d, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  });

  test("REAL: idempotent checkpoint claim prevents duplicates", () => {
    const dir = tempDir("m18-ckpt-");
    dirs.push(dir);
    const dbPath = path.join(dir, "t.db");
    const db = getDb(dbPath);
    ensureCheckpoints(db);
    const key = "job-a:visual_generation:run";
    const first = claimStage("job-a", "wf-a", "visual_generation", key, db);
    const second = claimStage("job-a", "wf-a", "visual_generation", key, db);
    assert.equal(first.claimed, true);
    assert.equal(second.claimed, false);
    markStageCompleted("job-a", "wf-a", "visual_generation", {}, db);
    assert.equal(shouldSkipStage("job-a", "visual_generation", db), true);
  });

  test("REAL: worker heartbeat stale recovery marks dead", () => {
    const dir = tempDir("m18-hb-");
    dirs.push(dir);
    const dbPath = path.join(dir, "t.db");
    const db = getDb(dbPath);
    ensureHeartbeats(db);
    const id = defaultWorkerId("test-host", 4242);
    beat(id, { note: "alive" }, db);
    db.prepare(
      `UPDATE worker_heartbeats SET last_seen_at = ? WHERE worker_id = ?`
    ).run(new Date(Date.now() - 120_000).toISOString(), id);
    const stale = findStaleWorkers(db, 30_000);
    assert.ok(stale.some((w) => w.worker_id === id));
    const recovered = recoverStaleWorkers(db, 30_000);
    assert.ok(recovered.some((w) => w.worker_id === id && w.status === "dead"));
  });

  test("REAL: DB integrity_check ok on fresh db; corrupt refused", () => {
    const dir = tempDir("m18-db-");
    dirs.push(dir);
    const goodPath = path.join(dir, "good.db");
    const db = new DatabaseSync(goodPath);
    db.exec("CREATE TABLE t(x INTEGER); INSERT INTO t VALUES (1);");
    db.close();
    const good = verifySqliteFile(goodPath);
    assert.equal(good.ok, true);
    assert.equal(recommendRestore(good).recommend, true);

    const badPath = path.join(dir, "bad.db");
    fs.writeFileSync(badPath, "not-a-sqlite-file");
    const bad = verifySqliteFile(badPath);
    assert.equal(bad.ok, false);
    assert.equal(recommendRestore(bad).recommend, false);
  });

  test("REAL: emergency stop + auth boundary; MOCKED heal labeled", async (t) => {
    const dir = tempDir("m18-ops-");
    dirs.push(dir);
    const dbPath = path.join(dir, "t.db");
    // emergencyStop pauses via the global quotaStore singleton (DATABASE_PATH) — without
    // this the suite sticky-pauses the real data/reel_factory.db.
    const prevDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = dbPath;
    t.after(() => {
      if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
      else process.env.DATABASE_PATH = prevDbPath;
    });
    const core = new AutonomousOperationsCore(dbPath);
    const viewer = { id: "v1", role: "viewer" as const };
    await assert.rejects(() => core.globalPause(viewer), /Forbidden/i);

    const admin = { id: "a1", role: "admin" as const };
    const stopped = await core.emergencyStop(admin, "scenario-test");
    assert.equal(stopped.emergencyStopped, true);
    assert.equal(stopped.globalPaused, true);
    assert.equal(new QuotaStore(dbPath).getDailyOutput().paused, true, "pause must land in the temp db");
    // hardware from probe — never dual-xeon folklore hardcoded
    assert.ok(stopped.hardware.logicalCpus >= 1);
    assert.ok(Number.isFinite(stopped.hardware.totalMemGb));

    const heal = new SelfHealingEngine(dbPath);
    const mocked = await heal.heal({
      trigger: "provider",
      mocked: true,
      idempotencyKey: `scenario-mock-${Date.now()}`,
      db: getDb(dbPath),
    });
    assert.equal(mocked.mocked, true);
    assert.equal(mocked.action, "record_only");

    await core.clearEmergencyStop(admin);
    const snap = await core.snapshot();
    assert.equal(snap.emergencyStopped, false);
    core.stop();
  });

  test("REAL: WorkflowEngine updateStage persists checkpoint", async () => {
    const dir = tempDir("m18-eng-");
    dirs.push(dir);
    const dbPath = path.join(dir, "t.db");
    const db = getDb(dbPath);
    db.prepare(
      `INSERT OR IGNORE INTO users (id, email, role) VALUES ('u1','u1@test','owner')`
    ).run();
    db.prepare(
      `INSERT INTO video_jobs (id, user_id, topic, status, mode, language)
       VALUES ('job-free-eng','u1','t','scripting','faceless','vi')`
    ).run();
    const { WorkflowEngine } = await import("../workflows/engine.js");
    const engine = new WorkflowEngine(dbPath);
    const wf = await engine.createWorkflow("job-free-eng", "u1", "t", "faceless", "vi");
    await engine.updateStage(wf, "research", { note: "done" });
    assert.equal(await engine.shouldSkipCompletedStage(wf, "research"), true);
    assert.equal(shouldSkipStage("job-free-eng", "research", db), true);
  });
});
