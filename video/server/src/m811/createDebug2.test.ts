import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  M811AutonomousCreatorService,
  idempotencyFingerprint,
  resolveJobOutcome,
} from "./autonomousCreator.js";
import { trackedExecFile } from "../utils/trackedExec.js";

function tmpService(): M811AutonomousCreatorService {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-debug2-"));
  return new M811AutonomousCreatorService({ storeDir: path.join(dir, "m811") });
}

describe("CREATE debug round 2: timeout/cancel, idempotency, QA outcome", () => {
  it("trackedExecFile abort kills the child process promptly", async () => {
    const ctrl = new AbortController();
    const started = Date.now();
    const promise = trackedExecFile(
      process.execPath,
      ["-e", "setTimeout(() => {}, 30000)"],
      { signal: ctrl.signal }
    );
    setTimeout(() => ctrl.abort(), 100);
    await assert.rejects(promise, (err: Error) => err.name === "AbortError");
    assert.ok(Date.now() - started < 5000, "abort must not wait for child");
  });

  it("idempotency fingerprint differs by topic/options, stable for same request", () => {
    const base = { tenantId: "t", ownerId: "t", topic: "Mirror", durationTargetSec: 90 };
    assert.equal(idempotencyFingerprint(base), idempotencyFingerprint({ ...base }));
    assert.notEqual(
      idempotencyFingerprint(base),
      idempotencyFingerprint({ ...base, topic: "Birthday" })
    );
    assert.notEqual(
      idempotencyFingerprint(base),
      idempotencyFingerprint({ ...base, durationTargetSec: 30 })
    );
  });

  it("same idempotency key with different topic conflicts; expired key is reusable", async () => {
    const svc = tmpService();
    const first = await svc.triggerAutonomousCreate({
      tenantId: "tenant-idem",
      ownerId: "tenant-idem",
      idempotencyKey: "key-1",
      topic: "Binary Search",
      async: false,
      produceVideo: false,
    });
    assert.equal(first.lockScope, "single_instance");
    assert.ok(first.job.idempotencyFingerprint);
    assert.ok(first.job.idempotencyExpiresAt);
    await assert.rejects(
      svc.triggerAutonomousCreate({
        tenantId: "tenant-idem",
        ownerId: "tenant-idem",
        idempotencyKey: "key-1",
        topic: "Merge Sort",
        async: false,
        produceVideo: false,
      }),
      /IDEMPOTENCY_CONFLICT/
    );
    // Expire the key: same key may start a fresh job.
    first.job.idempotencyExpiresAt = new Date(Date.now() - 1000).toISOString();
    const reused = await svc.triggerAutonomousCreate({
      tenantId: "tenant-idem",
      ownerId: "tenant-idem",
      idempotencyKey: "key-1",
      topic: "Merge Sort",
      async: false,
      produceVideo: false,
    });
    assert.equal(reused.deduplicated, false);
    assert.notEqual(reused.job.jobId, first.job.jobId);
  });

  it("job timeout fails recoverably with JOB_TIMEOUT instead of hanging", async () => {
    process.env.M811_JOB_TIMEOUT_MS = "1";
    try {
      const svc = tmpService();
      const started = await svc.triggerAutonomousCreate({
        tenantId: "tenant-timeout",
        ownerId: "tenant-timeout",
        async: true,
        produceVideo: false,
      });
      const result = { job: await svc.waitForJob(started.job.jobId) };
      assert.equal(result.job.state, "FAILED");
      assert.equal(result.job.error?.code, "JOB_TIMEOUT");
      assert.equal(result.job.error?.recoverable, true);
      assert.equal(result.job.outcome, "failed");
    } finally {
      delete process.env.M811_JOB_TIMEOUT_MS;
    }
  });

  it("QA outcome: non-publishable with MP4 is qa_failed, video kept", () => {
    assert.equal(resolveJobOutcome("fail", true), "qa_failed");
    assert.equal(resolveJobOutcome("repair", true), "qa_failed");
    assert.equal(resolveJobOutcome("publishable", true), "publishable");
    assert.equal(resolveJobOutcome("fail", false), "publishable");
    assert.equal(resolveJobOutcome(null, true), "publishable");
  });
});
