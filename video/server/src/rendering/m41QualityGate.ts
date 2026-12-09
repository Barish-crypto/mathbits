/**
 * M4.1 quality statuses — automated checks only.
 * Human/educational judgments stay WARNING or NOT_VERIFIED until inspected.
 */

export type M41Status = "PASS" | "WARNING" | "FAILED" | "NOT_VERIFIED";

export interface M41Check {
  id: string;
  category: "technical" | "visual" | "audio" | "scientific" | "sync" | "human";
  status: M41Status;
  detail: string;
  automated: boolean;
}

export interface M41QualityReport {
  version: "m4.1";
  jobId: string;
  outputPath: string | null;
  checks: M41Check[];
  overall: M41Status;
  /** True only when no FAILED automated technical/scientific checks. */
  automatedOk: boolean;
}

export function aggregateM41Status(checks: M41Check[]): M41Status {
  if (checks.some((c) => c.status === "FAILED")) return "FAILED";
  if (checks.some((c) => c.status === "NOT_VERIFIED")) return "NOT_VERIFIED";
  if (checks.some((c) => c.status === "WARNING")) return "WARNING";
  if (checks.length === 0) return "NOT_VERIFIED";
  return "PASS";
}

export function buildM41QualityReport(opts: {
  jobId: string;
  outputPath: string | null;
  checks: M41Check[];
}): M41QualityReport {
  const overall = aggregateM41Status(opts.checks);
  const automatedOk = !opts.checks.some(
    (c) => c.automated && (c.category === "technical" || c.category === "scientific") && c.status === "FAILED"
  );
  return {
    version: "m4.1",
    jobId: opts.jobId,
    outputPath: opts.outputPath,
    checks: opts.checks,
    overall,
    automatedOk,
  };
}

export function checkResolution(
  width: number | undefined,
  height: number | undefined,
  expectW: number,
  expectH: number
): M41Check {
  const ok = width === expectW && height === expectH;
  return {
    id: "resolution",
    category: "technical",
    status: ok ? "PASS" : "FAILED",
    detail: ok ? `${width}x${height}` : `got ${width}x${height}, want ${expectW}x${expectH}`,
    automated: true,
  };
}

export function checkDurationBand(
  durationSec: number,
  minSec: number,
  maxSec: number
): M41Check {
  const ok = Number.isFinite(durationSec) && durationSec >= minSec && durationSec <= maxSec;
  return {
    id: "duration_band",
    category: "technical",
    status: ok ? "PASS" : "FAILED",
    detail: `${durationSec.toFixed(2)}s (band ${minSec}–${maxSec})`,
    automated: true,
  };
}

export function checkAvSyncSkew(videoSec: number, audioSec: number, maxSkew = 1.5): M41Check {
  if (!Number.isFinite(videoSec) || !Number.isFinite(audioSec) || audioSec <= 0) {
    return {
      id: "av_sync",
      category: "sync",
      status: "NOT_VERIFIED",
      detail: "missing audio or video duration",
      automated: true,
    };
  }
  const skew = Math.abs(videoSec - audioSec);
  return {
    id: "av_sync",
    category: "sync",
    status: skew <= maxSkew ? "PASS" : "WARNING",
    detail: `skew ${skew.toFixed(2)}s (video ${videoSec.toFixed(2)} / audio ${audioSec.toFixed(2)})`,
    automated: true,
  };
}
