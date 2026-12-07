/**
 * Match / reject free media candidates against a scene visual plan.
 * M15.1: reject low-complexity band/SVG placeholders when richer assets exist.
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

/** Heuristic: tiny or near-identical band placeholders (~35KB lavfi). */
export function isLowComplexityPlaceholder(localPath: string, kind: VisualAssetKind): boolean {
  if (!fs.existsSync(localPath)) return true;
  const bytes = fs.statSync(localPath).size;
  if (bytes < 400) return true;
  if (kind === "solid_fallback") return true;
  // Known Windows SVG→lavfi band fallback band sits ~20–45KB and lacks photo entropy
  if ((kind === "svg" || kind === "illustration") && bytes > 8_000 && bytes < 48_000) {
    try {
      const buf = fs.readFileSync(localPath);
      const sample = buf.subarray(Math.min(200, buf.length), Math.min(4200, buf.length));
      const uniq = new Set(sample);
      // Photos have high byte diversity; band PNGs are flat
      if (uniq.size < 48) return true;
    } catch {
      return true;
    }
  }
  return false;
}

/** Reject tiny / empty / suspiciously flat solid-ish payloads. */
export function rejectReasons(candidate: CandidateAsset, plan: SceneVisualPlan): string | null {
  if (!fs.existsSync(candidate.localPath)) return "missing_file";
  const st = fs.statSync(candidate.localPath);
  if (st.size < 400) return "too_small";
  if (candidate.kind === "solid_fallback" && plan.rejectSolidAsPrimary) {
    return "solid_not_preferred";
  }
  if (st.size < 800 && candidate.kind !== "svg") return "suspicious_bytes";
  if (isLowComplexityPlaceholder(candidate.localPath, candidate.kind) && candidate.kind !== "photo") {
    // Soft: tagged so scorer can cap — hard-reject only when photos preferred and available later
    return "low_complexity_placeholder";
  }
  return null;
}

/**
 * Score 0–100. Higher = better match for the scene.
 * Solid / band placeholders cap low so stock photos win.
 */
export function scoreCandidate(candidate: CandidateAsset, plan: SceneVisualPlan): number {
  let score = 40;
  const prefIdx = plan.preferredKinds.indexOf(candidate.kind);
  if (prefIdx === 0) score += 30;
  else if (prefIdx === 1) score += 22;
  else if (prefIdx === 2) score += 14;
  else if (prefIdx === 3) score += 4;
  else if (candidate.kind === "solid_fallback") score -= 25;

  if (typeof candidate.relevance === "number" && Number.isFinite(candidate.relevance)) {
    score += Math.round(Math.min(1, Math.max(0, candidate.relevance)) * 20);
  }

  if (candidate.attribution?.license) score += 5;
  if (candidate.fromCache) score += 2;

  if (candidate.kind === "photo") score += 12;
  if (candidate.kind === "ai_image") score += 5;
  if (candidate.kind === "svg") score -= 8;

  try {
    const bytes = fs.statSync(candidate.localPath).size;
    if (bytes > 40_000) score += 5;
    if (bytes > 120_000) score += 8;
    if (isLowComplexityPlaceholder(candidate.localPath, candidate.kind)) score = Math.min(score, 32);
  } catch {
    score -= 10;
  }

  if (!Number.isFinite(score)) score = 0;
  return Math.max(0, Math.min(100, score));
}

export function matchBestAsset(
  candidates: CandidateAsset[],
  plan: SceneVisualPlan,
  opts?: { allowSolidFallback?: boolean }
): MatchedAsset {
  const allowSolid = opts?.allowSolidFallback !== false;
  const scored: MatchedAsset[] = [];
  const hasPhoto = candidates.some(
    (c) =>
      (c.kind === "photo" || c.kind === "ai_image") &&
      fs.existsSync(c.localPath) &&
      !isLowComplexityPlaceholder(c.localPath, c.kind)
  );

  for (const c of candidates) {
    const reason = rejectReasons(c, plan);
    const hardReject =
      reason &&
      reason !== "solid_not_preferred" &&
      reason !== "low_complexity_placeholder" &&
      !(reason === "solid_not_preferred" && allowSolid && candidates.length === 1);

    // When a real photo exists, hard-reject band placeholders
    if (reason === "low_complexity_placeholder" && hasPhoto) {
      scored.push({
        localPath: c.localPath,
        kind: c.kind,
        provider: c.provider,
        score: 0,
        rejected: true,
        rejectReason: reason,
        attribution: c.attribution,
        fromCache: !!c.fromCache,
        bytes: fs.existsSync(c.localPath) ? fs.statSync(c.localPath).size : 0,
      });
      continue;
    }

    if (hardReject) {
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
    if (reason === "solid_not_preferred") score = Math.min(score, 28);
    if (reason === "low_complexity_placeholder") score = Math.min(score, 32);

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
