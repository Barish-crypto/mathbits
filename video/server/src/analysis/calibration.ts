/**
 * M15.3.2 calibrated score envelope — timeline integrity + no vanity defaults.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";

export const ANALYZER_VERSION = "analysis-calibrated-1.1.0";
export const RUBRIC_VERSION = "rubric-v1.2";

export type CalibratedStatus =
  | "COMPLETED"
  | "PARTIAL"
  | "FAILED"
  | "NOT_CONNECTED"
  | "INSUFFICIENT_EVIDENCE"
  | "SKIPPED";

export interface BreakdownPart {
  id: string;
  score: number | null;
  weight?: number;
  reason: string;
  evidence: string[];
  confidence: number;
}

export interface ScoreEnvelope {
  score: number | null;
  status: CalibratedStatus;
  confidence: number;
  evidence: string[];
  analyzerVersion: string;
  rubricVersion: string;
  analyzedAt: string;
  warnings: string[];
  limitations: string[];
  breakdown: BreakdownPart[];
  gateFailed?: boolean;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function envelope(partial: Omit<ScoreEnvelope, "analyzerVersion" | "rubricVersion" | "analyzedAt"> & {
  analyzedAt?: string;
}): ScoreEnvelope {
  const score =
    typeof partial.score === "number" && Number.isFinite(partial.score) ? partial.score : null;
  const confidence =
    typeof partial.confidence === "number" && Number.isFinite(partial.confidence)
      ? partial.confidence
      : 0;
  return {
    ...partial,
    score,
    confidence,
    analyzerVersion: ANALYZER_VERSION,
    rubricVersion: RUBRIC_VERSION,
    analyzedAt: partial.analyzedAt || nowIso(),
  };
}

/** Weighted average ignoring null parts; if no numeric parts → null. */
export function weightedScore(parts: BreakdownPart[]): number | null {
  let sum = 0;
  let w = 0;
  for (const p of parts) {
    if (typeof p.score !== "number" || !Number.isFinite(p.score)) continue;
    const wtRaw = p.weight == null ? 1 : p.weight;
    if (typeof wtRaw !== "number" || !Number.isFinite(wtRaw) || wtRaw <= 0) continue;
    sum += p.score * wtRaw;
    w += wtRaw;
  }
  if (!(Number.isFinite(w) && w > 0) || !Number.isFinite(sum)) return null;
  return Math.round(Math.max(0, Math.min(100, sum / w)));
}

export function fileContentHash(filePath: string): string {
  if (!filePath || !fs.existsSync(filePath)) return "missing";
  const st = fs.statSync(filePath);
  // Fast stable fingerprint: size + mtime + path basename (full sha of large mp4 is expensive;
  // for force-reanalyze we still recompute; for cache we also sample first/last 64KB).
  const fd = fs.openSync(filePath, "r");
  try {
    const head = Buffer.alloc(Math.min(65536, st.size));
    fs.readSync(fd, head, 0, head.length, 0);
    let tail = Buffer.alloc(0);
    if (st.size > 65536) {
      tail = Buffer.alloc(65536);
      fs.readSync(fd, tail, 0, tail.length, Math.max(0, st.size - 65536));
    }
    return createHash("sha256")
      .update(String(st.size))
      .update("|")
      .update(String(Math.floor(st.mtimeMs)))
      .update("|")
      .update(head)
      .update(tail)
      .digest("hex")
      .slice(0, 32);
  } finally {
    fs.closeSync(fd);
  }
}

export function cacheKey(parts: {
  contentHash: string;
  analyzerType: string;
  analyzerVersion?: string;
  rubricVersion?: string;
  options?: Record<string, unknown>;
}): string {
  const payload = JSON.stringify({
    contentHash: parts.contentHash,
    analyzerType: parts.analyzerType,
    analyzerVersion: parts.analyzerVersion || ANALYZER_VERSION,
    rubricVersion: parts.rubricVersion || RUBRIC_VERSION,
    options: parts.options || {},
  });
  return createHash("sha256").update(payload).digest("hex");
}

export function meanConfidence(parts: BreakdownPart[]): number {
  const nums = parts.map((p) => p.confidence).filter((c) => Number.isFinite(c));
  if (!nums.length) return 0;
  return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
}
