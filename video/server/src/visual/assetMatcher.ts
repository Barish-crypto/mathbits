/**
 * Match / reject free media candidates against a scene visual plan.
 */
import fs from "node:fs";
import type { MatchedAsset, SceneVisualPlan, VisualAssetKind } from "./types.js";

export interface CandidateAsset {
  localPath: string;
  kind: VisualAssetKind;
  provider: string;
  attribution?: MatchedAsset["attribution"];
  fromCache?: boolean;
  /** Optional relevance 0–1 from search rank. */
  relevance?: number;
}

/** Reject tiny / empty / suspiciously flat solid-ish payloads. */
export function rejectReasons(candidate: CandidateAsset, plan: SceneVisualPlan): string | null {
  if (!fs.existsSync(candidate.localPath)) return "missing_file";
  const st = fs.statSync(candidate.localPath);
  if (st.size < 400) return "too_small";
  if (candidate.kind === "solid_fallback" && plan.rejectSolidAsPrimary) {
    return "solid_not_preferred";
  }
  // Extremely tiny SVG/PNG often means failed encode
  if (st.size < 800 && candidate.kind !== "svg") return "suspicious_bytes";
  return null;
}

/**
 * Score 0–100. Higher = better match for the scene.
 * Solid fallbacks cap low so richer assets win.
 */
export function scoreCandidate(candidate: CandidateAsset, plan: SceneVisualPlan): number {
  let score = 40;
  const prefIdx = plan.preferredKinds.indexOf(candidate.kind);
  if (prefIdx === 0) score += 30;
  else if (prefIdx === 1) score += 22;
  else if (prefIdx === 2) score += 14;
  else if (prefIdx === 3) score += 8;
  else if (candidate.kind === "solid_fallback") score -= 25;

  if (typeof candidate.relevance === "number") {
    score += Math.round(Math.min(1, Math.max(0, candidate.relevance)) * 20);
  }

  if (candidate.attribution?.license) score += 5;
  if (candidate.fromCache) score += 2;

  if (candidate.kind === "photo" || candidate.kind === "ai_image") score += 5;
  if (candidate.kind === "svg") score += 3;

  try {
    const bytes = fs.statSync(candidate.localPath).size;
    if (bytes > 40_000) score += 5;
    if (bytes > 120_000) score += 3;
  } catch {
    score -= 10;
  }

  return Math.max(0, Math.min(100, score));
}

export function matchBestAsset(
  candidates: CandidateAsset[],
  plan: SceneVisualPlan,
  opts?: { allowSolidFallback?: boolean }
): MatchedAsset {
  const allowSolid = opts?.allowSolidFallback !== false;
  const scored: MatchedAsset[] = [];

  for (const c of candidates) {
    const reason = rejectReasons(c, plan);
    // Soft-reject solid when other candidates exist — still keep for last resort
    const hardReject =
      reason &&
      reason !== "solid_not_preferred" &&
      !(reason === "solid_not_preferred" && allowSolid && candidates.length === 1);

    if (hardReject && reason !== "solid_not_preferred") {
      scored.push({
        localPath: c.localPath,
        kind: c.kind,
        provider: c.provider,
        score: 0,
        rejected: true,
        rejectReason: reason || "rejected",
        attribution: c.attribution,
        fromCache: !!c.fromCache,
        bytes: fs.existsSync(c.localPath) ? fs.statSync(c.localPath).size : 0,
      });
      continue;
    }

    let score = scoreCandidate(c, plan);
    if (reason === "solid_not_preferred") {
      score = Math.min(score, 28);
    }

    scored.push({
      localPath: c.localPath,
      kind: c.kind,
      provider: c.provider,
      score,
      rejected: false,
      rejectReason: reason || undefined,
      attribution: c.attribution,
      fromCache: !!c.fromCache,
      bytes: fs.existsSync(c.localPath) ? fs.statSync(c.localPath).size : 0,
    });
  }

  const usable = scored.filter((s) => !s.rejected).sort((a, b) => b.score - a.score);
  if (usable.length > 0) return usable[0];

  // Absolute last resort: first rejected with a file, or synthetic fail marker
  const withFile = scored.find((s) => fs.existsSync(s.localPath));
  if (withFile) {
    return { ...withFile, rejected: false, score: Math.max(withFile.score, 5), rejectReason: "forced_last_resort" };
  }

  return {
    localPath: "",
    kind: "solid_fallback",
    provider: "none",
    score: 0,
    rejected: true,
    rejectReason: "no_candidates",
    fromCache: false,
    bytes: 0,
  };
}
