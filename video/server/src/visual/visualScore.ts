/**
 * Visual quality score + pass/fail gate.
 * Fail means the job must NOT be reported as production success.
 */
import type { SceneVisualResult, VisualJobReport } from "./types.js";
import { VISUAL_SCORE_PASS } from "./types.js";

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
  let assetSum = 0;
  let motionBonus = 0;
  let transitionBonus = 0;
  let overlayBonus = 0;
  const failReasons: string[] = [];

  for (const s of scenes) {
    assetSum += s.asset.score;
    if (s.asset.kind === "solid_fallback") solidFallbackCount++;
    if (s.asset.provider === "pexels" || s.asset.provider === "pixabay") stockCount++;
    if (s.asset.kind === "svg" || s.asset.provider === "local_svg") svgCount++;
    if (s.asset.kind === "ai_image") aiCount++;
    if (s.motion && s.motion !== "static") motionBonus += 1;
    if (s.transitionIn && s.transitionIn !== "none") transitionBonus += 1;
    if (s.overlayStyle !== "none" && s.overlayText) overlayBonus += 1;
    if (s.asset.rejected) failReasons.push(`scene_${s.plan.sceneNumber}_rejected`);
  }

  const avgAsset = assetSum / n;
  const solidRatio = solidFallbackCount / n;
  const motionRatio = motionBonus / n;
  const transitionRatio = transitionBonus / Math.max(1, n - 1 || 1);
  const overlayRatio = overlayBonus / n;

  // Weighted composite 0–100
  let score = Math.round(
    avgAsset * 0.55 +
      motionRatio * 15 +
      transitionRatio * 10 +
      overlayRatio * 8 +
      Math.min(stockCount + svgCount + aiCount, n) * (12 / n) -
      solidRatio * 35
  );
  score = Math.max(0, Math.min(100, score));

  if (solidRatio >= 1) {
    failReasons.push("all_scenes_solid_fallback");
  } else if (solidRatio > 0.5) {
    failReasons.push("majority_solid_fallback");
  }
  if (motionBonus === 0) failReasons.push("no_ken_burns_motion");
  if (avgAsset < 30) failReasons.push("low_asset_match_scores");
  if (score < VISUAL_SCORE_PASS) failReasons.push(`visual_score_below_${VISUAL_SCORE_PASS}`);

  const visualPassed = score >= VISUAL_SCORE_PASS && solidRatio < 1 && avgAsset >= 25;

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
