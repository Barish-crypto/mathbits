/**
 * M6.2 Phase O — Live Workflow Experiments.
 *
 * Runs:
 * 1. EXPERIMENT A: Mathematics — Fourier series (wf-tpl-mathematics-v1, real MP4)
 * 2. EXPERIMENT B: Physics — Electromagnetic induction (wf-tpl-physics-v1, real MP4)
 * 3. EXPERIMENT C: Computer science — How a neural network learns (wf-tpl-computer-science-v1, real MP4)
 * 4. CONTROLLED TRANSIENT FAILURE + BOUNDED RETRY TEST (isolated test job)
 * 5. CONTROLLED RESUME TEST (isolated test job paused after research_plan, then resumed)
 * 6. CONTROLLED CANCELLATION + LATE WORKER RACE TEST (isolated test job)
 *
 * All outputs are fresh (zero reused old MP4s).
 */
import fs from "node:fs";
import path from "node:path";
import {
  createM62WorkflowRuntime,
  getM62WorkflowTemplate,
  WorkflowExecutionError,
} from "../src/m62/index.js";

async function main() {
  const m62Root = path.resolve(process.cwd(), "outputs", "m62_live");
  fs.rmSync(m62Root, { recursive: true, force: true });
  const rt = createM62WorkflowRuntime({ m6RootDir: m62Root });

  const experiments = [
    {
      label: "EXPERIMENT_A_MATH_FOURIER",
      templateId: "wf-tpl-mathematics-v1",
      topic: "Mathematics — Fourier series",
    },
    {
      label: "EXPERIMENT_B_PHYSICS_EM_INDUCTION",
      templateId: "wf-tpl-physics-v1",
      topic: "Physics — Electromagnetic induction",
    },
    {
      label: "EXPERIMENT_C_CS_NEURAL_LEARNING",
      templateId: "wf-tpl-computer-science-v1",
      topic: "Computer science — How a neural network learns",
    },
  ];

  console.log("=== M6.2 Phase O: Running 3 Live Workflow Experiments (A, B, C) ===");
  const t0 = Date.now();

  const liveResults = [];
  for (const exp of experiments) {
    const tpl = getM62WorkflowTemplate(exp.templateId)!;
    const validation = rt.engine.validate(tpl.definition);
    if (!validation.valid) {
      throw new Error(`Template ${exp.templateId} failed DAG validation`);
    }

    const { job } = rt.controlPlane.createJob(
      {
        topic: exp.topic,
        ownerId: "m62-live-runner",
        language: "vi",
        orientation: "vertical_9x16",
        targetDurationSec: 52,
        priority: "high",
      },
      tpl.workflow_version
    );

    console.log(`\n-> Starting ${exp.label} (${job.jobId}) with template ${tpl.template_id}@${tpl.workflow_version}...`);
    const exec = await rt.engine.startWorkflow({
      definition: tpl.definition,
      jobId: job.jobId,
      ownerId: "m62-live-runner",
      inputs: {
        topic: exp.topic,
        language: "vi",
        orientation: "vertical_9x16",
        targetDurationSec: 52,
        runMediaRender: true,
        enableRefinement: true,
      },
    });

    const finalJob = rt.controlPlane.getJob(job.jobId)!;
    const events = rt.engine.store.listEvents(exec.execution_id);
    const checkpoints = rt.engine.store.listCheckpoints(exec.execution_id);

    liveResults.push({
      label: exp.label,
      templateId: tpl.template_id,
      workflowVersion: tpl.workflow_version,
      dagValid: validation.valid,
      parallelWaves: validation.parallel_waves,
      jobId: job.jobId,
      m61JobStatus: finalJob.status,
      executionId: exec.execution_id,
      workflowStatus: exec.status,
      effectiveExecutionMode: exec.effective_execution_mode,
      durationMs: exec.duration_ms,
      parallelBranchVerified:
        exec.node_states.research_collection?.status === "SUCCEEDED" &&
        exec.node_states.domain_analysis?.status === "SUCCEEDED",
      nodeStatuses: Object.fromEntries(Object.entries(exec.node_states).map(([k, v]) => [k, v.status])),
      artifactCount: exec.artifact_ids.length,
      checkpointCount: checkpoints.length,
      eventCount: events.length,
      qaVerdict: exec.context_outputs.independent_qa?.qa_verdict ?? null,
      humanReviewStatus: exec.context_outputs.independent_qa?.human_review_status ?? "NOT_VERIFIED",
      finalVideo: finalJob.finalVideo,
      error: exec.error_message,
    });
  }

  // ── Controlled Test 1: Safe Test-Only Transient Failure + Bounded Retry ────
  console.log("\n-> Running Controlled Transient Failure + Bounded Retry Test...");
  const retryRoot = path.join(m62Root, "isolated_tests");
  const testRt = createM62WorkflowRuntime({ m6RootDir: retryRoot });
  const mathTpl = getM62WorkflowTemplate("wf-tpl-mathematics-v1")!;
  const { job: retryJob } = testRt.controlPlane.createJob({ topic: "Mathematics — Fourier series", ownerId: "m62-test" }, "1.0.0");
  let injectedFailures = 0;
  const retryExec = await testRt.engine.startWorkflow({
    definition: mathTpl.definition,
    jobId: retryJob.jobId,
    ownerId: "m62-test",
    inputs: { topic: retryJob.topic, runMediaRender: false, enableRefinement: false },
    overrideHandlers: {
      research_plan: async () => {
        injectedFailures++;
        if (injectedFailures === 1) {
          throw new WorkflowExecutionError("Injected test-only transient timeout", "TRANSIENT");
        }
        return { output: { research_questions: ["Recovered after transient retry"] } };
      },
    },
  });
  const retryEvents = testRt.engine.store.listEvents(retryExec.execution_id);

  // ── Controlled Test 2: Pause & Artifact-Verified Resume ────────────────────
  console.log("-> Running Controlled Pause & Resume Verification Test...");
  const { job: resumeJob } = testRt.controlPlane.createJob({ topic: "Physics — Electromagnetic induction", ownerId: "m62-test" }, "1.0.0");
  const physTpl = getM62WorkflowTemplate("wf-tpl-physics-v1")!;
  const pausedExec = await testRt.engine.startWorkflow({
    definition: physTpl.definition,
    jobId: resumeJob.jobId,
    ownerId: "m62-test",
    inputs: { topic: resumeJob.topic, runMediaRender: false, enableRefinement: false },
    stopAfterNodeId: "research_plan",
  });
  const resumedExec = await testRt.engine.resumeExecution({ executionId: pausedExec.execution_id });

  // ── Controlled Test 3: Cancellation + Late Worker Guard ────────────────────
  console.log("-> Running Controlled Cancellation + Late Worker Race Test...");
  const { job: cancelJob } = testRt.controlPlane.createJob({ topic: "Computer science — How a neural network learns", ownerId: "m62-test" }, "1.0.0");
  const csTpl = getM62WorkflowTemplate("wf-tpl-computer-science-v1")!;
  let releaseWorker!: () => void;
  let signalStarted!: () => void;
  const startedWait = new Promise<void>((r) => { signalStarted = r; });

  const runningCancel = testRt.engine.startWorkflow({
    definition: csTpl.definition,
    jobId: cancelJob.jobId,
    ownerId: "m62-test",
    inputs: { topic: cancelJob.topic, runMediaRender: false, enableRefinement: false },
    overrideHandlers: {
      research_plan: async () => {
        signalStarted();
        await new Promise<void>((r) => { releaseWorker = r; });
        return { output: { research_questions: ["Late result after cancel"] } };
      },
    },
  });
  await startedWait;
  const cancelExecId = testRt.engine.store.listExecutions({ jobId: cancelJob.jobId })[0]!.execution_id;
  const cancelReq = testRt.engine.cancelExecution(cancelExecId, "Controlled M6.2 cancellation experiment");
  releaseWorker();
  const [cancelledRes] = await Promise.all([cancelReq, runningCancel]);
  const cancelEvents = testRt.engine.store.listEvents(cancelExecId);

  const summary = {
    generatedAt: new Date().toISOString(),
    totalWallMs: Date.now() - t0,
    liveExperiments: liveResults,
    controlledTests: {
      transientRetryTest: {
        jobId: retryJob.jobId,
        executionId: retryExec.execution_id,
        status: retryExec.status,
        researchPlanAttempts: retryExec.node_states.research_plan?.attempts.length ?? 0,
        retryEventLogged: retryEvents.some((e) => e.event_type === "NODE_RETRYING"),
      },
      resumeTest: {
        jobId: resumeJob.jobId,
        executionId: pausedExec.execution_id,
        pausedStatus: pausedExec.status,
        resumedStatus: resumedExec.status,
        resumedTopicUnderstandingAttempts: resumedExec.node_states.topic_understanding?.attempts.length ?? 0,
      },
      cancellationRaceTest: {
        jobId: cancelJob.jobId,
        executionId: cancelExecId,
        finalWorkflowStatus: cancelledRes.status,
        m61JobStatus: testRt.controlPlane.getJob(cancelJob.jobId)?.status ?? null,
        lateResultIgnoredOrCancelled:
          cancelledRes.status === "CANCELLED" &&
          cancelEvents.some((e) => e.event_type === "WORKFLOW_CANCELLED"),
      },
    },
  };

  const outPath = path.join(m62Root, "m62_live_experiments_summary.json");
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`\nWrote M6.2 live experiment summary to ${outPath}`);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
