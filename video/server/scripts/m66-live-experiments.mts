/**
 * M6.6 Phase O — Isolated Live Multi-Job Experiments (A, B, C, D, E).
 *
 * Runs bounded, real local multi-job experiments under `outputs/m66_live/`:
 * - Experiment A: Two independent real MP4 video jobs (Fourier series + Photosynthesis)
 * - Experiment B: Three-job batch (Electromagnetic induction, Neural networks, Molecular bonding)
 * - Experiment C: Failure isolation with test-only injected worker crash
 * - Experiment D: Mid-flight cancellation + late worker result rejection + allocation reconciliation
 * - Experiment E: Duplicate submission idempotency (same idempotency key -> 1 execution)
 *
 * Never reuses old MP4 files. Never overwhelms host CPU/RAM. No paid APIs.
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { M6KnowledgeToVideoOS } from "../src/m6/os.js";
import { UniversalArtifactRegistry } from "../src/m64/registry.js";
import { UniversalKnowledgeTraceabilityEngine } from "../src/m65/traceabilityEngine.js";
import { MultiJobAutonomousEngine } from "../src/m66/multiJobEngine.js";

async function main() {
  const tStart = Date.now();
  const liveRoot = path.resolve(process.cwd(), "outputs", "m66_live");
  fs.rmSync(liveRoot, { recursive: true, force: true });
  fs.mkdirSync(liveRoot, { recursive: true });

  const dbPath = path.join(liveRoot, "m66_live.sqlite");
  const db = new DatabaseSync(dbPath);
  const m6Os = new M6KnowledgeToVideoOS({
    rootDir: path.join(liveRoot, "m6_os"),
    schedulerConfig: { maxConcurrentJobs: 4, maxConcurrentRenders: 1, minFreeRamMb: 128 },
  });
  const m64 = new UniversalArtifactRegistry({
    db,
    storageRootDir: path.join(liveRoot, "m64_cas"),
    allowedProjectRootDir: liveRoot,
    scheduler: m6Os.scheduler,
  });
  const m65 = new UniversalKnowledgeTraceabilityEngine({
    db,
    artifactRegistry: m64,
  });
  const m66 = new MultiJobAutonomousEngine({
    db,
    controlPlane: m6Os.controlPlane,
    artifactRegistry: m64,
    traceabilityEngine: m65,
    concurrencyLimits: {
      active_jobs: 2,
      render_workers: 1,
      cpu_workers: 4,
    },
  });

  // ── EXPERIMENT A: TWO REAL MP4 JOBS (Mathematics + Biology) ───────────────
  const sessA = m66.createSession({
    name: "Experiment A — Two Real Jobs",
    owner_id: "m66-live",
    policy: { max_active_jobs: 2, priority_policy: "FAIR_SHARE", failure_isolation_policy: "CONTINUE_OTHER_JOBS" },
  });
  const expAJob1 = m66.submitJob({
    session_id: sessA.session_id,
    topic: "Mathematics — Fourier series",
    language: "en",
    priority: "high",
    run_media_render: true,
    owner_id: "m66-live",
    idempotency_key: "m66-live-expA-fourier",
  }).context;
  const expAJob2 = m66.submitJob({
    session_id: sessA.session_id,
    topic: "Biology — Photosynthesis",
    language: "en",
    priority: "normal",
    run_media_render: true,
    owner_id: "m66-live",
    idempotency_key: "m66-live-expA-photo",
  }).context;

  const expAResults: Record<string, unknown> = {};
  await m66.executePendingJobs(
    async ({ context, engine }) => {
      const nodeAtt = engine.startNodeAttempt({
        job_id: context.job_id,
        node_id: "m6_produce_video",
        attempt_number: context.current_attempt,
        worker_id: "live-cpu-worker",
      });
      const outcome = await m6Os.submitAndRunJob({
        topic: context.topic,
        language: "en",
        orientation: "vertical_9x16",
        targetDurationSec: 52,
        priority: context.priority,
        ownerId: context.owner_id,
        runMediaRender: true,
        enableRefinement: false,
      });
      let mp4Art = null;
      if (outcome.job.finalVideo && fs.existsSync(outcome.job.finalVideo.mp4Path)) {
        mp4Art = m64.registerArtifact({
          type: "FINAL_VIDEO",
          name: `${context.job_id}-final.mp4`,
          job_id: context.job_id,
          owner_id: context.owner_id,
          producer: "m66_live_experiment_a",
          existing_file_path: outcome.job.finalVideo.mp4Path,
          probe_media: true,
        });
      }
      engine.submitNodeAttemptResult({
        attempt_id: nodeAtt.attempt_id,
        job_id: context.job_id,
        node_id: "m6_produce_video",
        attempt_number: context.current_attempt,
        result_payload: { m6JobId: outcome.job.jobId, mp4ArtifactId: mp4Art?.id ?? null },
      });
      expAResults[context.job_id] = {
        m66JobId: context.job_id,
        m6OsJobId: outcome.job.jobId,
        topic: context.topic,
        m6Status: outcome.job.status,
        independentQaVerdict: outcome.job.independentQaVerdict,
        artifactNamespace: context.artifact_namespace,
        mp4ArtifactId: mp4Art?.id ?? null,
        mp4Path: outcome.job.finalVideo?.mp4Path ?? null,
        mp4Sha256: mp4Art?.content_hash ?? outcome.job.finalVideo?.sha256 ?? null,
        mp4SizeBytes: mp4Art?.size_bytes ?? outcome.job.finalVideo?.sizeBytes ?? 0,
        mp4Media: mp4Art?.media_metadata ?? null,
        nodeAttemptId: nodeAtt.attempt_id,
      };
      return {
        status: outcome.job.status === "COMPLETED" ? "COMPLETED" : "FAILED",
        workflow_execution_id: `wf-${outcome.job.jobId}`,
        measured_cpu_ms: outcome.job.executionDurationMs,
        measured_peak_ram_mb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      };
    },
    { sessionId: sessA.session_id, maxConcurrency: 2, policy: "FAIR_SHARE" }
  );

  // ── EXPERIMENT B: THREE-JOB BATCH (Physics + CS + Chemistry) ──────────────
  const batchB = m66.submitBatch({
    name: "Experiment B — 3-Job STEM Batch",
    owner_id: "m66-live",
    scheduling_policy: "FAIR_SHARE",
    concurrency_limit: 2,
    failure_policy: "CONTINUE_OTHER_JOBS",
    jobs: [
      { topic: "Physics — Electromagnetic induction", priority: "high", idempotency_key: "m66-live-expB-phys" },
      { topic: "Computer science — Neural networks", priority: "normal", idempotency_key: "m66-live-expB-cs" },
      { topic: "Chemistry — Molecular bonding", priority: "normal", idempotency_key: "m66-live-expB-chem" },
    ],
  });

  const expBResults: Record<string, unknown> = {};
  await m66.executePendingJobs(
    async ({ context, engine }) => {
      const nodeAtt = engine.startNodeAttempt({
        job_id: context.job_id,
        node_id: "m6_plan_and_validate",
        attempt_number: context.current_attempt,
        worker_id: "live-batch-worker",
      });
      const outcome = await m6Os.submitAndRunJob({
        topic: context.topic,
        language: "en",
        priority: context.priority,
        ownerId: context.owner_id,
        runMediaRender: false,
        enableRefinement: false,
      });
      const planArt = m64.registerArtifact({
        type: "EXPLANATION_PLAN",
        name: `${context.job_id}-plan.json`,
        job_id: context.job_id,
        owner_id: context.owner_id,
        producer: "m66_live_experiment_b",
        content: { topic: context.topic, m6JobId: outcome.job.jobId, status: outcome.job.status },
      });
      engine.submitNodeAttemptResult({
        attempt_id: nodeAtt.attempt_id,
        job_id: context.job_id,
        node_id: "m6_plan_and_validate",
        attempt_number: context.current_attempt,
        result_payload: { artifactId: planArt.id },
      });
      expBResults[context.job_id] = {
        m66JobId: context.job_id,
        m6OsJobId: outcome.job.jobId,
        topic: context.topic,
        m6Status: outcome.job.status,
        artifactId: planArt.id,
        artifactSha256: planArt.content_hash,
        nodeAttemptId: nodeAtt.attempt_id,
      };
      return {
        status: outcome.job.status === "COMPLETED" ? "COMPLETED" : "PARTIAL",
        workflow_execution_id: `wf-${outcome.job.jobId}`,
        measured_cpu_ms: outcome.job.executionDurationMs,
        measured_peak_ram_mb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      };
    },
    { batchId: batchB.batch_id, maxConcurrency: 2, policy: "FAIR_SHARE" }
  );

  // ── EXPERIMENT C: FAILURE ISOLATION (Injected Crash in Job 1, Job 2 Continues)
  const sessC = m66.createSession({
    name: "Experiment C — Failure Isolation",
    owner_id: "m66-live",
    policy: { failure_isolation_policy: "CONTINUE_OTHER_JOBS", max_active_jobs: 2 },
  });
  const expCFail = m66.submitJob({
    session_id: sessC.session_id,
    topic: "Failure isolation test — injected crash",
    owner_id: "m66-live",
  }).context;
  const expCOk = m66.submitJob({
    session_id: sessC.session_id,
    topic: "Failure isolation test — healthy sibling",
    owner_id: "m66-live",
  }).context;

  await m66.executePendingJobs(
    async ({ context }) => {
      if (context.job_id === expCFail.job_id) {
        throw new Error("RESEARCH_WORKER_CRASH: test-only injected worker crash");
      }
      await new Promise((r) => setTimeout(r, 40));
      return { status: "COMPLETED", workflow_execution_id: `wf-${context.job_id}`, measured_cpu_ms: 40 };
    },
    { sessionId: sessC.session_id, maxConcurrency: 2 }
  );

  // ── EXPERIMENT D: CANCELLATION & LATE RESULT REJECTION ────────────────────
  const sessD = m66.createSession({
    name: "Experiment D — Isolated Cancellation",
    owner_id: "m66-live",
    policy: { failure_isolation_policy: "CONTINUE_OTHER_JOBS", max_active_jobs: 2 },
  });
  const expDCancel = m66.submitJob({
    session_id: sessD.session_id,
    topic: "Cancellation target job",
    owner_id: "m66-live",
  }).context;
  const expDSurvive = m66.submitJob({
    session_id: sessD.session_id,
    topic: "Unaffected active sibling job",
    owner_id: "m66-live",
  }).context;

  let lateResultOutcome: unknown = null;
  await m66.executePendingJobs(
    async ({ context, engine }) => {
      const att = engine.startNodeAttempt({
        job_id: context.job_id,
        node_id: "long_step",
        attempt_number: context.current_attempt,
        worker_id: "cancel-test-worker",
      });
      if (context.job_id === expDCancel.job_id) {
        await new Promise((r) => setTimeout(r, 30));
        engine.cancelJob(context.job_id, "m66-live-cancel-test");
        await new Promise((r) => setTimeout(r, 30));
        // Simulate stale worker trying to report completion after cancellation
        lateResultOutcome = engine.submitNodeAttemptResult({
          attempt_id: att.attempt_id,
          job_id: context.job_id,
          node_id: "long_step",
          attempt_number: context.current_attempt,
          result_payload: { late: true },
        });
        return { status: "COMPLETED", workflow_execution_id: `wf-${context.job_id}` };
      }
      await new Promise((r) => setTimeout(r, 80));
      engine.submitNodeAttemptResult({
        attempt_id: att.attempt_id,
        job_id: context.job_id,
        node_id: "long_step",
        attempt_number: context.current_attempt,
        result_payload: { ok: true },
      });
      return { status: "COMPLETED", workflow_execution_id: `wf-${context.job_id}`, measured_cpu_ms: 80 };
    },
    { sessionId: sessD.session_id, maxConcurrency: 2 }
  );

  // ── EXPERIMENT E: DUPLICATE SUBMISSION IDEMPOTENCY ────────────────────────
  const expEFirst = m66.submitJob({
    topic: "Idempotency verification topic",
    owner_id: "m66-live",
    idempotency_key: "m66-live-expE-unique-key",
  });
  const expESecond = m66.submitJob({
    topic: "Idempotency verification topic",
    owner_id: "m66-live",
    idempotency_key: "m66-live-expE-unique-key",
  });

  const summary = {
    generatedAt: new Date().toISOString(),
    totalDurationMs: Date.now() - tStart,
    liveRoot,
    experiments: {
      EXPERIMENT_A_TWO_REAL_JOBS: {
        sessionId: sessA.session_id,
        sessionStatus: m66.getSession(sessA.session_id)!.session_status,
        jobs: [expAResults[expAJob1.job_id], expAResults[expAJob2.job_id]],
        allocationsReleased: [expAJob1.job_id, expAJob2.job_id].every((id) =>
          m66.listAllocations(id).every((a) => a.status === "RELEASED")
        ),
      },
      EXPERIMENT_B_THREE_JOB_BATCH: {
        batchId: batchB.batch_id,
        batchStatus: m66.getBatch(batchB.batch_id)!.batch_status,
        acceptedCount: batchB.accepted_count,
        concurrencyLimit: batchB.concurrency_limit,
        schedulingPolicy: batchB.scheduling_policy,
        jobs: Object.values(expBResults),
        schedulerDecisions: m66.listSchedulerDecisions(undefined, 20).filter((d) =>
          batchB.items.some((it) => it.job_id === d.job_id)
        ),
      },
      EXPERIMENT_C_FAILURE_ISOLATION: {
        sessionId: sessC.session_id,
        sessionStatus: m66.getSession(sessC.session_id)!.session_status,
        failedJob: {
          jobId: expCFail.job_id,
          state: m66.getJobContext(expCFail.job_id)!.execution_state,
          category: m66.getJobContext(expCFail.job_id)!.last_failure_category,
          allocationsReleased: m66.listAllocations(expCFail.job_id).every((a) => a.status === "RELEASED"),
        },
        healthySibling: {
          jobId: expCOk.job_id,
          state: m66.getJobContext(expCOk.job_id)!.execution_state,
        },
        failureRecords: m66.listFailureRecords(expCFail.job_id),
      },
      EXPERIMENT_D_CANCELLATION: {
        sessionId: sessD.session_id,
        cancelledJob: {
          jobId: expDCancel.job_id,
          state: m66.getJobContext(expDCancel.job_id)!.execution_state,
          allocationsReleased: m66.listAllocations(expDCancel.job_id).every((a) => a.status === "RELEASED"),
        },
        survivingSibling: {
          jobId: expDSurvive.job_id,
          state: m66.getJobContext(expDSurvive.job_id)!.execution_state,
        },
        lateResultOutcome,
      },
      EXPERIMENT_E_DUPLICATE_IDEMPOTENCY: {
        idempotencyKey: "m66-live-expE-unique-key",
        firstJobId: expEFirst.context.job_id,
        firstDeduplicated: expEFirst.deduplicated,
        secondJobId: expESecond.context.job_id,
        secondDeduplicated: expESecond.deduplicated,
        singleExecutionGuaranteed:
          expEFirst.context.job_id === expESecond.context.job_id && !expEFirst.deduplicated && expESecond.deduplicated,
      },
    },
    observability: m66.getObservabilitySnapshot(),
  };

  const outFile = path.join(liveRoot, "m66_live_experiments_summary.json");
  fs.writeFileSync(outFile, JSON.stringify(summary, null, 2), "utf8");
  console.log(JSON.stringify(summary, null, 2));
  db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
