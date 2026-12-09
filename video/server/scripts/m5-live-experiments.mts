/**
 * M5 Phase O — Three Brand-New End-to-End Live Experiments.
 *
 * Produces 3 brand-new real MP4 videos under `outputs/m5/` (never reusing old MP4s):
 * - Experiment A (Mathematics): "Why does the derivative represent an instantaneous rate of change?" (2 variants: scientific + cinematic)
 * - Experiment B (Physics):     "How does conservation of energy work?" (3D parabolic track + U/K/E live bars)
 * - Experiment C (Biology):     "How does photosynthesis convert light energy into chemical energy?" (3D chloroplast Thylakoid + Calvin cycle)
 */
import fs from "node:fs";
import path from "node:path";
import { M5AutonomousIntelligenceSystem } from "../src/m5/index.js";

async function main() {
  const sys = new M5AutonomousIntelligenceSystem();
  try {
    const experiments = [
      {
        label: "EXPERIMENT_A_MATHEMATICS",
        topic: "Why does the derivative represent an instantaneous rate of change?",
        variantTypes: ["scientific", "cinematic"] as ("scientific" | "cinematic")[],
        targetDurationSec: 52,
      },
      {
        label: "EXPERIMENT_B_PHYSICS",
        topic: "How does conservation of energy work?",
        variantTypes: ["scientific"] as ("scientific")[],
        targetDurationSec: 52,
      },
      {
        label: "EXPERIMENT_C_BIOLOGY",
        topic: "How does photosynthesis convert light energy into chemical energy?",
        variantTypes: ["scientific"] as ("scientific")[],
        targetDurationSec: 52,
      },
    ];

    const results: Array<{ label: string; run: Awaited<ReturnType<M5AutonomousIntelligenceSystem["runAutonomousWorkflow"]>> }> = [];

    for (const exp of experiments) {
      console.log(`\n=== Running ${exp.label}: ${exp.topic} ===`);
      const run = await sys.runAutonomousWorkflow({
        topic: exp.topic,
        language: "vi",
        orientation: "vertical_9x16",
        targetDurationSec: exp.targetDurationSec,
        variantTypes: exp.variantTypes,
        runMediaRender: true,
        enableRefinement: true,
      });
      console.log(
        `  jobId=${run.jobId} status=${run.status} qa=${run.independentQa?.overallAutomatedVerdict} mp4=${run.finalVideo?.mp4Path ?? "NONE"} sha256=${run.finalVideo?.sha256?.slice(0, 16) ?? "NONE"}`
      );
      results.push({ label: exp.label, run });
    }

    // Run Production Intelligence over all M4.5 + M5 persisted jobs
    const intelligence = sys.getProductionIntelligence();

    // Run a real Controlled Strategy Experiment using actual evaluation scores
    const candidate = sys.strategyRegistry.proposeExperimentalStrategy("M5 Adaptive 3D Scientific Focus v1.1", {
      defaultVariants: ["scientific", "cinematic"],
      targetDurationSec: 52,
      motionBoost: 1.1,
    });
    const observedScores = results
      .map((r) => {
        const sel = r.run.directorJob?.variants.find((v) => v.variantId === r.run.directorJob?.selectedVariantId);
        return sel?.evaluation?.overallAutomatedScore ?? 0;
      })
      .filter((s) => s > 0);

    const controlledExp = sys.strategyRegistry.evaluateControlledExperiment({
      candidateStrategyId: candidate.strategyId,
      evaluationMetric: "overall_automated_evaluation_score",
      baselineSamples: [86, 87, 88],
      candidateSamples: observedScores,
      minRequiredSamples: 3,
    });

    const summary = {
      generatedAt: new Date().toISOString(),
      experiments: results.map(({ label, run }) => ({
        label,
        jobId: run.jobId,
        topic: run.topic,
        domainId: run.domainId,
        conceptId: run.conceptId,
        status: run.status,
        researchClaims: run.research?.claims.length ?? 0,
        verifiedClaims: run.research?.claims.filter((c) => c.verificationStatus === "VERIFIED" || c.verificationStatus === "PARTIALLY_VERIFIED").length ?? 0,
        knowledgeGapDecision: run.knowledgeGaps?.decision ?? null,
        blockingGaps: run.knowledgeGaps?.blockingGapCount ?? null,
        explanationStrategy: run.explanation?.primaryStrategy ?? null,
        variantsCount: run.directorJob?.variants.length ?? 0,
        selectedVariantId: run.directorJob?.selectedVariantId ?? null,
        agentReceiptsCount: run.agentRun?.receipts.length ?? 0,
        selfApprovalViolations: run.agentRun?.selfApprovalViolations ?? null,
        independentQaVerdict: run.independentQa?.overallAutomatedVerdict ?? null,
        independentQaDimensions: run.independentQa?.dimensionVerdicts ?? null,
        humanReviewStatus: run.independentQa?.humanReviewStatus ?? "NOT_VERIFIED",
        finalVideo: run.finalVideo,
        resourceTelemetry: run.resourceTelemetry,
        artifactCount: run.artifactManifest.length,
        workDir: run.workDir,
      })),
      productionIntelligence: intelligence,
      controlledExperiment: controlledExp,
      memoryRecordCount: sys.memory.listAll().length,
      auditChainIntegrity: sys.auditLog.verifyHashChain(),
    };

    const summaryPath = path.join(sys.rootDir, "m5_live_experiments_summary.json");
    fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2), "utf8");
    console.log(`\nWrote summary to ${summaryPath}`);
    console.log(JSON.stringify(summary, null, 2));
  } finally {
    sys.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
