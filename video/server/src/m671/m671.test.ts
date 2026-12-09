/**
 * M6.7.1 — Comprehensive Unit & Integration Tests.
 *
 * Tests:
 * 1. CreateVideoRequest validation, defaults & unsupported-option rejection
 * 2. All 12 domain categories with honest capability statuses
 * 3. Unified Plan Preview (M6.7 templates + M6.2 DAG + conditional branches + M4.5 director)
 * 4. End-to-end M6.1 -> M6.7 -> M6.2 -> M6.3 -> M4 Adapter -> M6.4 -> M6.5 execution
 * 5. Idempotency deduplication & idempotent retry without artifact duplication
 * 6. Honest BLOCKED / UNSUPPORTED_DOMAIN handling (no fake success)
 * 7. Production controls (Pause, Cancel, Retry) & browser refresh persistence recovery
 * 8. Cross-user ownership isolation & viewer role enforcement
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { M6ArtifactRegistry } from "../m6/artifactRegistry.js";
import { UniversalWorkflowEngine } from "../m62/index.js";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import { UniversalArtifactRegistry } from "../m64/index.js";
import { UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import { MultiJobAutonomousEngine } from "../m66/index.js";
import { UniversalTemplateEngine } from "../m67/index.js";
import { M43TopicToVideoOrchestrator } from "../m43/orchestrator.js";
import {
  M671_DOMAIN_CAPABILITIES,
  M671UnifiedCreateService,
  M6ToM4ProductionAdapter,
  buildM671UnifiedWorkflowDefinition,
  validateCreateVideoRequest,
} from "./index.js";

function createIsolatedHarness() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m671-test-"));
  const dbPath = path.join(tmpDir, "m671.db");
  const db = new DatabaseSync(dbPath);

  const scheduler = new M6ResourceScheduler({
    maxConcurrentJobs: 2,
    maxConcurrentRenders: 1,
    maxQueueDepth: 8,
  });
  const controlPlane = new M6JobControlPlane(path.join(tmpDir, "m6"));
  const m6LegacyArtifacts = new M6ArtifactRegistry(path.join(tmpDir, "m6_art"));
  const workflowEngine = new UniversalWorkflowEngine({
    m6RootDir: path.join(tmpDir, "m6"),
    controlPlane,
    artifacts: m6LegacyArtifacts,
    scheduler,
  });
  const artifactRegistry = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(tmpDir, "m64"),
    allowedProjectRootDir: tmpDir,
    scheduler,
  });
  const traceabilityEngine = new UniversalKnowledgeTraceabilityEngine({
    db,
    artifactRegistry,
  });
  const multiJobEngine = new MultiJobAutonomousEngine({ db, controlPlane, scheduler });
  const templateEngine = new UniversalTemplateEngine({
    db,
    artifactRegistry,
    traceabilityEngine,
    multiJobEngine,
  });
  const m43 = new M43TopicToVideoOrchestrator({
    dbPath: path.join(tmpDir, "m43.db"),
    baseOutputDir: path.join(tmpDir, "m43_out"),
  });
  const m4Adapter = new M6ToM4ProductionAdapter({
    outputRoot: path.join(tmpDir, "m43_out"),
    m43Orchestrator: m43,
  });

  const makeService = () =>
    new M671UnifiedCreateService({
      db,
      controlPlane,
      workflowEngine,
      scheduler,
      artifactRegistry,
      traceabilityEngine,
      multiJobEngine,
      templateEngine,
      m4Adapter,
      workRootDir: path.join(tmpDir, "m671_work"),
    });

  return { tmpDir, db, artifactRegistry, makeService };
}

describe("M6.7.1 — M4 x M6 Unified Create Integration", () => {
  const cleanups: string[] = [];

  after(() => {
    for (const dir of cleanups) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  });

  it("validates CreateVideoRequest strictly, applies sensible defaults, and rejects unsupported values", () => {
    assert.equal(M671_DOMAIN_CAPABILITIES.length, 12);
    const geo = M671_DOMAIN_CAPABILITIES.find((d) => d.id === "geography");
    assert.equal(geo?.capability_status, "UNSUPPORTED");

    const okRes = validateCreateVideoRequest({ topic: "Fourier series" });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.detected_domain, "mathematics");
    assert.equal(okRes.m42_supported, true);
    assert.equal(okRes.request?.duration, 52);
    assert.equal(okRes.request?.aspect_ratio, "vertical_9x16");

    const badRes = validateCreateVideoRequest({
      topic: "Fourier series",
      resolution: "4k",
      duration: 500,
      resource_preferences: { allow_cpu_fallback: false },
      template_preference: { mode: "manual", template_id: "" },
    });
    assert.equal(badRes.ok, false);
    assert.ok(badRes.errors.some((e) => e.category === "INVALID_CREATE_REQUEST"));
    assert.ok(badRes.errors.some((e) => e.category === "RESOURCE_UNAVAILABLE"));
  });

  it("validates the 23-node M6.7.1 DAG workflow definition with M6.2 validator", () => {
    const def = buildM671UnifiedWorkflowDefinition();
    const res = validateWorkflowDefinition(def);
    assert.equal(res.valid, true, `Workflow validation errors: ${JSON.stringify(res)}`);
    assert.equal(def.nodes.length, 23);
  });

  it("executes unified M6.1->M6.7->M6.2->M4->M6.4->M6.5 pipeline with conditional domain branching, idempotency, retry & refresh recovery", async () => {
    const h = createIsolatedHarness();
    cleanups.push(h.tmpDir);
    const svc = h.makeService();
    const alice = { id: "user-alice", email: "alice@test.local", role: "owner" as const };
    const bob = { id: "user-bob", email: "bob@test.local", role: "owner" as const };
    const viewer = { id: "user-viewer", email: "viewer@test.local", role: "viewer" as const };

    // Capabilities & Plan Preview
    const caps = svc.getCapabilities();
    assert.equal(caps.version, "M6.7.1");
    assert.ok(caps.templates.total >= 60);

    const preview = svc.previewPlan({
      topic: "Fourier series",
      language: "vi",
      duration: 50,
      aspect_ratio: "vertical_9x16",
    });
    assert.equal(preview.valid, true);
    assert.equal(preview.detected_domain, "mathematics");
    assert.deepEqual(preview.workflow.conditional_branches, ["MATH_FORMULA_CHECK"]);
    assert.ok(preview.template?.template_id);

    // Viewer cannot create
    const viewerAttempt = await svc.submitCreateJob({
      rawInput: { topic: "Fourier series" },
      user: viewer,
    });
    assert.equal(viewerAttempt.ok, false);
    assert.equal(viewerAttempt.httpStatus, 403);

    // Execute unified pipeline (plan_and_evidence_only for fast deterministic CI; live E2E runs full MP4)
    const created = await svc.submitCreateJob({
      rawInput: {
        request_id: "req-fourier-unit-01",
        topic: "Fourier series",
        language: "vi",
        duration: 50,
        production_mode: "plan_and_evidence_only",
        narration_preferences: { enabled: true, audio_mode: "music_only" },
      },
      user: alice,
      awaitCompletion: true,
    });
    assert.equal(created.ok, true);
    assert.ok(created.job);
    const job = created.job!;
    assert.equal(job.detected_domain, "mathematics");
    assert.ok(job.m6_job_id);
    assert.ok(job.workflow_execution_id);
    assert.ok(job.template_id);
    // Honest PARTIAL because plan_and_evidence_only does not render MP4
    assert.equal(job.status, "PARTIAL");
    assert.equal(job.scientific_qc.gate_passed, true);
    assert.ok(job.artifacts.length >= 4);
    assert.ok(job.traceability && job.traceability.chain_stages.length >= 8);

    // Verify conditional domain branching worked inside real M6.2 engine
    const mathNode = job.stages.find((s) => s.stage_id === "MATH_FORMULA_CHECK");
    const physNode = job.stages.find((s) => s.stage_id === "PHYSICS_SIM_CHECK");
    assert.equal(mathNode?.status, "SUCCEEDED");
    assert.equal(physNode?.status, "SKIPPED");

    // Idempotency deduplication on identical request
    const dup = await svc.submitCreateJob({
      rawInput: {
        request_id: "req-fourier-unit-01",
        topic: "Fourier series",
        language: "vi",
        duration: 50,
        production_mode: "plan_and_evidence_only",
        narration_preferences: { enabled: true, audio_mode: "music_only" },
      },
      user: alice,
    });
    assert.equal(dup.deduplicated, true);
    assert.equal(dup.job?.create_job_id, job.create_job_id);

    // Cross-user isolation: Bob cannot read or control Alice's job
    const bobRead = svc.getJobAuthorized(job.create_job_id, bob);
    assert.equal(bobRead.ok, false);
    if (!bobRead.ok) assert.equal(bobRead.status, 403);
    assert.equal(svc.listJobsAuthorized(bob).length, 0);
    assert.equal(svc.listJobsAuthorized(alice).length, 1);

    // Idempotent retry does not duplicate completed M6.4 artifacts
    const beforeCount = h.artifactRegistry.listArtifacts({ job_id: job.m6_job_id }).total;
    const retried = await svc.performAction({
      createJobId: job.create_job_id,
      action: "retry",
      user: alice,
      awaitCompletion: true,
    });
    assert.equal(retried.ok, true);
    const afterCount = h.artifactRegistry.listArtifacts({ job_id: job.m6_job_id }).total;
    assert.equal(afterCount, beforeCount);

    // Pause & Cancel controls work cleanly
    const paused = await svc.performAction({
      createJobId: job.create_job_id,
      action: "pause",
      user: alice,
    });
    assert.equal(paused.ok, true);
    if (paused.ok) assert.equal(paused.job.status, "PAUSED");

    const cancelled = await svc.performAction({
      createJobId: job.create_job_id,
      action: "cancel",
      user: alice,
    });
    assert.equal(cancelled.ok, true);
    if (cancelled.ok) assert.equal(cancelled.job.status, "CANCELLED");

    // Browser refresh / service restart recovery from SQLite
    const svcReloaded = h.makeService();
    const recovered = svcReloaded.getJobAuthorized(job.create_job_id, alice);
    assert.equal(recovered.ok, true);
    if (recovered.ok) {
      assert.equal(recovered.job.status, "CANCELLED");
      assert.equal(recovered.job.m6_job_id, job.m6_job_id);
      assert.ok(recovered.job.artifacts.length >= 4);
    }
  });

  it("blocks unsupported domains honestly without fabricating scientific or video output", async () => {
    const h = createIsolatedHarness();
    cleanups.push(h.tmpDir);
    const svc = h.makeService();

    const owner = { id: "user-geo", email: "geo@test.local", role: "owner" as const };
    const out = await svc.submitCreateJob({
      rawInput: {
        topic: "Medieval Venetian trade guilds geography",
        domain: "geography",
        production_mode: "plan_and_evidence_only",
      },
      user: owner,
      awaitCompletion: true,
    });
    assert.equal(out.ok, false);
    assert.equal(out.job?.status, "BLOCKED");
    assert.equal(out.job?.error?.category, "UNSUPPORTED_DOMAIN");
    assert.equal(out.job?.video.exists, false);

    // Retry refused on non-retryable UNSUPPORTED_DOMAIN blocker
    const retryRefused = await svc.performAction({
      createJobId: out.job!.create_job_id,
      action: "retry",
      user: owner,
    });
    assert.equal(retryRefused.ok, false);
    if (!retryRefused.ok) assert.equal(retryRefused.status, 422);
  });
});
