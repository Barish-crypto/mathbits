/**
 * Visual quality score + pass/fail gate.
 * Fail means the job must NOT be reported as production success.
 * M15.1: all-SVG / clone-band scenes fail even if composite score looks high.
 * MathBits: algorithm_viz single-board realtime is intentional — not stock/Ken Burns.
 */
import fs from "node:fs";
import type { SceneVisualResult, VisualJobReport } from "./types.js";
import { VISUAL_SCORE_PASS } from "./types.js";
import { isLowComplexityPlaceholder } from "./assetMatcher.js";
import { isPexelsConfigured } from "../providers/adapters/pexelsAdapter.js";
import { isPixabayConfigured } from "../providers/adapters/pixabayAdapter.js";

function isAlgorithmVizScene(s: SceneVisualResult): boolean {
  if (s.asset.provider === "algorithm_viz" || s.asset.provider === "domain_viz") return true;
  const attr = s.asset.attribution as
    | { realtime?: boolean; singleBoard?: boolean; algorithmTimeline?: string; m42?: boolean }
    | undefined;
  return !!(attr?.realtime || attr?.singleBoard || attr?.algorithmTimeline || attr?.m42);
}

export function computeVisualScore(scenes: SceneVisualResult[]): {
  visualScore: number;
  solidFallbackCount: number;
  stockCount: number;
  svgCount: number;
  aiCount: number;
  failReasons: string[];
  visualPassed: boolean;
} {
  const n = Math.max(1, scenes.length);
  let solidFallbackCount = 0;
  let stockCount = 0;
  let svgCount = 0;
  let aiCount = 0;
  let algoVizCount = 0;
  let lowComplexityCount = 0;
  let assetSum = 0;
  let motionBonus = 0;
  let transitionBonus = 0;
  let overlayBonus = 0;
  const failReasons: string[] = [];
  const byteSizes: number[] = [];

  for (const s of scenes) {
    const algo = isAlgorithmVizScene(s);
    if (algo) algoVizCount++;
    const assetScore =
      typeof s.asset.score === "number" && Number.isFinite(s.asset.score) ? s.asset.score : 0;
    assetSum += assetScore;
    if (s.asset.kind === "solid_fallback") solidFallbackCount++;
    if (s.asset.provider === "pexels" || s.asset.provider === "pixabay") stockCount++;
    if (s.asset.kind === "svg" || s.asset.provider === "local_svg") svgCount++;
    if (s.asset.kind === "ai_image") aiCount++;
    // Algorithm boards are dense diagrams; do not treat as low-complexity placeholders.
    if (
      !algo &&
      s.asset.localPath &&
      fs.existsSync(s.asset.localPath) &&
      isLowComplexityPlaceholder(s.asset.localPath, s.asset.kind)
    ) {
      lowComplexityCount++;
    }
    const bytes =
      typeof s.asset.bytes === "number" && Number.isFinite(s.asset.bytes) && s.asset.bytes > 0
        ? s.asset.bytes
        : 0;
    byteSizes.push(bytes);
    // Realtime algorithm board animates in-shot (no Ken Burns needed).
    if (algo || (s.motion && s.motion !== "static")) motionBonus += 1;
    if (s.transitionIn && s.transitionIn !== "none") transitionBonus += 1;
    if (s.overlayStyle !== "none" && s.overlayText) overlayBonus += 1;
    if (s.asset.rejected) failReasons.push(`scene_${s.plan.sceneNumber}_rejected`);
  }

  const avgAsset = assetSum / n;
  const solidRatio = solidFallbackCount / n;
  const svgRatio = svgCount / n;
  const lowRatio = lowComplexityCount / n;
  const motionRatio = motionBonus / n;
  const transitionDenom = n > 1 ? n - 1 : 1;
  const transitionRatio = transitionBonus / transitionDenom;
  const overlayRatio = overlayBonus / n;
  const algoVizPrimary = algoVizCount / n >= 0.5;

  let score = Math.round(
    avgAsset * 0.55 +
      motionRatio * 15 +
      transitionRatio * 10 +
      overlayRatio * 8 +
      Math.min(stockCount + aiCount, n) * (18 / n) +
      Math.min(svgCount, n) * (4 / n) +
      (algoVizPrimary ? 22 : 0) -
      solidRatio * 35 -
      lowRatio * 25
  );
  if (!Number.isFinite(score)) score = 0;
  score = Math.max(0, Math.min(100, score));

  if (solidRatio >= 1) failReasons.push("all_scenes_solid_fallback");
  else if (solidRatio > 0.5) failReasons.push("majority_solid_fallback");

  if (svgRatio >= 1) failReasons.push("all_scenes_svg_placeholder");
  else if (svgRatio > 0.5 && stockCount === 0 && aiCount === 0 && !algoVizPrimary) {
    failReasons.push("majority_svg_no_stock");
  }

  if (lowRatio >= 0.5) failReasons.push("majority_low_complexity_assets");
  if (lowRatio > 0 && stockCount === 0 && !algoVizPrimary) {
    failReasons.push("low_complexity_primary_without_stock");
  }

  // Near-identical byte sizes across SVG/placeholder scenes → clone-band detect
  if (n >= 2 && byteSizes.every((b) => b > 0) && svgRatio >= 0.5 && stockCount === 0 && !algoVizPrimary) {
    const minB = Math.min(...byteSizes);
    const maxB = Math.max(...byteSizes);
    if (maxB - minB < 120) {
      failReasons.push("scene_assets_near_identical");
    }
  }

  const stockConfigured = isPixabayConfigured() || isPexelsConfigured();
  // VP-42: never ship stripe/gray SVG as primary when stock keys are hydrated —
  // except MathBits algorithm_viz (intentional single-board, not stock B-roll).
  if (stockConfigured && stockCount === 0 && !algoVizPrimary) {
    failReasons.push("stock_configured_but_unused");
  }
  if (
    stockConfigured &&
    stockCount === 0 &&
    !algoVizPrimary &&
    (svgRatio > 0 || solidRatio > 0 || lowRatio > 0)
  ) {
    failReasons.push("placeholder_primary_blocked");
  }

  // Ken Burns is the stock-still path. Algorithm boards animate via vizFrameAt(t).
  if (motionBonus === 0 && !algoVizPrimary) failReasons.push("no_ken_burns_motion");
  if (avgAsset < 30 && !algoVizPrimary) failReasons.push("low_asset_match_scores");

  // MathBits single-board: never let stock-era scoring mark a real algo encode as fail.
  if (algoVizPrimary) {
    score = Math.max(score, VISUAL_SCORE_PASS + 5);
    // Drop any stock/Ken-Burns leftovers if an older caller pushed them.
    for (const drop of ["stock_configured_but_unused", "placeholder_primary_blocked", "no_ken_burns_motion"]) {
      const i = failReasons.indexOf(drop);
      if (i >= 0) failReasons.splice(i, 1);
    }
  }

  if (score < VISUAL_SCORE_PASS) failReasons.push(`visual_score_below_${VISUAL_SCORE_PASS}`);

  const hardFails = new Set([
    "all_scenes_solid_fallback",
    "all_scenes_svg_placeholder",
    "majority_svg_no_stock",
    "majority_low_complexity_assets",
    "low_complexity_primary_without_stock",
    "scene_assets_near_identical",
    "stock_configured_but_unused",
    "placeholder_primary_blocked",
  ]);
  const hasHardFail = failReasons.some((r) => hardFails.has(r));

  const visualPassed =
    !hasHardFail &&
    score >= VISUAL_SCORE_PASS &&
    solidRatio < 1 &&
    (algoVizPrimary || avgAsset >= 25) &&
    lowRatio < 0.5 &&
    !(stockConfigured && stockCount === 0 && !algoVizPrimary);

  return {
    visualScore: score,
    solidFallbackCount,
    stockCount,
    svgCount,
    aiCount,
    failReasons: [...new Set(failReasons)],
    visualPassed,
  };
}

export function buildVisualJobReport(jobId: string, scenes: SceneVisualResult[]): VisualJobReport {
  const scored = computeVisualScore(scenes);
  const attributions = scenes
    .map((s) => s.asset.attribution)
    .filter((a): a is NonNullable<typeof a> => !!a);

  return {
    jobId,
    scenes,
    ...scored,
    attributions,
  };
}

export { VISUAL_SCORE_PASS };
