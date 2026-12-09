/**
 * M4.5 Phase N — Three Live End-to-End Autonomous Production Experiments.
 *
 * Experiment A (Math):    "Understanding derivatives geometrically"  [scientific vs cinematic]
 * Experiment B (Physics): "Einstein's spacetime curvature"           [scientific vs documentary]
 * Experiment C (Biology): "How a cell produces proteins"             [scientific vs conceptual]
 *
 * Produces real 1080x1920 @ 30fps AAC 48kHz Vietnamese MP4s (52s) via M4.5 -> M4.3 -> M4.4,
 * runs 6-dimension evaluation, bounded refinement, multi-variant comparison, FFprobe/FFmpeg QC,
 * SHA256 verification, and persists all jobs under outputs/m45/ for live dashboard inspection.
 */
import fs from "node:fs";
import path from "node:path";
import { M45AIDirector } from "../src/m45/index.js";
import type { M45VariantType } from "../src/m45/types.js";

const EXPERIMENTS: Array<{
  id: string;
  label: string;
  topic: string;
  variants: M45VariantType[];
}> = [
  {
    id: "EXP_A_MATH",
    label: "Experiment A — Mathematics",
    topic: "Understanding derivatives geometrically",
    variants: ["scientific", "cinematic"],
  },
  {
    id: "EXP_B_PHYSICS",
    label: "Experiment B — Physics",
    topic: "Einstein's spacetime curvature",
    variants: ["scientific", "documentary"],
  },
  {
    id: "EXP_C_BIOLOGY",
    label: "Experiment C — Biology",
    topic: "How a cell produces proteins",
    variants: ["scientific", "conceptual"],
  },
];

async function main() {
  const director = new M45AIDirector();
  const summary: Array<Record<string, unknown>> = [];

  try {
    for (const exp of EXPERIMENTS) {
      console.log(`\n=======================================================`);
      console.log(`[M4.5 LIVE] Starting ${exp.label}: "${exp.topic}"`);
      console.log(`Variants: ${exp.variants.join(" vs ")}`);
      console.log(`=======================================================`);

      const t0 = Date.now();
      let job = await director.runProduction({
        topic: exp.topic,
        language: "vi",
        orientation: "vertical_9x16",
        targetDurationSec: 52,
        variantTypes: exp.variants,
        enableRefinement: true,
        runMediaRender: true,
        budget: {
          maxVariants: 2,
          maxRefinementIterations: 1,
          maxTotalRenderMs: 360_000,
        },
      });

      // Ensure at least one real bounded refinement pass is executed & compared
      // (if autonomous loop stopped at 0 iterations because pass 1 had 0 warnings,
      // run 1 explicit refinement pass on the second variant so we have real before/after MP4 evidence)
      const anyRefined = job.variants.some((v) => (v.refinement?.iterationsRun ?? 0) > 0);
      if (!anyRefined && job.variants.length > 0) {
        const targetVar = job.variants[job.variants.length - 1]!;
        console.log(`[M4.5 LIVE] Pass 1 clean on all variants; running 1 explicit bounded refinement verification pass on ${targetVar.variantId}...`);
        const updated = await director.triggerVariantRefinement(job.directorJobId, targetVar.variantId);
        if (updated) job = updated;
      }

      const elapsedMs = Date.now() - t0;
      const expSummary = {
        experiment: exp.id,
        label: exp.label,
        topic: exp.topic,
        directorJobId: job.directorJobId,
        status: job.status,
        domainId: job.domainId,
        conceptId: job.conceptId,
        elapsedMs,
        selectedVariantId: job.selectedVariantId,
        recommendedVariantType: job.comparison?.recommendedVariantType ?? null,
        comparisonRationale: job.comparison?.rationale ?? null,
        resourceUsage: job.resourceUsage,
        variants: job.variants.map((v) => ({
          variantId: v.variantId,
          variantType: v.variantType,
          m43JobId: v.m43JobId,
          narrativeStructure: v.config.narrativeStructure,
          visualMethod: v.visualStrategy.primaryMethod,
          uses3D: v.visualStrategy.uses3D,
          mp4Path: v.finalVideo?.mp4Path ?? null,
          sha256: v.finalVideo?.sha256 ?? null,
          sizeBytes: v.finalVideo?.sizeBytes ?? 0,
          width: v.finalVideo?.width ?? 0,
          height: v.finalVideo?.height ?? 0,
          fps: v.finalVideo?.fps ?? 0,
          durationSec: v.finalVideo?.durationSec ?? 0,
          audioCodec: v.finalVideo?.audioCodec ?? null,
          audioSampleRate: v.finalVideo?.audioSampleRate ?? null,
          videoCodec: v.finalVideo?.videoCodec ?? null,
          bitrateKbps: v.finalVideo?.bitrateKbps ?? null,
          qcAutomatedVerdict: v.qcReport?.automatedVerdict ?? null,
          qcOverallVerdict: v.qcReport?.overallVerdict ?? null,
          qcWarnings: v.qcReport?.warnings ?? [],
          qcFailures: v.qcReport?.failures ?? [],
          evalScore: v.evaluation?.automatedScore ?? null,
          evalVerdict: v.evaluation?.automatedVerdict ?? null,
          hasHardBlocker: v.evaluation?.hasHardBlocker ?? null,
          humanReviewStatus: v.evaluation?.humanReviewStatus ?? null,
          traceabilityPath: v.traceabilityPath,
          refinement: v.refinement
            ? {
                iterationsRun: v.refinement.iterationsRun,
                stopReason: v.refinement.stopReason,
                beforeScore: v.refinement.beforeEvaluation.automatedScore,
                afterScore: v.refinement.afterEvaluation.automatedScore,
                iterations: v.refinement.iterations.map((it) => ({
                  iteration: it.iteration,
                  beforeScore: it.beforeScore,
                  afterScore: it.afterScore,
                  beforeWarnings: it.beforeWarnings,
                  afterWarnings: it.afterWarnings,
                  repairedJobId: it.repairedJobId,
                  repairedSha256: it.repairedSha256,
                  improved: it.improved,
                  durationMs: it.durationMs,
                })),
              }
            : null,
        })),
      };
      summary.push(expSummary);
      console.log(`[M4.5 LIVE] Finished ${exp.id} -> status=${job.status}, selected=${job.selectedVariantId}, elapsed=${Math.round(elapsedMs / 1000)}s`);
    }

    const outPath = path.join(director.rootDir, "m45_live_experiments_summary.json");
    fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), experiments: summary }, null, 2), "utf8");
    console.log(`\n[M4.5 LIVE] Summary written to: ${outPath}`);
  } finally {
    director.close();
  }
}

main().catch((err) => {
  console.error("[M4.5 LIVE] Fatal error:", err);
  process.exit(1);
});
