import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { PIPELINE_STAGES } from "../workflows/engine.js";
import {
  CHECKPOINT_STAGES,
  JOB_CHECKPOINTS_MIGRATION_ID,
  claimStage,
  ensureTables,
  getCheckpoint,
  getLastCompletedStage,
  listCheckpointsForJob,
  markStageCompleted,
  saveCheckpoint,
  shouldSkipStage,
} from "./jobCheckpoints.js";

describe("jobCheckpoints", () => {
  let tmp = "";
  let dbPath = "";

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "job-checkpoints-"));
    dbPath = path.join(tmp, "checkpoints.db");
    const db = getDb(dbPath);
    ensureTables(db);
  });

  after(() => {
    try {
      closeDb(dbPath);
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  beforeEach(() => {
    const db = getDb(dbPath);
    db.exec("DELETE FROM job_checkpoints");
  });

  it("aligns CHECKPOINT_STAGES with WorkflowEngine PIPELINE_STAGES", () => {
    assert.deepEqual([...CHECKPOINT_STAGES], [...PIPELINE_STAGES]);
    assert.ok(CHECKPOINT_STAGES.includes("research"));
    assert.ok(CHECKPOINT_STAGES.includes("publishing"));
  });

  it("ensureTables is idempotent and registers schema_migrations", () => {
    const db = getDb(dbPath);
    ensureTables(db);
    ensureTables(db);
    const mig = db
      .prepare("SELECT 1 AS ok FROM schema_migrations WHERE id = ?")
      .get(JOB_CHECKPOINTS_MIGRATION_ID) as { ok: number } | undefined;
    assert.ok(mig);
  });

  it("saveCheckpoint upserts by idempotency_key without duplicating rows", () => {
    const db = getDb(dbPath);
    const first = saveCheckpoint({
      jobId: "job-1",
      workflowId: "wf-1",
      stage: "research",
      status: "pending",
      idempotencyKey: "job-1:research",
      payload: { n: 1 },
      db,
    });
    const second = saveCheckpoint({
      jobId: "job-1",
      workflowId: "wf-1",
      stage: "research",
      status: "running",
      idempotencyKey: "job-1:research",
      payload: { n: 2 },
      db,
    });

    assert.equal(first.id, second.id);
    assert.equal(second.status, "running");
    assert.equal(second.attempts, 1);
    assert.deepEqual(second.payload, { n: 2 });

    const count = db
      .prepare("SELECT COUNT(*) AS n FROM job_checkpoints WHERE idempotency_key = ?")
      .get("job-1:research") as { n: number };
    assert.equal(count.n, 1);
  });

  it("getCheckpoint and listCheckpointsForJob round-trip", () => {
    const db = getDb(dbPath);
    saveCheckpoint({
      jobId: "job-list",
      stage: "script",
      status: "pending",
      idempotencyKey: "job-list:script",
      db,
    });
    saveCheckpoint({
      jobId: "job-list",
      stage: "storyboard",
      status: "running",
      idempotencyKey: "job-list:storyboard",
      db,
    });
    saveCheckpoint({
      jobId: "other",
      stage: "script",
      status: "pending",
      idempotencyKey: "other:script",
      db,
    });

    const one = getCheckpoint("job-list:script", db);
    assert.ok(one);
    assert.equal(one!.stage, "script");

    const listed = listCheckpointsForJob("job-list", db);
    assert.equal(listed.length, 2);
    assert.deepEqual(
      listed.map((c) => c.stage),
      ["script", "storyboard"]
    );
  });

  it("claimStage is idempotent — double claim same key does not duplicate", () => {
    const db = getDb(dbPath);
    const first = claimStage("job-claim", "wf-claim", "visual_generation", "claim-key-1", db);
    assert.equal(first.claimed, true);
    assert.ok(first.existing);
    assert.equal(first.existing!.status, "running");
    assert.equal(first.existing!.attempts, 1);

    const second = claimStage("job-claim", "wf-claim", "visual_generation", "claim-key-1", db);
    assert.equal(second.claimed, false);
    assert.ok(second.existing);
    assert.equal(second.existing!.id, first.existing!.id);

    const count = db
      .prepare("SELECT COUNT(*) AS n FROM job_checkpoints WHERE idempotency_key = ?")
      .get("claim-key-1") as { n: number };
    assert.equal(count.n, 1);
  });

  it("shouldSkipStage is true after markStageCompleted", () => {
    const db = getDb(dbPath);
    assert.equal(shouldSkipStage("job-skip", "qa", db), false);

    const done = markStageCompleted("job-skip", "wf-skip", "qa", { ok: true }, db);
    assert.equal(done.status, "completed");
    assert.equal(done.idempotencyKey, "job-skip:qa:completed");

    assert.equal(shouldSkipStage("job-skip", "qa", db), true);
    assert.equal(shouldSkipStage("job-skip", "metadata", db), false);

    // Completing again is idempotent
    const again = markStageCompleted("job-skip", "wf-skip", "qa", { ok: true }, db);
    assert.equal(again.id, done.id);

    const claim = claimStage("job-skip", "wf-skip", "qa", "qa-retry-key", db);
    assert.equal(claim.claimed, false);
  });

  it("getLastCompletedStage follows PIPELINE_STAGES order", () => {
    const db = getDb(dbPath);
    assert.equal(getLastCompletedStage("job-last", db), null);

    markStageCompleted("job-last", "wf-last", "manager", undefined, db);
    markStageCompleted("job-last", "wf-last", "research", undefined, db);
    markStageCompleted("job-last", "wf-last", "script", undefined, db);

    assert.equal(getLastCompletedStage("job-last", db), "script");
  });
});
