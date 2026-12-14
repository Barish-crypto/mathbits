/**
 * P1.3 export-level frame verification.
 *
 * Measures the actual encoded MP4 (and, in deep mode, leave-one-out reference
 * frames) with FFmpeg raw RGB output and deterministic Node statistics. No
 * vision model, no external service, no heavyweight vision stack.
 *
 * Status model:
 *   PASS             - successful output evidence justifies VERIFIED
 *   FAIL             - expected execution/verification failed (never VERIFIED)
 *   UNAVAILABLE      - evidence could not be produced (never invented as success)
 *   NOT_APPLICABLE   - no filter/no-op/unsupported instruction, nothing to measure
 *
 * Light mode (production default) uses the MP4 itself plus one P1-free reference
 * frame per scene. Deep mode adds leave-one-out references (noCamera /
 * noLighting / noMedium) so each field is isolated and unrelated-region checks
 * are strict. Deep mode is used by the P1.3 experiment and can be requested
 * explicitly per export.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import type { P1CreativeFilterAnalysis } from "./p1CreativeFilters.js";

export const P1_VERIFICATION_SCHEMA = "p1.verification.v1";

export type P1VerificationFieldStatus = "PASS" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";
export type P1VerificationSceneStatus =
  | "PASS"
  | "PARTIAL"
  | "FAIL"
  | "UNAVAILABLE"
  | "NOT_APPLICABLE";

export interface P1FieldVerification {
  field: string;
  status: P1VerificationFieldStatus;
  method: string;
  result: string;
  evidence: Record<string, unknown>;
  failureStage?: string;
  failureReason?: string;
}

export interface P1SceneVerification {
  sceneIndex: number;
  sceneId: string;
  status: P1VerificationSceneStatus;
  method: string;
  summary: string;
  fields: P1FieldVerification[];
  renderPath?: "primary" | "fallback";
  primaryRenderFailed?: string;
  fallbackRenderSucceeded?: boolean;
  finalExportSucceeded?: boolean;
}

export interface P1VerificationSummary {
  schemaVersion: typeof P1_VERIFICATION_SCHEMA;
  mode: "light" | "deep";
  sceneCount: number;
  passedFields: number;
  failedFields: number;
  unavailableFields: number;
  notApplicableFields: number;
  overallStatus: "PASS" | "PARTIAL" | "FAIL" | "UNAVAILABLE" | "NOT_APPLICABLE";
  scenes: P1SceneVerification[];
  generatedAt: string;
  /** Set when the sidecar write itself failed; the MP4 may still be valid but no success report exists. */
  sidecarWriteFailed?: boolean;
  sidecarWriteError?: string;
}

export interface P1ReferenceFrame {
  sceneIndex: number;
  variant: "base" | "noCamera" | "noLighting" | "noMedium";
  localTimeSec: number;
  width: number;
  height: number;
  filePath: string;
  /** Optional nearby candidate frames used to align the reference to the encoded MP4's actual frame. */
  candidateFiles?: string[];
  candidateTimes?: number[];
}

export interface P1SceneRenderInfo {
  sceneIndex: number;
  renderPath: "primary" | "fallback";
  primaryRenderFailed?: string;
  fallbackRenderSucceeded?: boolean;
}

export interface P1FrameVerificationInput {
  mp4Path: string;
  sceneDurations: number[];
  sceneStartOffsets: number[];
  fps: number;
  width: number;
  height: number;
  analyses: P1CreativeFilterAnalysis[];
  sceneHasDirection: boolean[];
  references: P1ReferenceFrame[];
  sceneRenderInfo?: P1SceneRenderInfo[];
  mode?: "light" | "deep";
  generatedAt?: string;
}

interface FrameStats {
  sha256: string;
  width: number;
  height: number;
  meanR: number;
  meanG: number;
  meanB: number;
  meanLuma: number;
}

export interface FrameDiff {
  meanAbsDiff: number;
  maxAbsDiff: number;
  topStripMeanDiff: number;
  restMeanDiff: number;
  rowMeanDiff: Float64Array;
}

const MOTION_MIN_MEAN_DIFF = 0.35;
const LIGHT_MIN_MEAN_DIFF = 0.5;
const ACCENT_MIN_TOP_STRIP_DIFF = 20;
const ACCENT_MAX_REST_DIFF = 8.0;
const ACCENT_MAX_REST_RATIO = 0.08;
const ACCENT_RGB_TOLERANCE = 30;
const ACCENT_ALPHA = 0.95;
const TOP_STRIP_ROWS = 4;

function expectedFrameBytes(width: number, height: number): number {
  return width * height * 3;
}

function assertFrameBuffer(buf: Buffer, width: number, height: number, label: string): Buffer {
  const expected = expectedFrameBytes(width, height);
  if (buf.length !== expected) {
    throw new Error(`${label}: expected ${expected} raw RGB bytes, got ${buf.length}`);
  }
  return buf;
}

/**
 * Extract one frame from the encoded MP4 as raw RGB24. Fast seek before -i for
 * production speed; the output frame is validated by exact byte length.
 */
export function extractMp4FrameRaw(
  mp4Path: string,
  timeSec: number,
  width: number,
  height: number
): Buffer {
  const result = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-i",
      mp4Path,
      "-ss",
      timeSec.toFixed(3),
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1",
    ],
    { maxBuffer: expectedFrameBytes(width, height) * 2, timeout: 30_000 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString("utf8") : String(result.stderr ?? "");
    throw new Error(`ffmpeg frame extraction failed at ${timeSec.toFixed(3)}s: ${stderr.trim() || `exit ${result.status}`}`);
  }
  return assertFrameBuffer(Buffer.from(result.stdout), width, height, `MP4 frame @ ${timeSec.toFixed(3)}s`);
}

/**
 * Render one reference frame from a lavfi source + filter graph at a local
 * timestamp. Used for P1-free and leave-one-out baselines.
 */
export function renderReferenceRaw(params: {
  lavfiSource: string;
  vf: string;
  localTimeSec: number;
  width: number;
  height: number;
  fps?: number;
}): Buffer {
  const { lavfiSource, vf, localTimeSec, width, height, fps } = params;
  // Select by frame number when fps is known: P1 camera filters (zoompan)
  // rewrite output timestamps, so time-based select/trim can drop every
  // frame and return 0 bytes with exit 0. Frame index is stable.
  const trimGraph =
    fps && fps > 0
      ? `select='eq(n\\,${Math.max(0, Math.round(localTimeSec * fps))})'`
      : `trim=start=${localTimeSec.toFixed(3)},setpts=PTS-STARTPTS`;
  const filterGraph = vf.trim() ? `${vf},${trimGraph}` : trimGraph;
  const result = spawnSync(
    "ffmpeg",
    [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      lavfiSource,
      "-vf",
      filterGraph,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "rgb24",
      "pipe:1",
    ],
    { maxBuffer: expectedFrameBytes(width, height) * 2, timeout: 60_000 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString("utf8") : String(result.stderr ?? "");
    throw new Error(`reference frame render failed at ${localTimeSec.toFixed(3)}s: ${stderr.trim() || `exit ${result.status}`}`);
  }
  return assertFrameBuffer(Buffer.from(result.stdout), width, height, `reference frame @ ${localTimeSec.toFixed(3)}s`);
}

export function analyzeFrame(buf: Buffer, width: number, height: number): FrameStats {
  assertFrameBuffer(buf, width, height, "frame");
  let r = 0;
  let g = 0;
  let b = 0;
  let luma = 0;
  for (let i = 0; i < buf.length; i += 3) {
    const pr = buf[i]!;
    const pg = buf[i + 1]!;
    const pb = buf[i + 2]!;
    r += pr;
    g += pg;
    b += pb;
    luma += 0.299 * pr + 0.587 * pg + 0.114 * pb;
  }
  const n = buf.length / 3;
  return {
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    width,
    height,
    meanR: r / n,
    meanG: g / n,
    meanB: b / n,
    meanLuma: luma / n,
  };
}

export function compareFrames(a: Buffer, b: Buffer, width: number, height: number): FrameDiff {
  assertFrameBuffer(a, width, height, "frame A");
  assertFrameBuffer(b, width, height, "frame B");
  const rowSum = new Float64Array(height);
  let total = 0;
  let max = 0;
  let index = 0;
  for (let y = 0; y < height; y++) {
    let rowSumY = 0;
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      const ia = p * 3;
      const ib = p * 3;
      const dr = Math.abs(a[ia]! - b[ib]!);
      const dg = Math.abs(a[ia + 1]! - b[ib + 1]!);
      const db = Math.abs(a[ia + 2]! - b[ib + 2]!);
      const diff = (dr + dg + db) / 3;
      total += diff;
      if (diff > max) max = diff;
      rowSumY += diff;
      index++;
    }
    rowSum[y] = rowSumY / width;
  }
  const pixelCount = width * height;
  const topRows = Math.min(TOP_STRIP_ROWS, height);
  let top = 0;
  for (let y = 0; y < topRows; y++) top += rowSum[y]!;
  const restRows = height - topRows;
  let rest = 0;
  for (let y = topRows; y < height; y++) rest += rowSum[y]!;
  return {
    meanAbsDiff: total / pixelCount,
    maxAbsDiff: max,
    topStripMeanDiff: top / topRows,
    restMeanDiff: restRows > 0 ? rest / restRows : 0,
    rowMeanDiff: rowSum,
  };
}

export function meanRgbRegion(
  buf: Buffer,
  width: number,
  height: number,
  y0: number,
  y1: number
): { r: number; g: number; b: number } {
  assertFrameBuffer(buf, width, height, "region frame");
  const startY = Math.max(0, Math.min(height, y0));
  const endY = Math.max(startY, Math.min(height, y1));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = startY; y < endY; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 3;
      r += buf[i]!;
      g += buf[i + 1]!;
      b += buf[i + 2]!;
      n++;
    }
  }
  if (n === 0) return { r: 0, g: 0, b: 0 };
  return { r: r / n, g: g / n, b: b / n };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cleaned = hex.replace("#", "").replace(/^0x/i, "");
  const value = cleaned.length === 3 ? cleaned.split("").map((c) => c + c).join("") : cleaned;
  return {
    r: parseInt(value.slice(0, 2), 16),
    g: parseInt(value.slice(2, 4), 16),
    b: parseInt(value.slice(4, 6), 16),
  };
}

function parseAccentHex(filter: string | null): string | null {
  if (!filter) return null;
  const match = filter.match(/color=0x([0-9a-fA-F]{6})/);
  return match ? match[1]! : null;
}

function localMidTime(durationSec: number): number {
  if (durationSec <= 1) return durationSec / 2;
  return Math.min(2, Math.max(0.5, durationSec / 2));
}

function notApplicable(field: string, result: string, method = "status_rule"): P1FieldVerification {
  return { field, status: "NOT_APPLICABLE", method, result, evidence: {} };
}

function unavailable(field: string, reason: string, method = "frame_extraction", stage = "frame_extraction"): P1FieldVerification {
  return {
    field,
    status: "UNAVAILABLE",
    method,
    result: "Verification unavailable; no success claimed.",
    evidence: {},
    failureStage: stage,
    failureReason: reason,
  };
}

function failed(
  field: string,
  method: string,
  result: string,
  evidence: Record<string, unknown>,
  failureStage = "output_verification",
  failureReason?: string
): P1FieldVerification {
  return {
    field,
    status: "FAIL",
    method,
    result,
    evidence,
    failureStage,
    failureReason: failureReason ?? result,
  };
}

function referenceFor(
  references: P1ReferenceFrame[],
  sceneIndex: number,
  variant: P1ReferenceFrame["variant"]
): P1ReferenceFrame | undefined {
  return references.find((r) => r.sceneIndex === sceneIndex && r.variant === variant);
}

function readReference(ref: P1ReferenceFrame): Buffer {
  return assertFrameBuffer(fs.readFileSync(ref.filePath), ref.width, ref.height, `reference ${ref.variant} scene ${ref.sceneIndex}`);
}

/**
 * Pick the reference candidate whose content best matches the encoded MP4 frame.
 * Single-frame lavfi references and the final MP4 can land on adjacent frames
 * when the source is animated; selecting the closest candidate prevents a real
 * filter effect from being misread as a content/timing mismatch.
 */
function bestReferenceMatch(
  ref: P1ReferenceFrame,
  target: Buffer,
  width: number,
  height: number
): { frame: Buffer; diff: FrameDiff; index: number } {
  const files = ref.candidateFiles?.length ? ref.candidateFiles : [ref.filePath];
  let bestFrame: Buffer | null = null;
  let bestDiff: FrameDiff | null = null;
  let bestIndex = 0;
  files.forEach((file, index) => {
    const frame = assertFrameBuffer(fs.readFileSync(file), width, height, `reference ${file}`);
    const diff = compareFrames(target, frame, width, height);
    if (!bestDiff || diff.meanAbsDiff < bestDiff.meanAbsDiff) {
      bestFrame = frame;
      bestDiff = diff;
      bestIndex = index;
    }
  });
  return { frame: bestFrame!, diff: bestDiff!, index: bestIndex };
}

function verifyCamera(input: P1FrameVerificationInput, sceneIndex: number, analysis: P1CreativeFilterAnalysis["camera"]): P1FieldVerification {
  const field = "cameraMovement";
  if (!analysis.supported) {
    return notApplicable(field, `Unsupported camera; no filter emitted (${analysis.reason ?? "unsupported"}).`);
  }
  if (analysis.filter === null) {
    return notApplicable(field, "Supported static/locked-off no-op; no movement expected.");
  }

  const duration = input.sceneDurations[sceneIndex]!;
  const start = input.sceneStartOffsets[sceneIndex] ?? 0;
  const midLocal = localMidTime(duration);

  if (input.mode === "deep") {
    const ref = referenceFor(input.references, sceneIndex, "noCamera");
    if (!ref) return unavailable(field, "Deep mode requires a no-camera leave-one-out reference frame.", "leave_one_out_reference", "reference_generation");
    try {
      const finalFrame = extractMp4FrameRaw(input.mp4Path, start + midLocal, input.width, input.height);
      const best = bestReferenceMatch(ref, finalFrame, input.width, input.height);
      const refFrame = best.frame;
      const diff = best.diff;
      if (diff.meanAbsDiff < MOTION_MIN_MEAN_DIFF) {
        return failed(
          field,
          "deep_leave_one_out_frame_comparison",
          "Static output detected: final frame is indistinguishable from the no-camera reference.",
          {
            meanAbsDiff: Number(diff.meanAbsDiff.toFixed(4)),
            maxAbsDiff: Number(diff.maxAbsDiff.toFixed(4)),
            finalSha256: analyzeFrame(finalFrame, input.width, input.height).sha256,
            referenceSha256: analyzeFrame(refFrame, input.width, input.height).sha256,
            localTimeSec: midLocal,
            globalTimeSec: Number((start + midLocal).toFixed(3)),
          },
          "output_verification",
          "Camera filter was applied but produced no measurable movement."
        );
      }
      return {
        field,
        status: "PASS",
        method: "deep_leave_one_out_frame_comparison",
        result: "Measured pixel movement versus the no-camera reference.",
        evidence: {
          meanAbsDiff: Number(diff.meanAbsDiff.toFixed(4)),
          maxAbsDiff: Number(diff.maxAbsDiff.toFixed(4)),
          finalSha256: analyzeFrame(finalFrame, input.width, input.height).sha256,
          referenceSha256: analyzeFrame(refFrame, input.width, input.height).sha256,
          localTimeSec: midLocal,
          globalTimeSec: Number((start + midLocal).toFixed(3)),
          alignmentMeanAbsDiff: Number(best.diff.meanAbsDiff.toFixed(4)),
          referenceTimeSec: ref.candidateTimes?.[best.index] ?? ref.localTimeSec,
        },
      };
    } catch (err) {
      return unavailable(field, err instanceof Error ? err.message : String(err));
    }
  }

  // Light mode: multi-timestamp motion measured directly on the encoded MP4.
  try {
    const times = [0.25, 0.5, 0.75].map((f) => f * duration);
    const frames = times.map((t) => extractMp4FrameRaw(input.mp4Path, start + t, input.width, input.height));
    const stats = frames.map((f) => analyzeFrame(f, input.width, input.height));
    const diffs: number[] = [];
    for (let i = 1; i < frames.length; i++) diffs.push(compareFrames(frames[i]!, frames[i - 1]!, input.width, input.height).meanAbsDiff);
    const maxDiff = Math.max(...diffs);
    if (maxDiff < MOTION_MIN_MEAN_DIFF) {
      return failed(
        field,
        "light_multitimestamp_mp4_motion",
        "Static output detected: expected camera movement produced no measurable frame difference.",
        {
          timestampsSec: times.map((t) => Number((start + t).toFixed(3))),
          meanAbsDiffs: diffs.map((d) => Number(d.toFixed(4))),
          frameHashes: stats.map((s) => s.sha256),
        },
        "output_verification",
        "Camera filter was declared but the output is static across sampled timestamps."
      );
    }
    return {
      field,
      status: "PASS",
      method: "light_multitimestamp_mp4_motion",
      result: "Measured frame-to-frame motion at multiple timestamps.",
      evidence: {
        timestampsSec: times.map((t) => Number((start + t).toFixed(3))),
        meanAbsDiffs: diffs.map((d) => Number(d.toFixed(4))),
        maxMeanAbsDiff: Number(maxDiff.toFixed(4)),
        frameHashes: stats.map((s) => s.sha256),
      },
    };
  } catch (err) {
    return unavailable(field, err instanceof Error ? err.message : String(err));
  }
}

function verifyLighting(
  input: P1FrameVerificationInput,
  sceneIndex: number,
  analysis: P1CreativeFilterAnalysis["lighting"]
): P1FieldVerification {
  const field = "lighting";
  if (!analysis.supported) {
    return notApplicable(field, `Unsupported lighting; no filter emitted (${analysis.reason ?? "unsupported"}).`);
  }
  if (analysis.filter === null) {
    return notApplicable(field, "Supported neutral no-op; no color adjustment expected.");
  }

  const reference = input.mode === "deep" ? referenceFor(input.references, sceneIndex, "noLighting") : referenceFor(input.references, sceneIndex, "base");
  if (!reference) {
    return unavailable(
      field,
      "A P1-free/leave-one-out reference frame is required for lighting measurement.",
      input.mode === "deep" ? "leave_one_out_reference" : "p1_free_reference",
      "reference_generation"
    );
  }
  try {
    const duration = input.sceneDurations[sceneIndex]!;
    const start = input.sceneStartOffsets[sceneIndex] ?? 0;
    const finalFrame = extractMp4FrameRaw(input.mp4Path, start + localMidTime(duration), input.width, input.height);
    const best = bestReferenceMatch(reference, finalFrame, input.width, input.height);
    const refFrame = best.frame;
    const diff = best.diff;
    if (diff.meanAbsDiff > 30) {
      return unavailable(
        field,
        "Reference content could not be aligned to the MP4 frame within the candidate window.",
        "frame_alignment",
        "frame_extraction"
      );
    }
    const finalStats = analyzeFrame(finalFrame, input.width, input.height);
    const refStats = analyzeFrame(refFrame, input.width, input.height);
    const actual = { r: finalStats.meanR - refStats.meanR, g: finalStats.meanG - refStats.meanG, b: finalStats.meanB - refStats.meanB };
    const expected = analysis.colorShift ?? { rs: 0, gs: 0, bs: 0 };
    const expectedVec = { r: expected.rs, g: expected.gs, b: expected.bs };
    const names = ["r", "g", "b"] as const;
    const evaluated = names.filter((k) => Math.abs(expectedVec[k]) > 0.01);
    // Deltas below 1/255 are treated as encoder/alignment noise, not as direction evidence.
    const NOISE_DELTA = 1.0;
    const meaningful = evaluated.filter((k) => Math.abs(actual[k]) >= NOISE_DELTA);
    const mismatches = meaningful.filter((k) => Math.sign(actual[k]) !== Math.sign(expectedVec[k]));
    const evidence = {
      meanAbsDiff: Number(diff.meanAbsDiff.toFixed(4)),
      actualDelta: { r: Number(actual.r.toFixed(3)), g: Number(actual.g.toFixed(3)), b: Number(actual.b.toFixed(3)) },
      expectedDelta: { r: expected.rs, g: expected.gs, b: expected.bs },
      finalMeanRgb: { r: Number(finalStats.meanR.toFixed(2)), g: Number(finalStats.meanG.toFixed(2)), b: Number(finalStats.meanB.toFixed(2)) },
      referenceMeanRgb: { r: Number(refStats.meanR.toFixed(2)), g: Number(refStats.meanG.toFixed(2)), b: Number(refStats.meanB.toFixed(2)) },
      finalSha256: finalStats.sha256,
      referenceSha256: refStats.sha256,
      mode: input.mode,
      alignmentMeanAbsDiff: Number(best.diff.meanAbsDiff.toFixed(4)),
      referenceTimeSec: reference.candidateTimes?.[best.index] ?? reference.localTimeSec,
    };

    if (diff.meanAbsDiff < LIGHT_MIN_MEAN_DIFF) {
      return failed(field, "frame_rgb_delta", "Filter declared but did not affect pixels.", evidence, "output_verification", "Lighting filter produced no measurable RGB change.");
    }
    if (mismatches.length > 0) {
      return failed(
        field,
        "frame_rgb_delta",
        "Color adjustment direction does not match the declared lighting.",
        evidence,
        "output_verification",
        `Measured RGB deltas (${actual.r.toFixed(2)}, ${actual.g.toFixed(2)}, ${actual.b.toFixed(2)}) do not match the expected direction (${expected.rs}, ${expected.gs}, ${expected.bs}); mismatched channels: ${mismatches.join(", ")}.`
      );
    }
    if (meaningful.length === 0) {
      return failed(
        field,
        "frame_rgb_delta",
        "Lighting filter declared but no channel moved beyond measurement noise.",
        evidence,
        "output_verification",
        `All evaluated RGB deltas are below ${NOISE_DELTA}/255; the declared color shift is not measurable in this export.`
      );
    }
    return {
      field,
      status: "PASS",
      method: input.mode === "deep" ? "deep_leave_one_out_rgb_delta" : "light_reference_rgb_delta",
      result: "Measured RGB/luma delta in the declared color direction.",
      evidence,
    };
  } catch (err) {
    return unavailable(field, err instanceof Error ? err.message : String(err));
  }
}

function verifyMediumAccent(
  input: P1FrameVerificationInput,
  sceneIndex: number,
  analysis: P1CreativeFilterAnalysis["medium"]
): P1FieldVerification {
  const field = "medium.accent";
  if (!analysis.supported) {
    return notApplicable(field, `Unsupported visual medium; no accent emitted (${analysis.reason ?? "unsupported"}).`);
  }
  if (analysis.filter === null) {
    return notApplicable(field, "Supported no-op; no accent line expected.");
  }
  const accentHex = parseAccentHex(analysis.filter);
  if (!accentHex) return unavailable(field, "Could not parse the accent color from the emitted filter.", "filter_parse");
  const accent = hexToRgb(accentHex);

  const reference = input.mode === "deep" ? referenceFor(input.references, sceneIndex, "noMedium") : referenceFor(input.references, sceneIndex, "base");
  if (!reference) {
    return unavailable(
      field,
      "A P1-free/leave-one-out reference frame is required for accent verification.",
      input.mode === "deep" ? "leave_one_out_reference" : "p1_free_reference",
      "reference_generation"
    );
  }
  try {
    const duration = input.sceneDurations[sceneIndex]!;
    const start = input.sceneStartOffsets[sceneIndex] ?? 0;
    const finalFrame = extractMp4FrameRaw(input.mp4Path, start + localMidTime(duration), input.width, input.height);
    const best = bestReferenceMatch(reference, finalFrame, input.width, input.height);
    const refFrame = best.frame;
    const diff = best.diff;
    if (diff.meanAbsDiff > 30) {
      return unavailable(
        field,
        "Reference content could not be aligned to the MP4 frame within the candidate window.",
        "frame_alignment",
        "frame_extraction"
      );
    }
    const refTop = meanRgbRegion(refFrame, input.width, input.height, 0, TOP_STRIP_ROWS);
    const finalTop = meanRgbRegion(finalFrame, input.width, input.height, 0, TOP_STRIP_ROWS);
    const expectedTop = {
      r: ACCENT_ALPHA * accent.r + (1 - ACCENT_ALPHA) * refTop.r,
      g: ACCENT_ALPHA * accent.g + (1 - ACCENT_ALPHA) * refTop.g,
      b: ACCENT_ALPHA * accent.b + (1 - ACCENT_ALPHA) * refTop.b,
    };
    const colorError = Math.max(
      Math.abs(finalTop.r - expectedTop.r),
      Math.abs(finalTop.g - expectedTop.g),
      Math.abs(finalTop.b - expectedTop.b)
    );
    const row03 =
      diff.rowMeanDiff.slice(0, Math.min(TOP_STRIP_ROWS, input.height)).reduce((a, b) => a + b, 0) /
      Math.min(TOP_STRIP_ROWS, input.height);
    const row4 = input.height > TOP_STRIP_ROWS ? diff.rowMeanDiff[TOP_STRIP_ROWS]! : 0;
    const evidence = {
      accentHex: `0x${accentHex}`,
      expectedTopRgb: { r: Number(expectedTop.r.toFixed(1)), g: Number(expectedTop.g.toFixed(1)), b: Number(expectedTop.b.toFixed(1)) },
      finalTopRgb: { r: Number(finalTop.r.toFixed(1)), g: Number(finalTop.g.toFixed(1)), b: Number(finalTop.b.toFixed(1)) },
      colorError: Number(colorError.toFixed(2)),
      topStripMeanDiff: Number(diff.topStripMeanDiff.toFixed(3)),
      restMeanDiff: Number(diff.restMeanDiff.toFixed(3)),
      row0MeanDiff: Number(diff.rowMeanDiff[0]?.toFixed(3) ?? 0),
      row3MeanDiff: Number(diff.rowMeanDiff[3]?.toFixed(3) ?? 0),
      row4MeanDiff: Number(row4.toFixed(3)),
      row03MeanDiff: Number(row03.toFixed(3)),
      finalSha256: analyzeFrame(finalFrame, input.width, input.height).sha256,
      referenceSha256: analyzeFrame(refFrame, input.width, input.height).sha256,
      mode: input.mode,
    };

    if (diff.topStripMeanDiff < ACCENT_MIN_TOP_STRIP_DIFF) {
      return failed(field, "frame_accent_region", "Accent line not detected in the expected image region.", evidence, "output_verification", "The top 4px strip does not differ from the reference by the expected accent amount.");
    }
    if (colorError > ACCENT_RGB_TOLERANCE) {
      return failed(field, "frame_accent_region", "Accent color does not match the declared medium.", evidence, "output_verification", `Top-strip color error ${colorError.toFixed(1)} exceeds tolerance ${ACCENT_RGB_TOLERANCE}.`);
    }
    if (input.mode === "deep") {
      const restLimit = Math.max(ACCENT_MAX_REST_DIFF, diff.topStripMeanDiff * ACCENT_MAX_REST_RATIO);
      if (diff.restMeanDiff > restLimit) {
        return failed(
          field,
          "deep_leave_one_out_region_isolation",
          "Unrelated image regions changed unexpectedly.",
          evidence,
          "output_verification",
          `Regions outside the 4px accent strip differ by ${diff.restMeanDiff.toFixed(3)} (limit ${restLimit.toFixed(3)}, allowing encoder noise).`
        );
      }
      return { field, status: "PASS", method: "deep_leave_one_out_region_isolation", result: "4px accent line present with expected color; unrelated regions unchanged.", evidence };
    }
    // Light mode: presence/height/color are measured; strict unrelated-region isolation is deep-only.
    if (row4 > Math.max(1.0, row03 * 0.5)) {
      return failed(
        field,
        "light_accent_row_profile",
        "Accent does not appear confined to a 4px line.",
        evidence,
        "output_verification",
        `Row 4 mean diff ${row4.toFixed(3)} is not sufficiently below the 0-3 row mean ${row03.toFixed(3)}.`
      );
    }
    return {
      field,
      status: "PASS",
      method: "light_accent_region_and_row_profile",
      result: "Accent line present with expected color and a 4px row profile (unrelated-region isolation requires deep mode).",
      evidence,
    };
  } catch (err) {
    return unavailable(field, err instanceof Error ? err.message : String(err));
  }
}

/**
 * Verify every scene/field with real output evidence. Never promotes EXECUTED
 * without evidence; never reports UNAVAILABLE as PASS.
 */
export function verifyP1Frames(input: P1FrameVerificationInput): P1VerificationSummary {
  const mode = input.mode ?? "light";
  const scenes: P1SceneVerification[] = [];
  let passedFields = 0;
  let failedFields = 0;
  let unavailableFields = 0;
  let notApplicableFields = 0;

  for (let i = 0; i < input.analyses.length; i++) {
    const analysis = input.analyses[i]!;
    const scene = {
      sceneIndex: i,
      sceneId: `scene-${i}`,
      status: "NOT_APPLICABLE" as P1VerificationSceneStatus,
      method: mode === "deep" ? "deep_leave_one_out_frame_evidence" : "light_mp4_plus_reference_frame",
      summary: "",
      fields: [] as P1FieldVerification[],
      renderPath: input.sceneRenderInfo?.[i]?.renderPath,
      primaryRenderFailed: input.sceneRenderInfo?.[i]?.primaryRenderFailed,
      fallbackRenderSucceeded: input.sceneRenderInfo?.[i]?.fallbackRenderSucceeded,
      finalExportSucceeded: input.sceneRenderInfo?.[i]?.renderPath === "fallback" ? true : undefined,
    };

    if (!input.sceneHasDirection[i]) {
      scene.fields.push(
        notApplicable("cameraMovement", "Missing scene direction; no P1 filter emitted."),
        notApplicable("lighting", "Missing scene direction; no P1 filter emitted."),
        notApplicable("medium.accent", "Missing scene direction; no accent emitted.")
      );
      scene.status = "NOT_APPLICABLE";
      scene.summary = "No P1 creative direction; nothing to verify (legacy/missing-direction path).";
      scenes.push(scene);
      continue;
    }

    const renderInfo = input.sceneRenderInfo?.[i];
    if (renderInfo?.renderPath === "fallback") {
      const reason = renderInfo.primaryRenderFailed ?? "Primary scene render failed.";
      for (const field of ["cameraMovement", "lighting", "medium.accent"]) {
        scene.fields.push({
          field,
          status: "FAIL",
          method: "primary_scene_render_fallback",
          result: "Primary scene render failed; fallback render succeeded without P1 filters. Final export succeeded, but P1 execution did not.",
          evidence: {
            primaryRenderFailed: reason,
            fallbackRenderSucceeded: renderInfo.fallbackRenderSucceeded ?? true,
            finalExportSucceeded: true,
            renderPath: "fallback",
          },
          failureStage: "primary_scene_render",
          failureReason: `${reason} Fallback rendered without P1 filters; P1 field was not applied.`,
        });
      }
      scene.status = "PARTIAL";
      scene.summary = "PRIMARY_RENDER_FAILED / FALLBACK_RENDER_SUCCEEDED / FINAL_EXPORT_SUCCEEDED: P1 filters were not applied in this scene.";
      scenes.push(scene);
      continue;
    }

    scene.fields.push(
      verifyCamera(input, i, analysis.camera),
      verifyLighting(input, i, analysis.lighting),
      verifyMediumAccent(input, i, analysis.medium)
    );

    const statuses = new Set(scene.fields.map((f) => f.status));
    if (statuses.has("FAIL")) scene.status = "FAIL";
    else if (statuses.has("UNAVAILABLE")) scene.status = "PARTIAL";
    else if (statuses.size === 1 && statuses.has("NOT_APPLICABLE")) scene.status = "NOT_APPLICABLE";
    else scene.status = "PASS";

    const applied = scene.fields.filter((f) => f.status !== "NOT_APPLICABLE");
    scene.summary =
      scene.status === "PASS"
        ? `All applied P1 channels verified (${applied.map((f) => f.field).join(", ")}).`
        : `Scene verification ${scene.status}: ${scene.fields
            .filter((f) => f.status === "FAIL" || f.status === "UNAVAILABLE")
            .map((f) => `${f.field}=${f.status}`)
            .join("; ")}`;
    scenes.push(scene);
  }

  for (const scene of scenes) {
    for (const field of scene.fields) {
      if (field.status === "PASS") passedFields++;
      else if (field.status === "FAIL") failedFields++;
      else if (field.status === "UNAVAILABLE") unavailableFields++;
      else notApplicableFields++;
    }
  }

  let overallStatus: P1VerificationSummary["overallStatus"];
  if (scenes.some((s) => s.status === "FAIL")) overallStatus = "FAIL";
  else if (scenes.some((s) => s.status === "PARTIAL" && s.fields.some((f) => f.status === "UNAVAILABLE"))) overallStatus = "PARTIAL";
  else if (scenes.some((s) => s.status === "PARTIAL")) overallStatus = "PARTIAL";
  else if (scenes.every((s) => s.status === "NOT_APPLICABLE")) overallStatus = "NOT_APPLICABLE";
  else if (scenes.some((s) => s.status === "UNAVAILABLE")) overallStatus = "UNAVAILABLE";
  else overallStatus = "PASS";

  return {
    schemaVersion: P1_VERIFICATION_SCHEMA,
    mode,
    sceneCount: scenes.length,
    passedFields,
    failedFields,
    unavailableFields,
    notApplicableFields,
    overallStatus,
    scenes,
    generatedAt: input.generatedAt ?? new Date().toISOString(),
  };
}