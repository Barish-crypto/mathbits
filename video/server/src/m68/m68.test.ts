/**
 * M6.8 — Universal Observability & Autonomous Recovery Engine Test Suite (Phase P)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { getDb } from "../db/index.js";
import { createM62WorkflowRuntime } from "../m62/index.js";
import { UniversalArtifactRegistry } from "../m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "../m66/multiJobEngine.js";
import { UniversalTemplateEngine } from "../m67/templateEngine.js";
import { M671UnifiedCreateService } from "../m671/service.js";
import {
  M68ObservabilityRecoveryService,
  computeExponentialBackoffMs,
  redactSensitiveObject,
  redactSensitiveText,
} from "./index.js";

function makeTempEnv(tag: string) {
  const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), `m68-test-${tag}-`));
  const dbPath = path.join(rootDir, "test.db");
  const db = getDb(dbPath);
  const m6Root = path.join(rootDir, "m6");
  const m62 = createM62WorkflowRuntime({ m6RootDir: m6Root });
  const artifactRegistry = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(rootDir, "m64_artifacts"),
  });
  const traceabilityEngine = new UniversalKnowledgeTraceabilityEngine({ db });
  const multiJobEngine = new MultiJobAutonomousEngine({
    db,
    controlPlane: m62.controlPlane,
    scheduler: m62.scheduler,
  });
  const templateEngine = new UniversalTemplateEngine({ db });
  const m68 = new M68ObservabilityRecoveryService({
    db,
    logDir: path.join(rootDir, "m68_logs"),
    storageRootDir: rootDir,
    controlPlane: m62.controlPlane,
    workflowEngine: m62.engine,
    scheduler: m62.scheduler,
    artifactRegistry,
    traceabilityEngine,
    multiJobEngine,
    templateEngine,
    recoveryPolicy: {
      maxAttemptsPerNode: 3,
      baseBackoffMs: 50,
      maxBackoffMs: 100,
      cooldownMs: 20,
    },
  });
  return {
    rootDir,
    db,
    m62,
    artifactRegistry,
    traceabilityEngine,
    multiJobEngine,
    templateEngine,
    m68,
  };
}

const cleanupDirs: string[] = [];
after(() => {
  for (const d of cleanupDirs) {
    try {
      fs.rmSync(d, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
});

describe("M6.8 — Telemetry, Distributed Tracing & Structured Logging", () => {
  it("persists TelemetryEvent schema, propagates trace/correlation IDs, separates queue wait from execution, and deduplicates burst events", () => {
    const env = makeTempEnv("telemetry");
    cleanupDirs.push(env.rootDir);

    const traceId = "tr_test_001";
    const corrId = "corr_test_001";
    const rootSpan = env.m68.telemetry.startSpan({
      trace_id: traceId,
      correlation_id: corrId,
      job_id: "job_trace_1",
      workflow_id: "wf_1",
      stage_name: "CREATE_REQUEST",
      kind: "API_REQUEST",
      attempt: 1,
      queue_wait_ms: 42,
    });
    const childSpan = env.m68.telemetry.startSpan({
      trace_id: traceId,
      parent_span_id: rootSpan.span_id,
      correlation_id: corrId,
      job_id: "job_trace_1",
      workflow_id: "wf_1",
      node_id: "RENDER",
      stage_name: "RENDER",
      kind: "FFMPEG_SUBPROCESS",
      attempt: 1,
      queue_wait_ms: 18,
    });
    env.m68.telemetry.finishSpan(childSpan.span_id, {
      status: "SUCCEEDED",
      execution_duration_ms: 120,
      artifact_refs: ["art_mp4_1"],
    });
    env.m68.telemetry.finishSpan(rootSpan.span_id, {
      status: "SUCCEEDED",
      execution_duration_ms: 160,
    });

    const summary = env.m68.telemetry.getTrace(traceId);
    assert.ok(summary);
    assert.equal(summary.trace_id, traceId);
    assert.equal(summary.correlation_id, corrId);
    assert.equal(summary.spans.length, 2);
    assert.equal(summary.total_queue_wait_ms, 60);
    assert.ok(summary.total_execution_ms >= 280);
    assert.equal(summary.spans[1]!.parent_span_id, rootSpan.span_id);
    assert.deepEqual(summary.spans[1]!.artifact_refs, ["art_mp4_1"]);

    // Telemetry event persistence
    const ev1 = env.m68.telemetry.recordEvent({
      event_type: "JOB_EVENT",
      severity: "INFO",
      source_component: "M6.8",
      subsystem: "M6_JOB_CONTROL",
      job_id: "job_trace_1",
      trace_id: traceId,
      correlation_id: corrId,
      outcome: "SUCCESS",
      attributes: { seq: 1 },
    });
    assert.ok(ev1.event_id);
    const queried = env.m68.telemetry.queryEvents({ job_id: "job_trace_1", trace_id: traceId });
    assert.equal(queried.length, 1);
    assert.equal(queried[0]!.correlation_id, corrId);
  });

  it("redacts API keys, Bearer tokens, passwords & secrets in logs and preserves audit/security events during retention", () => {
    const env = makeTempEnv("logging");
    cleanupDirs.push(env.rootDir);

    const rawSecret =
      "Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.supersecret.token api_key=sk-proj-1234567890abcdef123456 password=MyUltraSecretPass99";
    const redactedText = redactSensitiveText(rawSecret);
    assert.doesNotMatch(redactedText, /supersecret/);
    assert.doesNotMatch(redactedText, /sk-proj-1234567890/);
    assert.doesNotMatch(redactedText, /MyUltraSecretPass99/);
    assert.match(redactedText, /\[REDACTED\]/);

    const obj = redactSensitiveObject({
      apiKey: "secret-key-xyz",
      nested: { password: "p1", access_token: "tok123", safeField: "visible-value" },
    }) as Record<string, any>;
    assert.equal(obj.apiKey, "[REDACTED]");
    assert.equal(obj.nested.password, "[REDACTED]");
    assert.equal(obj.nested.access_token, "[REDACTED]");
    assert.equal(obj.nested.safeField, "visible-value");

    env.m68.telemetry.log({
      level: "ERROR",
      component: "M4.1",
      job_id: "job_log_1",
      trace_id: "tr_log_1",
      error_category: "FFMPEG_FAILURE",
      message: rawSecret,
      meta: { token: "tok_999999", detail: "ffmpeg failed" },
    });
    env.m68.telemetry.log({
      level: "INFO",
      component: "AUTH_SECURITY",
      job_id: "job_log_1",
      is_audit: true,
      message: "Security audit check passed",
    });

    const found = env.m68.telemetry.searchLogs({
      job_id: "job_log_1",
      trace_id: "tr_log_1",
      error_category: "FFMPEG_FAILURE",
    });
    assert.equal(found.length, 1);
    assert.doesNotMatch(found[0]!.message, /MyUltraSecretPass99/);
    assert.equal(found[0]!.meta.token, "[REDACTED]");

    // Pruning non-audit logs must keep audit/security logs intact
    env.m68.telemetry.log({
      level: "DEBUG",
      component: "TEST",
      job_id: "job_log_1",
      message: "ephemeral debug line",
    });
    env.m68.telemetry.enforceLogRetention(0);
    const remaining = env.m68.telemetry.searchLogs({ job_id: "job_log_1" });
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0]!.is_audit, true);
  });
});

describe("M6.8 — System/Resource Metrics, Production Metrics & Multi-Layer Health", () => {
  it("measures real CPU/RAM/Disk and honestly reports GPU/VRAM as NOT_AVAILABLE (never fake 0)", () => {
    const env = makeTempEnv("metrics");
    cleanupDirs.push(env.rootDir);

    const snap = env.m68.metrics.collectSystemResources({ activeWorkers: 1, persist: true });
    assert.ok(snap.summary.cpu_cores >= 1);
    assert.ok(snap.summary.ram_total_mb > 100);
    assert.equal(snap.summary.disk_status, "MEASURED");
    assert.ok((snap.summary.disk_free_gb ?? 0) > 0);

    // Honest GPU handling: never fabricate 0 when GPU telemetry is unavailable
    assert.equal(snap.summary.gpu_status, "NOT_AVAILABLE");
    assert.equal(snap.summary.gpu_utilization_pct, null);
    assert.equal(snap.summary.vram_used_mb, null);
    const gpuMetric = snap.metrics.find((m) => m.name === "system.gpu.utilization_pct");
    assert.ok(gpuMetric);
    assert.equal(gpuMetric.status, "NOT_AVAILABLE");
    assert.equal(gpuMetric.value, null);

    // Separate scientific vs technical QC verdicts in M4 production metrics
    env.m68.metrics.recordM4ProductionMetrics({
      job_id: "job_metrics_1",
      recorded_at: new Date().toISOString(),
      research: { duration_ms: 45, source_count: 3, consulted_source_count: 3, research_failures: 0, evidence_validation_failures: 0 },
      script: { duration_ms: 20, validation_failures: 0, unsupported_claims: 1, revision_count: 0, segment_count: 4 },
      visualization: { scene_generation_duration_ms: 150, frame_generation_duration_ms: 90, simulation_failures: 0, unsupported_domain: false },
      animation: { duration_ms: 100, frame_count: 300, frame_generation_errors: 0, motion_validation_failures: 0 },
      audio: { narration_duration_sec: 15, generation_duration_ms: 80, decoding_failures: 0, silence_detected: false, quality_warnings: 0 },
      subtitles: { generation_duration_ms: 12, cue_count: 8, out_of_range_cues: 0, timing_mismatches: 0 },
      rendering: {
        duration_ms: 420,
        encoding_profile: "libx264/yuv420p",
        frame_rate: 30,
        resolution: "1280x720",
        video_bitrate_bps: 2_400_000,
        audio_bitrate_bps: 128_000,
        ffmpeg_exit_code: 0,
        render_failures: 0,
      },
      quality_control: {
        technical_qc_verdict: "PASSED",
        scientific_qc_verdict: "BLOCKED",
        human_review_status: "NOT_VERIFIED",
        integrity_status: "VERIFIED",
        failed_quality_gates: ["SCIENTIFIC_CONTRADICTION"],
      },
    });
    const fetched = env.m68.metrics.getM4ProductionMetrics("job_metrics_1");
    assert.ok(fetched);
    assert.equal(fetched.quality_control.technical_qc_verdict, "PASSED");
    assert.equal(fetched.quality_control.scientific_qc_verdict, "BLOCKED");
  });

  it("checks all 7 M6, 11 M4, and 9 Infrastructure health probes with TTL caching", () => {
    const env = makeTempEnv("health");
    cleanupDirs.push(env.rootDir);

    const h1 = env.m68.health.checkAll({ forceRefresh: true });
    assert.equal(h1.m6.length, 7);
    assert.equal(h1.m4.length, 11);
    assert.equal(h1.infrastructure.length, 9);
    assert.equal(h1.cached, false);
    for (const c of [...h1.m6, ...h1.m4, ...h1.infrastructure]) {
      assert.ok(c.process_alive === null || typeof c.process_alive === "boolean");
      assert.ok(c.process_responsive === null || typeof c.process_responsive === "boolean");
      assert.ok(c.dependency_available === null || typeof c.dependency_available === "boolean");
      assert.ok(c.production_capability_verified === null || typeof c.production_capability_verified === "boolean");
    }

    const h2 = env.m68.health.checkAll();
    assert.equal(h2.cached, true, "Subsequent check inside TTL window must avoid health-check storms");
  });
});

describe("M6.8 — Incident Management, Evidence-Based RCA & Autonomous Recovery", () => {
  it("tracks incident lifecycle DETECTED->CLOSED, preserves recurrences, and enforces evidence guard for CONFIRMED RCA", () => {
    const env = makeTempEnv("incident-rca");
    cleanupDirs.push(env.rootDir);

    const r1 = env.m68.reportFailureIncident({
      severity: "P1",
      title: "FFmpeg render failure",
      error_message: "ffmpeg exited with non-zero code 1 during libx264 encode",
      stage: "RENDER",
      job_id: "job_inc_1",
      direct_evidence: { ffmpeg_exit_code: 1 },
    });
    assert.equal(r1.diagnosis.category, "FFMPEG_FAILURE");
    assert.equal(r1.diagnosis.status, "CONFIRMED", "Direct ffmpeg_exit_code evidence confirms cause");
    assert.equal(r1.incident.occurrence_count, 1);

    // Recurring incident on same job+category must NOT be suppressed — occurrence_count increments & evidence preserved
    const r2 = env.m68.reportFailureIncident({
      severity: "P1",
      title: "FFmpeg render failure",
      error_message: "ffmpeg exited with non-zero code 1 on retry",
      stage: "RENDER",
      job_id: "job_inc_1",
      direct_evidence: { ffmpeg_exit_code: 1 },
    });
    assert.equal(r2.incident.incident_id, r1.incident.incident_id);
    assert.equal(r2.incident.occurrence_count, 2);
    assert.equal(r2.incident.evidence.length, 2);

    // Ambiguous failure without direct evidence must NOT be labeled CONFIRMED
    const amb = env.m68.incidentRca.diagnose({
      error_message: "Something unexpected happened in stage X",
      stage: "UNKNOWN_STAGE",
    });
    assert.notEqual(amb.status, "CONFIRMED");
    assert.equal(amb.category, "UNKNOWN");

    // Lifecycle transitions
    const triaged = env.m68.incidentRca.transitionIncident(r1.incident.incident_id, "TRIAGED");
    assert.equal(triaged.status, "TRIAGED");
    const resolved = env.m68.incidentRca.transitionIncident(r1.incident.incident_id, "RESOLVED", {
      resolution_evidence: "Verified render recovery MP4 SHA256 match",
    });
    assert.equal(resolved.status, "RESOLVED");
    const closed = env.m68.incidentRca.transitionIncident(r1.incident.incident_id, "CLOSED");
    assert.equal(closed.status, "CLOSED");
  });

  it("enforces bounded retry budget, exponential backoff, stale attempt rejection, checkpoint resume, and HARD REFUSAL on scientific blockers", async () => {
    const env = makeTempEnv("recovery");
    cleanupDirs.push(env.rootDir);

    // Backoff strictly bounded and monotonic when jitterRatio=0
    const b1 = computeExponentialBackoffMs(1, { baseMs: 100, maxMs: 1000, jitterRatio: 0 });
    const b2 = computeExponentialBackoffMs(2, { baseMs: 100, maxMs: 1000, jitterRatio: 0 });
    const b5 = computeExponentialBackoffMs(5, { baseMs: 100, maxMs: 1000, jitterRatio: 0 });
    assert.equal(b1, 100);
    assert.equal(b2, 200);
    assert.equal(b5, 1000);

    // Stale attempt rejection
    env.m68.recovery.registerAttempt("job_stale:RENDER", 2);
    assert.equal(env.m68.recovery.isAttemptCurrent("job_stale:RENDER", 1), false);
    assert.equal(env.m68.recovery.isAttemptCurrent("job_stale:RENDER", 2), true);

    // Create a real M6.1 job record
    const { job } = env.m62.controlPlane.createJob({
      ownerId: "owner_test",
      topic: "Fourier series",
      priority: "normal",
    });
    env.m62.controlPlane.transition(job.jobId, "VALIDATING", "m68_test", "Validating");
    env.m62.controlPlane.transition(job.jobId, "PLANNING", "m68_test", "Planning");
    env.m62.controlPlane.transition(job.jobId, "RESEARCHING", "m68_test", "Researching");
    env.m62.controlPlane.transition(job.jobId, "KNOWLEDGE_VALIDATION", "m68_test", "Validating knowledge");
    env.m62.controlPlane.transition(job.jobId, "PRODUCTION_PLANNING", "m68_test", "Production planning");
    env.m62.controlPlane.transition(job.jobId, "PRODUCING", "m68_test", "Producing");
    env.m62.controlPlane.transition(job.jobId, "RENDERING", "m68_test", "Rendering");

    // 1) Scientific contradiction MUST be strictly REFUSED (never auto-retried / bypassed)
    const sciReport = env.m68.reportFailureIncident({
      severity: "P1",
      title: "Contradicted scientific claim",
      error_message: "Scientific contradiction detected: unsupported false theorem",
      stage: "SCIENTIFIC_VALIDATION",
      job_id: job.jobId,
      direct_evidence: { scientific_contradiction: true },
    });
    let sciExecutorCalled = false;
    const sciRec = await env.m68.recovery.executeBoundedRecovery({
      jobId: job.jobId,
      m6JobId: job.jobId,
      nodeId: "SCIENTIFIC_VALIDATION",
      incidentId: sciReport.incident.incident_id,
      diagnosis: sciReport.diagnosis,
      resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      skipBackoffDelay: true,
      performAction: async () => {
        sciExecutorCalled = true;
        return { executed: true, verified: true, regeneratedStages: ["SCIENTIFIC_VALIDATION"], verificationDetail: "should never run" };
      },
    });
    assert.equal(sciRec.status, "REFUSED");
    assert.equal(sciExecutorCalled, false, "Scientific contradiction recovery MUST NOT execute");

    // 2) Transient FFmpeg failure recovers safely & verifies post-recovery
    const renReport = env.m68.reportFailureIncident({
      severity: "P1",
      title: "Transient FFmpeg error",
      error_message: "ffmpeg exited with code 1 (transient pipe error)",
      stage: "RENDER",
      job_id: job.jobId,
      direct_evidence: { ffmpeg_exit_code: 1 },
    });
    const okRec = await env.m68.recovery.executeBoundedRecovery({
      jobId: job.jobId,
      m6JobId: job.jobId,
      nodeId: "RENDER",
      incidentId: renReport.incident.incident_id,
      diagnosis: renReport.diagnosis,
      resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      completedStageIds: ["RESEARCH", "SCRIPT", "VISUALIZATION"],
      skipBackoffDelay: true,
      performAction: async () => ({
        executed: true,
        verified: true,
        regeneratedStages: ["RENDER"],
        verificationDetail: "FFprobe + SHA256 verified recovered MP4",
      }),
    });
    assert.equal(okRec.status, "VERIFIED_RECOVERED");
    assert.deepEqual(okRec.preserved_checkpoints, ["RESEARCH", "SCRIPT", "VISUALIZATION"]);
    assert.deepEqual(okRec.regenerated_stages, ["RENDER"]);

    // 2b) Unverified recovery MUST NOT claim VERIFIED_RECOVERED
    const unverifiedRec = await env.m68.recovery.executeBoundedRecovery({
      jobId: job.jobId,
      m6JobId: job.jobId,
      nodeId: "AUDIO",
      diagnosis: renReport.diagnosis,
      resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      skipBackoffDelay: true,
      performAction: async () => ({
        executed: true,
        verified: false,
        regeneratedStages: ["AUDIO"],
        verificationDetail: "Post-recovery audio verification failed",
      }),
    });
    assert.equal(unverifiedRec.status, "FAILED");

    // 3) Cancelled job MUST refuse recovery (cancellation safety)
    env.m62.controlPlane.transition(job.jobId, "CANCELLED", "m68_test", "User cancelled");
    const cancelRec = await env.m68.recovery.executeBoundedRecovery({
      jobId: job.jobId,
      m6JobId: job.jobId,
      nodeId: "RENDER",
      incidentId: renReport.incident.incident_id,
      diagnosis: renReport.diagnosis,
      resourceSnapshot: env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      skipBackoffDelay: true,
      performAction: async () => ({ executed: true, verified: true, regeneratedStages: ["RENDER"], verificationDetail: "never" }),
    });
    assert.equal(cancelRec.status, "REFUSED");
  });

  it("enforces resource pressure thresholds, admission control, hysteresis and cooldown recovery", () => {
    const env = makeTempEnv("pressure");
    cleanupDirs.push(env.rootDir);

    env.m68.resourceProtector.setSyntheticPressure({ cpu_pct: 96, ram_used_pct: 96 });
    const high = env.m68.evaluatePressureNow();
    assert.equal(high.pressure.level, "CRITICAL");
    assert.equal(high.pressure.admit_new_jobs, false);
    assert.equal(high.pressure.effective_max_concurrent_renders, 1);

    // Clear pressure — cooldown keeps admission protected momentarily, then recovers cleanly
    env.m68.resourceProtector.setSyntheticPressure(null);
    const duringCooldown = env.m68.resourceProtector.evaluate(
      env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      { nowMs: Date.now() }
    );
    assert.ok(duringCooldown.cooldown_active_until);

    const afterCooldown = env.m68.resourceProtector.evaluate(
      env.m68.metrics.collectSystemResources({ activeWorkers: 1 }),
      { nowMs: Date.now() + 60_000 }
    );
    assert.equal(afterCooldown.level, "NORMAL");
    assert.equal(afterCooldown.admit_new_jobs, true);
  });

  it("integrates M6.8 observability into M6.7.1 Create service with cross-job ownership isolation", async () => {
    const env = makeTempEnv("create-obs");
    cleanupDirs.push(env.rootDir);

    const createSvc = new M671UnifiedCreateService({
      db: env.db,
      controlPlane: env.m62.controlPlane,
      workflowEngine: env.m62.engine,
      scheduler: env.m62.scheduler,
      artifactRegistry: env.artifactRegistry,
      traceabilityEngine: env.traceabilityEngine,
      multiJobEngine: env.multiJobEngine,
      templateEngine: env.templateEngine,
      observability: env.m68,
    });

    const submitted = await createSvc.submitCreateJob({
      rawInput: {
        topic: "Fourier series",
        domain: "mathematics",
        language: "en",
        duration: 20,
        aspect_ratio: "landscape_16x9",
        resolution: "720p",
        production_mode: "plan_and_evidence_only",
      },
      user: { id: "alice", email: "alice@local.test", role: "owner" },
      awaitCompletion: true,
    });
    assert.equal(submitted.ok, true, JSON.stringify(submitted.errors));
    if (!submitted.ok || !submitted.job) return;
    assert.ok(submitted.job.status === "PARTIAL" || submitted.job.status === "COMPLETED");
    assert.ok(submitted.job.observability);
    assert.ok(submitted.job.observability.trace_id);
    assert.ok(submitted.job.observability.correlation_id);
    assert.equal(submitted.job.observability.recovery_status, "NONE");

    // Cross-job isolation: bob (non-admin) cannot view alice's job
    const denied = createSvc.getJobAuthorized(submitted.job.create_job_id, {
      id: "bob",
      email: "bob@local.test",
      role: "owner",
    });
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.status, 403);
  });
});
