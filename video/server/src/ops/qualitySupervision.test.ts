/**
 * M18 qualitySupervision — qa_failed scan + superviseOnce (record_only / repair).
 */
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { SelfHealingEngine } from "./selfHealingEngine.js";
import { OPS_SYSTEM_WORKFLOW_ID, listWorkflowEvents } from "./workflowEvents.js";
import { scanRecentQaFailed, superviseOnce } from "./qualitySupervision.js";

describe("M18 qualitySupervision", () => {
  let tmp = "";
  let dbPath = "";

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m18-qa-sup-"));
    dbPath = path.join(tmp, "qa.db");
    getDb(dbPath);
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

  it("superviseOnce records heal_action for qa_failed job (record_only)", async () => {
    const db = getDb(dbPath);
    db.prepare(`INSERT OR IGNORE INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`).run(
      "u-qa-sup",
      "qa-sup@test.local",
      "qa-sup",
      "owner"
    );
    db.prepare(
      `INSERT OR REPLACE INTO video_jobs (id, user_id, topic, status, mode, language, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
    ).run("job-qa-failed-1", "u-qa-sup", "qa supervision topic", "qa_failed", "faceless", "en");

    const scanned = scanRecentQaFailed(db, { limit: 10 });
    assert.ok(scanned.some((j) => j.id === "job-qa-failed-1"));

    const engine = new SelfHealingEngine(dbPath);
    const result = await superviseOnce(db, engine);
    assert.ok(result.scanned >= 1);
    const entry = result.supervised.find((s) => s.jobId === "job-qa-failed-1");
    assert.ok(entry);
    assert.equal(entry!.action, "record_only");
    assert.equal(entry!.findingId, undefined);

    const events = listWorkflowEvents(OPS_SYSTEM_WORKFLOW_ID, { limit: 50, db });
    assert.ok(
      events.some(
        (e) =>
          e.eventType === "heal_action" &&
          e.stage === "qa" &&
          (e.payload as { jobId?: string } | null)?.jobId === "job-qa-failed-1"
      ),
      "expected heal_action workflow event for qa_failed job"
    );
  });

  it("superviseOnce with auto_repairable finding creates repair_attempts row", async () => {
    const db = getDb(dbPath);
    db.prepare(`INSERT OR IGNORE INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`).run(
      "u-qa-sup",
      "qa-sup@test.local",
      "qa-sup",
      "owner"
    );
    db.prepare(
      `INSERT OR REPLACE INTO video_jobs (id, user_id, topic, status, mode, language, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)`
    ).run("job-qa-failed-2", "u-qa-sup", "repairable qa", "qa_failed", "faceless", "en");
    const findingId = "finding-qa-sup-1";
    db.prepare(
      `INSERT OR REPLACE INTO qa_findings (id, video_job_id, finding_type, severity, description, auto_repairable)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(findingId, "job-qa-failed-2", "missing_asset", "failure", "auto repairable", 1);

    const engine = new SelfHealingEngine(dbPath);
    const result = await superviseOnce(db, engine);
    const entry = result.supervised.find((s) => s.jobId === "job-qa-failed-2");
    assert.ok(entry);
    assert.equal(entry!.findingId, findingId);
    assert.ok(
      entry!.action === "request_repair" || entry!.action === "skip_duplicate",
      `expected request_repair or skip_duplicate, got ${entry!.action}`
    );

    const repair = db
      .prepare(
        `SELECT id, strategy, status, idempotency_key FROM repair_attempts
         WHERE idempotency_key = ?`
      )
      .get(`qa-supervise:job-qa-failed-2:${findingId}`) as
      | { id: string; strategy: string; status: string; idempotency_key: string }
      | undefined;

    assert.ok(repair, "expected repair_attempts row");
    assert.equal(repair!.strategy, "rerender");
    assert.equal(repair!.idempotency_key, `qa-supervise:job-qa-failed-2:${findingId}`);
  });
});
