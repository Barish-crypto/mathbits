import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { RepairEngine, REPAIR_STRATEGIES } from "./repairEngine.js";

describe("RepairEngine", () => {
  let tmp = "";
  let dbPath = "";
  let findingId = "";

  function seedFinding(id: string): void {
    const db = getDb(dbPath);
    db.prepare(`INSERT OR IGNORE INTO users (id, email, name, role) VALUES (?, ?, ?, ?)`).run(
      "u-repair",
      "repair@test.local",
      "repair",
      "owner"
    );
    db.prepare(
      `INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run("vj-repair", "u-repair", "repair topic", "qa", "faceless", "en");
    db.prepare(
      `INSERT OR IGNORE INTO qa_findings (id, video_job_id, finding_type, severity, description, auto_repairable)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(id, "vj-repair", "missing_asset", "failure", "test finding", 1);
  }

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "repair-engine-"));
    dbPath = path.join(tmp, "repair.db");
    findingId = "finding-repair-1";
    getDb(dbPath);
    seedFinding(findingId);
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
    db.exec("DELETE FROM repair_attempts");
  });

  it("exposes the six supported strategies", () => {
    assert.deepEqual([...REPAIR_STRATEGIES].sort(), [
      "fallback_asset",
      "regenerate_asset",
      "regenerate_subtitles",
      "remix_audio",
      "rerender",
      "retry_provider",
    ]);
  });

  it("persists requestRepair and loads via getRepair", async () => {
    const engine = new RepairEngine(dbPath);
    const created = await engine.requestRepair(findingId, "rerender", {
      idempotencyKey: "idem-rerender-1",
    });

    assert.equal(created.status, "pending");
    assert.equal(created.attempts, 0);
    assert.equal(created.max_attempts, 3);
    assert.equal(created.strategy, "rerender");
    assert.equal(created.idempotency_key, "idem-rerender-1");
    assert.ok(created.id);

    const loaded = await engine.getRepair(created.id);
    assert.ok(loaded);
    assert.equal(loaded!.id, created.id);
    assert.equal(loaded!.findingId, findingId);
    assert.equal(loaded!.idempotency_key, "idem-rerender-1");
  });

  it("is idempotent on the same idempotency_key", async () => {
    const engine = new RepairEngine(dbPath);
    const first = await engine.requestRepair(findingId, "fallback_asset", {
      idempotencyKey: "same-key",
    });
    const second = await engine.requestRepair(findingId, "fallback_asset", {
      idempotencyKey: "same-key",
    });

    assert.equal(second.id, first.id);
    assert.equal(second.idempotency_key, first.idempotency_key);

    const count = getDb(dbPath)
      .prepare("SELECT COUNT(*) AS n FROM repair_attempts WHERE idempotency_key = ?")
      .get("same-key") as { n: number };
    assert.equal(count.n, 1);
  });

  it("defaults idempotency_key to findingId:strategy", async () => {
    const engine = new RepairEngine(dbPath);
    const row = await engine.requestRepair(findingId, "remix_audio");
    assert.equal(row.idempotency_key, `${findingId}:remix_audio`);
  });

  it("transitions markRunning → markSuccess without inventing heal results", async () => {
    const engine = new RepairEngine(dbPath);
    const created = await engine.requestRepair(findingId, "regenerate_asset", {
      idempotencyKey: "run-success",
    });

    const running = await engine.markRunning(created.id);
    assert.equal(running.status, "running");
    assert.equal(running.attempts, 1);
    assert.equal(running.result, undefined);

    const success = await engine.markSuccess(created.id, "caller marked success after external heal");
    assert.equal(success.status, "success");
    assert.equal(success.attempts, 1);
    assert.equal(success.result, "caller marked success after external heal");
  });

  it("supports markFailed and markSkipped status-only updates", async () => {
    const engine = new RepairEngine(dbPath);
    const a = await engine.requestRepair(findingId, "retry_provider", {
      idempotencyKey: "fail-case",
    });
    await engine.markRunning(a.id);
    const failed = await engine.markFailed(a.id, "provider 429", {
      nextRetryAt: "2099-01-01T00:00:00Z",
    });
    assert.equal(failed.status, "failed");
    assert.equal(failed.result, "provider 429");
    assert.equal(failed.next_retry_at, "2099-01-01T00:00:00Z");

    const b = await engine.requestRepair(findingId, "regenerate_subtitles", {
      idempotencyKey: "skip-case",
    });
    const skipped = await engine.markSkipped(b.id, "not repairable");
    assert.equal(skipped.status, "skipped");
    assert.equal(skipped.attempts, 0);
    assert.equal(skipped.result, "not repairable");
  });

  it("refuses markRunning when attempts >= max_attempts", async () => {
    const engine = new RepairEngine(dbPath);
    const created = await engine.requestRepair(findingId, "rerender", {
      idempotencyKey: "max-attempts",
      maxAttempts: 2,
    });

    await engine.markRunning(created.id); // attempts → 1
    await engine.markFailed(created.id, "first fail");
    await engine.markRunning(created.id); // attempts → 2

    await assert.rejects(
      () => engine.markRunning(created.id),
      /attempts \(2\) >= max_attempts \(2\)/
    );

    const final = await engine.getRepair(created.id);
    assert.equal(final!.attempts, 2);
  });

  it("listPending returns only pending rows ordered by created_at", async () => {
    const engine = new RepairEngine(dbPath);
    const first = await engine.requestRepair(findingId, "rerender", {
      idempotencyKey: "pend-1",
    });
    const second = await engine.requestRepair(findingId, "remix_audio", {
      idempotencyKey: "pend-2",
    });
    const third = await engine.requestRepair(findingId, "fallback_asset", {
      idempotencyKey: "pend-3",
    });
    await engine.markRunning(third.id);

    const pending = await engine.listPending(10);
    assert.equal(pending.length, 2);
    assert.deepEqual(
      pending.map((p) => p.id),
      [first.id, second.id]
    );

    const limited = await engine.listPending(1);
    assert.equal(limited.length, 1);
    assert.equal(limited[0]!.id, first.id);
  });

  it("rejects unknown finding and unsupported strategy", async () => {
    const engine = new RepairEngine(dbPath);
    await assert.rejects(
      () => engine.requestRepair("missing-finding", "rerender"),
      /qa_finding not found/
    );
    await assert.rejects(
      () => engine.requestRepair(findingId, "not_a_strategy" as "rerender"),
      /Unsupported repair strategy/
    );
  });
});
