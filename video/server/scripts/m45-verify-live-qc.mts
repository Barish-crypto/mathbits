/**
 * Re-hydrate the 3 live M4.5 experiments with their real on-disk M4.3 QC reports
 * (artifacts/qc_report.v1.json), M4.4 render metrics (artifacts/m44_render_metrics.v1.json),
 * traceability manifests (artifacts/traceability_manifest.v1.json), and live SHA256 checks.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDomainPlugin } from "../src/domains/registry.js";
import type { M43QualityReport } from "../src/m43/types.js";
import type { M44RenderMetrics } from "../src/m44/types.js";
import { M45AIDirector, compareVariants, evaluateVariant } from "../src/m45/index.js";

function sha256File(fp: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(fp)).digest("hex");
}

function readJson<T>(fp: string): T | null {
  try {
    return fs.existsSync(fp) ? (JSON.parse(fs.readFileSync(fp, "utf8")) as T) : null;
  } catch {
    return null;
  }
}

async function main() {
  const director = new M45AIDirector();
  try {
    const jobs = director.listJobs();
    const outSummary: Array<Record<string, unknown>> = [];

    for (const job of jobs) {
      if (!job.plan || job.variants.length === 0) continue;
      const plugin = getDomainPlugin(job.plan.domainId)!;
      const model = plugin.buildModel({ topic: job.topic, conceptId: job.plan.conceptId, concept: job.plan.conceptId });
      const states = plugin.generateStates(model, { stepCount: 14 });
      const frames = plugin.buildVisualization(model, states);
      const sciRes = plugin.validateScientificConsistency(model, states, frames);
      const sciIssues = sciRes.issues.filter((i) => i.severity === "error").map((i) => `${i.code}: ${i.message}`);

      for (const v of job.variants) {
        const m43Dir = path.join(director.rootDir, "m43_jobs", v.m43JobId);
        const qc = readJson<M43QualityReport>(path.join(m43Dir, "artifacts", "qc_report.v1.json"));
        const metrics = readJson<M44RenderMetrics>(path.join(m43Dir, "artifacts", "m44_render_metrics.v1.json"));
        const tracePath = path.join(m43Dir, "artifacts", "traceability_manifest.v1.json");

        v.qcReport = qc;
        v.renderMetrics = metrics;
        v.traceabilityPath = fs.existsSync(tracePath) ? tracePath : null;

        if (v.finalVideo?.mp4Path && fs.existsSync(v.finalVideo.mp4Path)) {
          const actualSha = sha256File(v.finalVideo.mp4Path);
          if (actualSha !== v.finalVideo.sha256) {
            throw new Error(`SHA256 mismatch for ${v.finalVideo.mp4Path}`);
          }
        }

        const reEval = evaluateVariant({
          evaluationId: `eval-${v.variantId}-verified`,
          variantId: v.variantId,
          narrative: v.narrative,
          visualStrategy: v.visualStrategy,
          cinematic: v.cinematicPlan,
          composition: v.composition,
          validClaimIds: new Set(v.composition.preservedClaimIds),
          scientificConsistencyIssues: sciIssues,
          qcReport: qc,
          renderMetrics: metrics,
          targetDurationRangeSec: [45, 65],
        });
        v.evaluation = reEval;
        if (v.refinement) {
          v.refinement.afterEvaluation = reEval;
          v.refinement.stopReason = reEval.hasHardBlocker
            ? "HUMAN_REVIEW_REQUIRED"
            : reEval.automatedVerdict === "PASS"
              ? "PASS"
              : "PASS_WITH_WARNINGS";
        }
      }

      job.comparison = compareVariants(job.variants);
      job.selectedVariantId = job.comparison.recommendedVariantId;
      const sel = job.variants.find((v) => v.variantId === job.selectedVariantId) ?? null;
      job.finalVideo = sel?.finalVideo ?? job.finalVideo;
      director.saveJob(job);

      outSummary.push({
        directorJobId: job.directorJobId,
        topic: job.topic,
        domainId: job.domainId,
        conceptId: job.conceptId,
        status: job.status,
        selectedVariantId: job.selectedVariantId,
        recommendedVariantType: job.comparison.recommendedVariantType,
        comparisonRationale: job.comparison.rationale,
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
          sha256Verified: Boolean(v.finalVideo?.mp4Path && fs.existsSync(v.finalVideo.mp4Path)),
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
          qcChecksCount: v.qcReport?.checks.length ?? 0,
          qcWarnings: v.qcReport?.warnings ?? [],
          qcFailures: v.qcReport?.failures ?? [],
          m44RenderFps: v.renderMetrics?.renderFps ?? null,
          m44RenderDurationMs: v.renderMetrics?.renderDurationMs ?? null,
          m44FramesRendered: v.renderMetrics?.framesRendered ?? null,
          m44PeakMemoryMb: v.renderMetrics?.peakMemoryMb ?? null,
          evalScore: v.evaluation?.automatedScore ?? null,
          evalVerdict: v.evaluation?.automatedVerdict ?? null,
          hasHardBlocker: v.evaluation?.hasHardBlocker ?? null,
          humanReviewStatus: v.evaluation?.humanReviewStatus ?? null,
          traceabilityPath: v.traceabilityPath,
          weightedScore: job.comparison?.entries.find((e) => e.variantId === v.variantId)?.weightedScore ?? null,
          refinement: v.refinement
            ? {
                iterationsRun: v.refinement.iterationsRun,
                stopReason: v.refinement.stopReason,
                beforeScore: v.refinement.beforeEvaluation.automatedScore,
                afterScore: v.refinement.afterEvaluation.automatedScore,
                iterations: v.refinement.iterations,
              }
            : null,
        })),
      });
    }

    const outPath = path.join(director.rootDir, "m45_live_experiments_summary.json");
    fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), experiments: outSummary }, null, 2), "utf8");
    console.log(JSON.stringify(outSummary, null, 2));
  } finally {
    director.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
