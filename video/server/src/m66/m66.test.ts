/**
 * M6.6 Phase P — Comprehensive Unit, Isolation, Concurrency, Cache & API Tests.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { ApiRouter } from "../api/routes.js";
import { closeDb } from "../db/index.js";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { UniversalArtifactRegistry } from "../m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "./multiJobEngine.js";
import { rankQueuedJobs } from "./fairScheduler.js";

function setupHarness(limits?: { active_jobs?: number; render_workers?: number }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m66-test-"));
  const dbPath = path.join(dir, "test.sqlite");
  const db = new DatabaseSync(dbPath);
  const controlPlane = new M6JobControlPlane(path.join(dir, "m6"));
  const scheduler = new M6ResourceScheduler({
    maxConcurrentJobs: limits?.active_jobs ?? 2,
    maxConcurrentRenders: limits?.render_workers ?? 1,
    minFreeRamMb: 1,
  });
  const artifactRegistry = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(dir, "m64_cas"),
    scheduler,
  });
  const traceabilityEngine = new UniversalKnowledgeTraceabilityEngine({
    db,
    artifactRegistry,
  });
  const engine = new MultiJobAutonomousEngine({
    db,
    controlPlane,
    scheduler,
    artifactRegistry,
    traceabilityEngine,
    concurrencyLimits: {
      active_jobs: limits?.active_jobs ?? 2,
      render_workers: limits?.render_workers ?? 1,
      cpu_workers: 4,
    },
  });
  return {
    dir,
    dbPath,
    db,
    controlPlane,
    scheduler,
    artifactRegistry,
    traceabilityEngine,
    engine,
    cleanup() {
      closeDb(dbPath);
      db.close();
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

describe("M6.6 Multi-Job Autonomous Execution Engine", () => {
  it("supports sessions, partial batch acceptance, idempotency deduplication, atomic dispatch & bounded concurrency", async () => {
    const h = setupHarness({ active_jobs: 1 });
    try {
      // Idempotency: identical key deduplicates; distinct keys allow intentional duplicates
      const first = h.engine.submitJob({ topic: "Fourier series", owner_id: "u1", idempotency_key: "idem-fourier-1" });
      const dup = h.engine.submitJob({ topic: "Fourier series", owner_id: "u1", idempotency_key: "idem-fourier-1" });
      const intentional = h.engine.submitJob({ topic: "Fourier series", owner_id: "u1", idempotency_key: "idem-fourier-2" });
      assert.equal(first.deduplicated, false);
      assert.equal(dup.deduplicated, true);
      assert.equal(dup.context.job_id, first.context.job_id);
      assert.equal(intentional.deduplicated, false);
      assert.notEqual(intentional.context.job_id, first.context.job_id);

      // Batch submission: partial acceptance with 1 invalid item + 1 in-batch duplicate + 2 valid jobs
      const batch = h.engine.submitBatch({
        name: "Mixed Science Batch",
        owner_id: "u1",
        scheduling_policy: "FAIR_SHARE",
        concurrency_limit: 1,
        jobs: [
          { topic: "Electromagnetic induction", idempotency_key: "b-key-1" },
          { topic: "", idempotency_key: "b-key-bad" },
          { topic: "Electromagnetic induction", idempotency_key: "b-key-1" },
          { topic: "Photosynthesis", idempotency_key: "b-key-2" },
        ],
      });
      assert.equal(batch.batch_status, "PARTIAL_ACCEPTED");
      assert.equal(batch.accepted_count, 2);
      assert.equal(batch.deduplicated_count, 1);
      assert.equal(batch.rejected_count, 1);

      // Atomic dispatch: with active_jobs=1, first claim succeeds, second concurrent claim defers to WAITING_FOR_RESOURCE (never FAILED)
      const c1 = await h.engine.claimNextEligibleJob({ dispatcherId: "d1", batchId: batch.batch_id });
      assert.ok(c1);
      assert.equal(c1.context.execution_state, "DISPATCHED");
      const c2 = await h.engine.claimNextEligibleJob({ dispatcherId: "d2", batchId: batch.batch_id });
      assert.equal(c2, null);

      const batchJobs = h.engine.listJobContexts({ batch_id: batch.batch_id });
      const waiting = batchJobs.find((j) => j.job_id !== c1.context.job_id)!;
      assert.equal(waiting.execution_state, "WAITING_FOR_RESOURCE");

      // Release c1 and verify decisions recorded
      h.engine.cancelJob(c1.context.job_id, "test");
      assert.ok(h.engine.listSchedulerDecisions().some((d) => d.outcome === "DEFERRED_RESOURCE" || d.outcome === "DEFERRED_QUOTA"));
    } finally {
      h.cleanup();
    }
  });

  it("enforces fair scheduling policies, priority aging, per-job quotas, cross-job isolation & late result rejection", async () => {
    const h = setupHarness({ active_jobs: 2, render_workers: 1 });
    try {
      // Priority aging prevents starvation of old normal job behind fresh high job
      const jOld = h.engine.submitJob({ topic: "Old normal job", owner_id: "uA", priority: "normal" }).context;
      const jHigh = h.engine.submitJob({ topic: "Fresh high job", owner_id: "uB", priority: "high" }).context;
      const aged = rankQueuedJobs({
        candidates: [
          { ...jOld, created_at: new Date(Date.now() - 120_000).toISOString() },
          { ...jHigh, created_at: new Date().toISOString() },
        ],
        policy: "PRIORITY",
        agingSecondsPerBoost: 20,
        activeJobsByOwner: {},
        availableRamMb: 4096,
        availableCpuUnits: 4,
      });
      assert.equal(aged[0]!.job.job_id, jOld.job_id);
      assert.ok(aged[0]!.decision.aging_boost > 4);

      // FAIR_SHARE penalizes owner with active jobs
      const fair = rankQueuedJobs({
        candidates: [jOld, jHigh],
        policy: "FAIR_SHARE",
        agingSecondsPerBoost: 60,
        activeJobsByOwner: { uB: 2, uA: 0 },
        availableRamMb: 4096,
        availableCpuUnits: 4,
      });
      assert.equal(fair[0]!.job.job_id, jOld.job_id);

      // Per-job quota & cross-job resource release isolation
      const res1 = await h.engine.reserveResource({
        job_id: jOld.job_id,
        worker_category: "cpu_workers",
        estimated_cpu_units: 3,
        estimated_ram_mb: 512,
      });
      assert.equal(res1.ok, true);
      const resOverBudget = await h.engine.reserveResource({
        job_id: jOld.job_id,
        worker_category: "cpu_workers",
        estimated_cpu_units: 3,
        estimated_ram_mb: 128,
      });
      assert.equal(resOverBudget.ok, false);

      // Job B CANNOT release Job A's allocation
      assert.throws(() => {
        if (res1.ok) h.engine.releaseResource(res1.allocation.allocation_id, jHigh.job_id);
      }, /M66_ALLOCATION_OWNERSHIP_VIOLATION/);

      // Owner A CANNOT cancel Owner B's job
      assert.throws(() => {
        h.engine.cancelJob(jHigh.job_id, "uA", "uA");
      }, /M66_CROSS_JOB_ACCESS_DENIED/);

      // Artifact ownership isolation: Job B cannot modify Job A's artifact
      const artA = h.artifactRegistry.registerArtifact({
        type: "SCRIPT",
        name: "jobA-script.json",
        job_id: jOld.job_id,
        owner_id: "uA",
        producer: "m66_test",
        content: { text: "private A" },
      });
      assert.throws(() => {
        h.engine.assertJobArtifactOwnership(jHigh.job_id, artA.id);
      }, /M66_CROSS_JOB_ARTIFACT_VIOLATION/);

      // Late result rejection: attempt 1 superseded by attempt 2, duplicate result, and cancelled job result
      const a1 = h.engine.startNodeAttempt({ job_id: jOld.job_id, node_id: "render", attempt_number: 1, worker_id: "w1" });
      const a2 = h.engine.startNodeAttempt({ job_id: jOld.job_id, node_id: "render", attempt_number: 2, worker_id: "w2" });
      const staleRes = h.engine.submitNodeAttemptResult({
        attempt_id: a1.attempt_id,
        job_id: jOld.job_id,
        node_id: "render",
        attempt_number: 1,
        result_payload: { v: "old" },
      });
      assert.equal(staleRes.accepted, false);
      assert.equal(staleRes.status, "REJECTED_STALE");

      const okRes = h.engine.submitNodeAttemptResult({
        attempt_id: a2.attempt_id,
        job_id: jOld.job_id,
        node_id: "render",
        attempt_number: 2,
        result_payload: { v: "new" },
      });
      assert.equal(okRes.accepted, true);

      const dupRes = h.engine.submitNodeAttemptResult({
        attempt_id: a2.attempt_id,
        job_id: jOld.job_id,
        node_id: "render",
        attempt_number: 2,
        result_payload: { v: "new" },
      });
      assert.equal(dupRes.accepted, false);
      assert.equal(dupRes.status, "REJECTED_DUPLICATE");

      // Cancelled job rejects late node results
      const b1 = h.engine.startNodeAttempt({ job_id: jHigh.job_id, node_id: "research", attempt_number: 1, worker_id: "w3" });
      h.engine.cancelJob(jHigh.job_id, "uB", "uB");
      const lateCancelled = h.engine.submitNodeAttemptResult({
        attempt_id: b1.attempt_id,
        job_id: jHigh.job_id,
        node_id: "research",
        attempt_number: 1,
        result_payload: { late: true },
      });
      assert.equal(lateCancelled.accepted, false);
      assert.equal(lateCancelled.status, "REJECTED_CANCELLED");
    } finally {
      h.cleanup();
    }
  });

  it("isolates failures, pauses/resumes/cancels batches, enforces 7-condition shared cache & cross-job claim invalidation + API RBAC", async () => {
    const h = setupHarness({ active_jobs: 2 });
    try {
      // Failure isolation under CONTINUE_OTHER_JOBS
      const sess = h.engine.createSession({
        name: "Failure Isolation Session",
        owner_id: "op1",
        policy: { failure_isolation_policy: "CONTINUE_OTHER_JOBS", max_active_jobs: 2 },
      });
      const jFail = h.engine.submitJob({ session_id: sess.session_id, topic: "Injected crash job", owner_id: "op1" }).context;
      const jOk = h.engine.submitJob({ session_id: sess.session_id, topic: "Healthy sibling job", owner_id: "op1" }).context;

      await h.engine.executePendingJobs(
        async ({ context }) => {
          if (context.job_id === jFail.job_id) {
            throw new Error("RESEARCH_WORKER_CRASH: synthetic crash");
          }
          return { status: "COMPLETED", measured_cpu_ms: 42, measured_peak_ram_mb: 120 };
        },
        { sessionId: sess.session_id, maxConcurrency: 2 }
      );

      assert.equal(h.engine.getJobContext(jFail.job_id)!.execution_state, "FAILED");
      assert.equal(h.engine.getJobContext(jFail.job_id)!.last_failure_category, "RESEARCH_WORKER_CRASH");
      assert.equal(h.engine.getJobContext(jOk.job_id)!.execution_state, "COMPLETED");
      assert.equal(h.engine.listAllocations(jFail.job_id).every((a) => a.status === "RELEASED"), true);

      // Retry eligible job succeeds on retry
      const retried = h.engine.retryEligibleJob(jFail.job_id, "op1");
      assert.equal(retried.execution_state, "QUEUED");
      assert.equal(retried.retry_count, 1);

      // Pause / resume / cancel batch
      const batch = h.engine.submitBatch({
        name: "Control Batch",
        owner_id: "op1",
        jobs: [{ topic: "Neural networks" }, { topic: "Molecular bonding" }],
      });
      const paused = h.engine.pauseBatch(batch.batch_id, "op1");
      assert.equal(paused.batch_status, "PAUSED");
      const resumed = h.engine.resumeBatch(batch.batch_id, "op1");
      assert.equal(resumed.batch_status, "RUNNING");
      const cancelled = h.engine.cancelBatch(batch.batch_id, "op1");
      assert.equal(cancelled.batch_status, "CANCELLED");

      // Phase K: Shared cache safety + cross-job claim invalidation
      const privJob = h.engine.submitJob({
        topic: "Private physics run",
        owner_id: "ownerPrivate",
        tenant_id: "t1",
        private_artifacts: true,
      }).context;
      const sharedJob = h.engine.submitJob({
        topic: "Shared physics run",
        owner_id: "ownerShared",
        tenant_id: "t1",
        private_artifacts: false,
      }).context;

      const privArt = h.artifactRegistry.registerArtifact({
        type: "RESEARCH_DOCUMENT",
        name: "priv.json",
        job_id: privJob.job_id,
        owner_id: "ownerPrivate",
        tenant_id: "t1",
        producer: "m66_test",
        producer_version: "1.0.0",
        content: { secret: "private" },
      });
      const sharedArt = h.artifactRegistry.registerArtifact({
        type: "RESEARCH_DOCUMENT",
        name: "shared.json",
        job_id: sharedJob.job_id,
        owner_id: "ownerShared",
        tenant_id: "t1",
        producer: "m66_test",
        producer_version: "1.0.0",
        content: { theorem: "Faraday" },
      });

      // Private artifact MUST NOT leak to another owner
      const leakAttempt = h.engine.lookupSafeSharedCache({
        requesting_job_id: jOk.job_id,
        requesting_owner_id: "otherOwner",
        requesting_tenant_id: "t1",
        artifact_id: privArt.id,
      });
      assert.equal(leakAttempt.allowed, false);
      assert.equal(leakAttempt.checks.valid_authorization, false);

      // Register M6.5 source -> evidence -> claim linked to sharedArt
      const src = h.traceabilityEngine.registerSource({
        title: "Classical Electrodynamics",
        source_type: "TEXTBOOK",
        location_ref: "local://physics/faraday",
        consulted: true,
        reliability_assessment: "HIGH",
      });
      const ev = h.traceabilityEngine.registerEvidence({
        source_id: src.id,
        source_location: "Ch. 5",
        finding: "EMF = -N dPhi/dt",
        evidence_type: "mathematical_derivation",
        verification_status: "VERIFIED",
      });
      const claim = h.traceabilityEngine.registerClaim({
        claim_text: "Faraday induction law",
        canonical_concept: "Electromagnetic induction",
        claim_type: "formula",
        domain: "physics",
        critical: true,
        source_references: [src.id],
        evidence_references: [ev.id],
        verification_status: "VERIFIED",
      });
      h.traceabilityEngine.addTraceMapping({
        source_entity_id: claim.id,
        target_entity_id: sharedArt.id,
        source_stage: "SCIENTIFIC_CLAIM",
        target_stage: "FINAL_VIDEO_TIMECODE",
        mapping_type: "PRODUCES",
        verification_status: "VERIFIED",
        job_id: sharedJob.job_id,
        owner_id: "ownerShared",
        artifact_id: sharedArt.id,
      });

      const okCache = h.engine.lookupSafeSharedCache({
        requesting_job_id: jOk.job_id,
        requesting_owner_id: "otherOwner",
        requesting_tenant_id: "t1",
        artifact_id: sharedArt.id,
        expected_version: 1,
        expected_producer_version: "1.0.0",
        related_claim_ids: [claim.id],
      });
      assert.equal(okCache.allowed, true);

      // Claim change invalidates derived outputs across jobs WITHOUT rewriting videos
      const inv = h.engine.invalidateDerivedOutputsOnClaimChange({
        claim_id: claim.id,
        new_claim_text: "Faraday induction law with explicit Lenz sign convention",
        reason: "Clarify Lenz convention",
        actor: "reviewer",
      });
      assert.equal(inv.auto_rewritten_videos, false);
      assert.ok(inv.stale_artifact_ids.includes(sharedArt.id));
      assert.ok(inv.affected_job_ids.includes(sharedJob.job_id));

      // Now shared cache lookup MUST refuse the stale artifact
      const staleCache = h.engine.lookupSafeSharedCache({
        requesting_job_id: jOk.job_id,
        requesting_owner_id: "otherOwner",
        requesting_tenant_id: "t1",
        artifact_id: sharedArt.id,
      });
      assert.equal(staleCache.allowed, false);
      assert.equal(staleCache.checks.no_stale_knowledge, false);

      // Observability reflects real persisted counts
      const obs = h.engine.getObservabilitySnapshot();
      assert.ok(obs.counts.total_submitted >= 6);
      assert.equal(obs.failure_categories["RESEARCH_WORKER_CRASH"], 1);

      // API authorization: viewer gets 403 on POST /api/m6/multijob/batches
      const router = new ApiRouter(h.dbPath);
      let statusCode = 200;
      await router.handle(
        {
          method: "POST",
          path: "/api/m6/multijob/batches",
          body: { jobs: [{ topic: "Fourier series" }] },
          user: { id: "v1", email: "v@x.com", role: "viewer" },
        },
        {
          status(c: number) {
            statusCode = c;
            return this;
          },
          json() {},
        }
      );
      assert.equal(statusCode, 403);
    } finally {
      h.cleanup();
    }
  });
});
