/**
 * QA frame 1 frame/giây dùng chung cho M8.11 (yêu cầu Abigail 2026-12-18
 * sau job Mpemba: "1s 1 khung hình").
 *
 * Trước đây deepInspect lấy tối đa 14 frame cho cả video 90s và
 * visualFrameQa lấy ~3 frame/scene, nên freeze/black/duplicate theo giây
 * bị bỏ sót hoặc báo sai mốc. Lõi này trích MỘT lượt ffmpeg duy nhất
 * (fps=1, thu nhỏ) rồi đo pixel thật trong JS:
 *  - duplicate: hai frame kề nhau gần như trùng tuyệt đối
 *    (meanAbsDelta < 0.08/255 và <0,05% pixel đổi >12) — cảnh board tĩnh
 *    nhưng thanh tiến trình/chip/caption còn đổi thì delta lớn hơn hẳn
 *    (video Mpemba thật: delta nhỏ nhất 0,63) nên không báo oan.
 *  - freeze: đoạn duplicate liên tục >= 2 giây (từ 3 frame trùng trở lên
 *    tính theo mốc giây), báo start/end/duration thật.
 *  - black: luma trung bình < 18 theo từng giây.
 *  - low-motion: delta < 1,0 (hình gần như đứng yên dù chữ còn đổi) —
 *    tín hiệu tham khảo cho cổng sát nội dung, không tự chặn.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import { finiteProbeDurationSec } from "./finiteDuration.js";

const execFileAsync = promisify(execFile);

export const QA_FRAME_W = 270;
export const QA_FRAME_H = 480;
/** Ngưỡng trùng tuyệt đối: nhiễu nén H.264 trên khung đứng yên thật. */
export const DUPLICATE_MAX_DELTA = 0.08;
export const DUPLICATE_MAX_CHANGED_FRACTION = 0.0005;
/** Delta dưới mức này = hình gần như đứng yên (chỉ chữ/thanh nhỏ đổi). */
export const LOW_MOTION_MAX_DELTA = 1.0;
export const BLACK_MAX_LUMA = 18;

export interface QaFrameSample {
  /** Mốc giây đại diện của frame (giữa giây thứ i: i + 0.5). */
  timestampSec: number;
  meanLuma: number;
  black: boolean;
  /** Delta so với frame giây trước; null ở frame đầu. */
  deltaFromPrev: number | null;
  changedFractionFromPrev: number | null;
  duplicateOfPrev: boolean;
  lowMotion: boolean;
}

export interface FreezeSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface FrameSeriesAnalysis {
  sampledFrameCount: number;
  samples: QaFrameSample[];
  blackSeconds: number[];
  duplicateSeconds: number[];
  lowMotionSeconds: number[];
  freezeSegments: FreezeSegment[];
  freezeEvents: number;
  duplicatePairs: number;
  longestFreezeSec: number;
  frozenRatio: number;
  blackRatio: number;
  avgDelta: number | null;
  minDelta: number | null;
}

/** Mốc lấy mẫu 1 frame/giây: 90s -> 0.5, 1.5, ..., 89.5 (90 frame). */
export function sampleTimestamps1Fps(durationSec: number): number[] {
  const dur = Math.max(0.5, finiteProbeDurationSec(durationSec, 1));
  const count = Math.max(1, Math.ceil(dur - 0.001));
  const stamps: number[] = [];
  for (let i = 0; i < count; i++) {
    stamps.push(Number(Math.min(i + 0.5, Math.max(0.1, dur - 0.15)).toFixed(2)));
  }
  return stamps;
}

export function frameMeanLuma(frame: Buffer, width = QA_FRAME_W, height = QA_FRAME_H): number {
  const pixels = width * height;
  let sum = 0;
  for (let i = 0; i < pixels * 3; i += 3) {
    sum += 0.299 * frame[i]! + 0.587 * frame[i + 1]! + 0.114 * frame[i + 2]!;
  }
  return sum / pixels;
}

export function frameDelta(
  a: Buffer,
  b: Buffer,
  width = QA_FRAME_W,
  height = QA_FRAME_H
): { meanAbsDelta: number; changedFraction: number } {
  const pixels = width * height;
  let sum = 0;
  let changed = 0;
  for (let p = 0; p < pixels; p++) {
    const i = p * 3;
    const d =
      (Math.abs(a[i]! - b[i]!) + Math.abs(a[i + 1]! - b[i + 1]!) + Math.abs(a[i + 2]! - b[i + 2]!)) / 3;
    sum += d;
    if (d > 12) changed++;
  }
  return { meanAbsDelta: sum / pixels, changedFraction: changed / pixels };
}

/** Phân tích chuỗi frame RGB24 đã trích (thuần, test được không cần ffmpeg). */
export function analyzeFrameSeries(
  frames: Buffer[],
  durationSec: number,
  width = QA_FRAME_W,
  height = QA_FRAME_H
): FrameSeriesAnalysis {
  const stamps = sampleTimestamps1Fps(durationSec);
  const samples: QaFrameSample[] = frames.map((frame, i) => {
    const luma = frameMeanLuma(frame, width, height);
    const prev = i > 0 ? frames[i - 1]! : null;
    const delta = prev ? frameDelta(prev, frame, width, height) : null;
    const duplicate =
      delta !== null &&
      delta.meanAbsDelta < DUPLICATE_MAX_DELTA &&
      delta.changedFraction < DUPLICATE_MAX_CHANGED_FRACTION;
    return {
      timestampSec: stamps[i] ?? i + 0.5,
      meanLuma: Number(luma.toFixed(2)),
      black: luma < BLACK_MAX_LUMA,
      deltaFromPrev: delta ? Number(delta.meanAbsDelta.toFixed(3)) : null,
      changedFractionFromPrev: delta ? Number(delta.changedFraction.toFixed(5)) : null,
      duplicateOfPrev: duplicate,
      lowMotion: delta !== null && !duplicate && delta.meanAbsDelta < LOW_MOTION_MAX_DELTA,
    };
  });

  const freezeSegments: FreezeSegment[] = [];
  let runStart: number | null = null;
  for (let i = 1; i <= samples.length; i++) {
    const dup = i < samples.length && samples[i]!.duplicateOfPrev;
    if (dup && runStart === null) runStart = samples[i - 1]!.timestampSec;
    if (!dup && runStart !== null) {
      const endSec = samples[i - 1]!.timestampSec;
      const duration = Number((endSec - runStart).toFixed(2));
      // >=2s trùng liên tục mới là freeze; 1 cặp trùng là duplicate đơn lẻ.
      if (duration >= 2) freezeSegments.push({ startSec: runStart, endSec, durationSec: duration });
      runStart = null;
    }
  }
  const frozenSec = freezeSegments.reduce((a, s) => a + s.durationSec, 0);
  const deltas = samples.map((s) => s.deltaFromPrev).filter((d): d is number => d !== null);
  const blackSeconds = samples.filter((s) => s.black).map((s) => s.timestampSec);
  return {
    sampledFrameCount: samples.length,
    samples,
    blackSeconds,
    duplicateSeconds: samples.filter((s) => s.duplicateOfPrev).map((s) => s.timestampSec),
    lowMotionSeconds: samples.filter((s) => s.lowMotion).map((s) => s.timestampSec),
    freezeSegments,
    freezeEvents: freezeSegments.length,
    duplicatePairs: samples.filter((s) => s.duplicateOfPrev).length,
    longestFreezeSec: freezeSegments.length
      ? Math.max(...freezeSegments.map((s) => s.durationSec))
      : 0,
    frozenRatio: durationSec > 0 ? Number((frozenSec / durationSec).toFixed(3)) : 0,
    blackRatio: samples.length ? Number((blackSeconds.length / samples.length).toFixed(3)) : 0,
    avgDelta: deltas.length
      ? Number((deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(3))
      : null,
    minDelta: deltas.length ? Math.min(...deltas) : null,
  };
}

export interface ExtractedFrameSeries {
  frames: Buffer[];
  analysis: FrameSeriesAnalysis;
  /** File JPG đã giữ lại (frame lỗi + frame đại diện), giới hạn số lượng. */
  savedFramePaths: string[];
  extractMs: number;
  /** True khi chuỗi frame lấy từ cache dùng chung, không decode lại MP4. */
  cacheHit?: boolean;
}

type FrameSeriesParams = {
  mp4Path: string;
  durationSec: number;
  outDir?: string;
  maxProblemFrames?: number;
  maxReviewFrames?: number;
  timeoutMs?: number;
};

/**
 * Cache chuỗi frame theo danh tính file (path+size+mtime+duration).
 * deepInspect và visualFrameQa cùng cần chuỗi 1fps của một MP4; trước đây
 * mỗi nơi decode toàn bộ video một lượt riêng (đo thật: 19,6s + 41,7s cho
 * video 90s khi máy rảnh). Cache tối đa 2 entry vì mỗi entry 90 frame
 * 270x480 RGB24 ≈ 35MB. Promise được cache để hai caller song song
 * cũng chỉ decode một lần.
 */
const FRAME_SERIES_CACHE_MAX = 2;
const frameSeriesCache = new Map<string, Promise<ExtractedFrameSeries | null>>();

function frameSeriesCacheKey(params: FrameSeriesParams): string | null {
  try {
    const st = fs.statSync(params.mp4Path);
    return [
      path.resolve(params.mp4Path),
      st.size,
      Math.round(st.mtimeMs),
      Math.round(params.durationSec * 10),
    ].join("|");
  } catch {
    return null;
  }
}

export function clearFrameSeriesCacheForTests(): void {
  frameSeriesCache.clear();
}

export async function extractFrameSeries1Fps(
  params: FrameSeriesParams
): Promise<ExtractedFrameSeries | null> {
  const key = frameSeriesCacheKey(params);
  if (!key) return extractFrameSeries1FpsUncached(params);
  const hit = frameSeriesCache.get(key);
  if (hit) {
    const cached = await hit;
    if (!cached) return null;
    // Caller cần JPG mà entry cache chưa có (trích lần đầu không outDir):
    // trích lại có outDir để giữ đúng hợp đồng savedFramePaths.
    if (params.outDir && cached.savedFramePaths.length === 0) {
      return extractFrameSeries1FpsUncached(params);
    }
    let savedFramePaths = cached.savedFramePaths;
    if (params.outDir && savedFramePaths.length > 0) {
      fs.mkdirSync(params.outDir, { recursive: true });
      savedFramePaths = savedFramePaths.map((src) => {
        const dest = path.join(params.outDir!, path.basename(src));
        if (path.resolve(src) !== path.resolve(dest) && fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
        return dest;
      });
    }
    return { ...cached, savedFramePaths, extractMs: 0, cacheHit: true };
  }
  const pending = extractFrameSeries1FpsUncached(params);
  frameSeriesCache.set(key, pending);
  while (frameSeriesCache.size > FRAME_SERIES_CACHE_MAX) {
    const oldest = frameSeriesCache.keys().next().value as string;
    frameSeriesCache.delete(oldest);
  }
  const result = await pending;
  if (!result) frameSeriesCache.delete(key);
  return result;
}

/**
 * Trích 1 frame/giây trong MỘT lượt ffmpeg. Khi có outDir, cùng lượt đó
 * ghi JPG thu nhỏ; chỉ giữ frame lỗi (black/duplicate/freeze) tối đa
 * maxProblemFrames + frame đại diện rải đều tối đa maxReviewFrames,
 * còn lại xoá để artifact job không phình theo thời lượng.
 */
async function extractFrameSeries1FpsUncached(
  params: FrameSeriesParams
): Promise<ExtractedFrameSeries | null> {
  const started = Date.now();
  const frameBytes = QA_FRAME_W * QA_FRAME_H * 3;
  const expected = sampleTimestamps1Fps(params.durationSec).length;
  const tmpDir = params.outDir ? path.join(params.outDir, ".qa1fps-tmp") : null;
  if (tmpDir) fs.mkdirSync(tmpDir, { recursive: true });
  const vf = `fps=1,scale=${QA_FRAME_W}:${QA_FRAME_H}`;
  const args = tmpDir
    ? [
        "-y", "-v", "error", "-i", params.mp4Path,
        "-filter_complex", `[0:v]${vf},split=2[qa_raw][qa_jpg]`,
        "-map", "[qa_raw]", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
        "-map", "[qa_jpg]", "-q:v", "5", path.join(tmpDir, "t_%04d.jpg"),
      ]
    : [
        "-y", "-v", "error", "-i", params.mp4Path,
        "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1",
      ];
  let stdout: Buffer;
  try {
    const res = await execFileAsync(getFFmpegCommand(), args, {
      timeout: params.timeoutMs ?? Math.max(60_000, expected * 2_000),
      maxBuffer: frameBytes * (expected + 8) + 1024 * 1024,
      encoding: "buffer",
    });
    stdout = res.stdout as unknown as Buffer;
  } catch {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
    return null;
  }
  const frames: Buffer[] = [];
  for (let i = 0; i + frameBytes <= stdout.length; i += frameBytes) {
    frames.push(stdout.subarray(i, i + frameBytes));
  }
  if (frames.length === 0) {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
    return null;
  }
  // fps=1 có thể cho thừa/thiếu 1 frame ở biên; cắt về đúng số giây.
  const trimmed = frames.slice(0, Math.max(1, expected));
  const analysis = analyzeFrameSeries(trimmed, params.durationSec);

  const savedFramePaths: string[] = [];
  if (tmpDir && params.outDir) {
    const maxProblem = params.maxProblemFrames ?? 12;
    const maxReview = params.maxReviewFrames ?? 12;
    const problemIdx = new Set<number>();
    analysis.samples.forEach((s, i) => {
      if (s.black || s.duplicateOfPrev) problemIdx.add(i);
    });
    for (const seg of analysis.freezeSegments) {
      const idx = analysis.samples.findIndex((s) => s.timestampSec >= seg.startSec);
      if (idx >= 0) problemIdx.add(idx);
    }
    const reviewIdx = new Set<number>();
    const step = Math.max(1, Math.floor(trimmed.length / Math.max(1, maxReview)));
    for (let i = 0; i < trimmed.length && reviewIdx.size < maxReview; i += step) reviewIdx.add(i);
    if (trimmed.length > 0) reviewIdx.add(trimmed.length - 1);
    const keep = new Map<number, string>();
    [...problemIdx].slice(0, maxProblem).forEach((i) => keep.set(i, "problem"));
    [...reviewIdx].forEach((i) => {
      if (!keep.has(i)) keep.set(i, "review");
    });
    for (const [i, kind] of [...keep.entries()].sort((a, b) => a[0] - b[0])) {
      const src = path.join(tmpDir, `t_${String(i + 1).padStart(4, "0")}.jpg`);
      if (!fs.existsSync(src)) continue;
      const ts = analysis.samples[i]?.timestampSec ?? i + 0.5;
      const dest = path.join(
        params.outDir,
        `qa_${kind}_t_${String(ts).replace(".", "_")}s.jpg`
      );
      fs.renameSync(src, dest);
      savedFramePaths.push(dest);
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return { frames: trimmed, analysis, savedFramePaths, extractMs: Date.now() - started };
}
