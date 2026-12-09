/**
 * M6 Phase N — Live Multi-Job Autonomous Experiments.
 *
 * Submits THREE brand-new video production jobs concurrently through the M6 OS
 * with bounded scheduling (`maxConcurrentJobs: 3`, `maxConcurrentRenders: 2`)
 * so Jobs A & B render concurrently while Job C demonstrates bounded queueing
 * and fair scheduling without exhausting CPU/RAM:
 *
 * - JOB A: Mathematics — Fourier series (priority: high)
 * - JOB B: Physics — Electromagnetic induction (priority: normal)
 * - JOB C: Computer science — How a neural network learns (priority: low)
 */
import fs from "node:fs";
import path from "node:path";
import { M6KnowledgeToVideoOS } from "../src/m6/index.js";

async function main() {
  const osInst = new M6KnowledgeToVideoOS({
    schedulerConfig: {
      maxConcurrentJobs: 3,
      maxConcurrentRenders: 2,
      maxQueueDepth: 8,
      minFreeRamMb: 256,
    },
  });

  console.log("=== M6 Phase N: Submitting 3 concurrent jobs through bounded Resource Scheduler ===");
  const t0 = Date.now();

  const outcomes = await osInst.runMultiJobBatch([
    {
      topic: "Mathematics — Fourier series",
      ownerId: "m6-experiment-runner",
      priority: "high",
      language: "vi",
      orientation: "vertical_9x16",
      targetDurationSec: 52,
      runMediaRender: true,
      enableRefinement: true,
    },
    {
      topic: "Physics — Electromagnetic induction",
      ownerId: "m6-experiment-runner",
      priority: "normal",
      language: "vi",
      orientation: "vertical_9x16",
      targetDurationSec: 52,
      runMediaRender: true,
      enableRefinement: true,
    },
    {
      topic: "Computer science — How a neural network learns",
      ownerId: "m6-experiment-runner",
      priority: "low",
      language: "vi",
      orientation: "vertical_9x16",
      targetDurationSec: 52,
      runMediaRender: true,
      enableRefinement: true,
    },
  ]);

  const totalBatchWallMs = Date.now() - t0;

  // Verify recovery sweep reports zero leaked locks / zero interrupted jobs
  const sweep = osInst.recovery.runRecoverySweep();
  const diagnostics = osInst.getDiagnostics();

  // Verify strict isolation: distinct workDirs, tempDirs, MP4 paths, and SHA256 hashes
  const workDirs = new Set(outcomes.map((o) => o.job.workDir));
  const mp4Paths = new Set(outcomes.map((o) => o.job.finalVideo?.mp4Path).filter(Boolean));
  const sha256s = new Set(outcomes.map((o) => o.job.finalVideo?.sha256).filter(Boolean));

  const summary = {
    generatedAt: new Date().toISOString(),
    totalBatchWallMs,
    isolationVerified: {
      distinctWorkDirs: workDirs.size === 3,
      distinctMp4Paths: mp4Paths.size === 3,
      distinctSha256s: sha256s.size === 3,
    },
    recoverySweepAfterBatch: sweep,
    jobs: outcomes.map((o, idx) => ({
      label: ["JOB_A_MATH_FOURIER", "JOB_B_PHYSICS_EM_INDUCTION", "JOB_C_CS_NEURAL_LEARNING"][idx],
      jobId: o.job.jobId,
      topic: o.job.topic,
      priority: o.job.priority,
      status: o.job.status,
      domainId: o.job.domainId,
      conceptId: o.job.conceptId,
      templateId: o.job.templateId,
      workDir: o.job.workDir,
      queueWaitMs: o.job.queueWaitMs,
      executionDurationMs: o.job.executionDurationMs,
      artifactCount: o.job.artifactIds.length,
      artifactsIntegrityOk: osInst.artifacts.verifyJobArtifacts(o.job.jobId).ok,
      traceability: o.traceability
        ? {
            traceabilityId: o.traceability.traceabilityId,
            allScenesGrounded: o.traceability.allScenesGrounded,
            flaggedSceneCount: o.traceability.flaggedSceneCount,
            sceneCount: o.traceability.scenes.length,
          }
        : null,
      independentQaVerdict: o.job.independentQaVerdict,
      humanReviewStatus: o.job.humanReviewStatus,
      finalVideo: o.job.finalVideo,
      error: o.job.error,
    })),
    diagnostics,
  };

  const outPath = path.join(osInst.rootDir, "m6_live_multijob_summary.json");
  fs.writeFileSync(outPath, JSON.stringify(summary, null, 2), "utf8");
  console.log(`\nWrote M6 live multi-job summary to ${outPath}`);
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
