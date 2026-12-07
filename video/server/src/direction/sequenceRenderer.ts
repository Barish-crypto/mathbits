/**
 * M30.1 directed sequence renderer (A10): DirectedSequence → per-shot cached clips →
 * xfade/concat assembly → FFmpegRenderer final step (subtitles + voice/music mix +
 * final encode). Targeted revisions re-render only the requested shots.
 */
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { resolveAdaptiveConcurrency } from "../perf/adaptiveConcurrency.js";
import { FFmpegRenderer } from "../rendering/ffmpegRenderer.js";
import type { RenderAudio, RenderJobConfig, RenderSubtitle } from "../rendering/types.js";
import {
  CROSSFADE_SEC,
  DISSOLVE_SEC,
  WHIP_SEC,
  ZOOM_THROUGH_SEC,
  buildXfadeChain,
  clipDurationsForXfade,
  xfadeNameFor,
} from "./editingEngine.js";
import {
  intermediateEncodeArgs,
  renderShotClip,
  resolveIntermediateEncoder,
  type IntermediateEncoder,
  type ShotClipResult,
  type ShotSafeZone,
} from "./shotRenderer.js";
import type { DirectedSequence, EditDecision, MotionClass, ProductionMode, TransitionKind } from "./types.js";

/** Hard cap on concurrent shot encodes regardless of hardware plan. */
export const MAX_SHOT_CONCURRENCY = 4;
export const LEGACY_SAFE_ZONE: ShotSafeZone = { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 };

export function resolveSafeZone(safeZone: ShotSafeZone | null | undefined): ShotSafeZone | undefined {
  return safeZone ?? undefined;
}

export const TRANSITION_SEC: Readonly<Record<TransitionKind, number>> = {
  hard_cut: 0,
  match_cut: 0,
  crossfade: CROSSFADE_SEC,
  dissolve: DISSOLVE_SEC,
  whip_left: WHIP_SEC,
  whip_right: WHIP_SEC,
  zoom_through: ZOOM_THROUGH_SEC,
  fade_black: CROSSFADE_SEC,
};

export interface DirectedRenderInput {
  sequence: DirectedSequence;
  audio: RenderAudio;
  subtitles: RenderSubtitle[];
  outputPath: string;
  width: number;
  height: number;
  fps: number;
  workDir: string;
  onProgress?: (pct: number) => void;
  concurrency?: number;
  /** Intermediate encoder; default resolveIntermediateEncoder() (runtime NVENC probe). */
  encoder?: IntermediateEncoder;
  /**
   * Opt-in darkening boxes (LEGACY_SAFE_ZONE). Off by default: burned-in captions
   * carry their own box, and full-width bands leave hard horizontal edges on photos.
   */
  safeZone?: ShotSafeZone | null;
  proceduralRenderScale?: number;
  /** Virtual-camera canvas multiple (default 2×); 1.5 measured ~40% faster per perspective shot. */
  cameraSupersample?: number;
}

export interface DirectedClipInfo {
  shotId: string;
  clipPath: string;
  motionClass: MotionClass;
  productionMode: ProductionMode;
  plannedProductionMode: ProductionMode;
  encoder: IntermediateEncoder;
  renderMs: number;
  cacheHit: boolean;
  filterHash: string;
  frames: number;
  attempts: string[];
}

export interface DirectedRenderResult {
  outputPath: string;
  clips: DirectedClipInfo[];
  decisions: EditDecision[];
  clipsMs: number;
  assemblyMs: number;
  finishMs: number;
  totalMs: number;
  encoderSummary: { intermediate: Record<string, number>; assembly: IntermediateEncoder; final: string; concurrency: number };
  peakRssMb: number;
  manifestPath: string;
}

export interface RerenderResult extends DirectedRenderResult {
  rerendered: string[];
  reused: string[];
  rollbackPath: string;
  version: number;
}

// ───────────────────────── Edit decisions ─────────────────────────

/**
 * Frame-quantised EditDecisions from the director's shots. Cuts land on planned shot
 * starts (fallback: proportional durations), the last shot ends at totalSec, and a
 * transition is shortened (or demoted to a hard cut) when it would not fit either side.
 */
export function editDecisionsForSequence(sequence: Pick<DirectedSequence, "shots" | "totalSec">, fps: number): EditDecision[] {
  const shots = sequence.shots;
  const n = shots.length;
  if (!n) return [];
  const sumDur = shots.reduce((a, s) => a + (Number.isFinite(s.durationSec) && s.durationSec > 0 ? s.durationSec : 0), 0);
  const totalSec = Number.isFinite(sequence.totalSec) && sequence.totalSec > 0 ? sequence.totalSec : sumDur;
  const totalFrames = Math.max(n, Math.round(totalSec * fps));
  let starts = shots.map((s, i) => (i === 0 ? 0 : Math.round(s.startSec * fps)));
  const usable = shots.every((s) => Number.isFinite(s.startSec)) && starts.every((f, i) => i === 0 || f > starts[i - 1]!) && starts[n - 1]! < totalFrames;
  if (!usable) {
    let acc = 0;
    starts = shots.map((s) => {
      const f = Math.round((acc / (sumDur || n)) * totalFrames);
      acc += sumDur ? (Number.isFinite(s.durationSec) && s.durationSec > 0 ? s.durationSec : 0) : 1;
      return f;
    });
    for (let i = 1; i < n; i++) starts[i] = Math.max(starts[i]!, starts[i - 1]! + 1);
  }
  const frames = starts.map((f, i) => (i + 1 < n ? starts[i + 1]! : totalFrames) - f);
  return shots.map((s, i) => {
    let kind: TransitionKind = i === 0 ? "hard_cut" : s.transitionIn;
    let td = i === 0 || xfadeNameFor(kind) === null ? 0 : Math.round((TRANSITION_SEC[kind] ?? CROSSFADE_SEC) * fps);
    const notes = [i === 0 ? "first shot" : `director transitionIn=${s.transitionIn}`];
    if (td > 0) {
      const room = Math.min(frames[i - 1]!, frames[i]!) - 1;
      if (td > room) {
        notes.push(room >= 2 ? `transition shortened ${td}f→${room}f` : `${kind} → hard_cut (no room)`);
        td = room >= 2 ? room : 0;
        if (!td) kind = "hard_cut";
      }
    }
    return {
      shotId: s.shotId,
      startSec: starts[i]! / fps,
      durationSec: frames[i]! / fps,
      transitionIn: kind,
      transitionSec: td / fps,
      reason: notes.join("; "),
    };
  });
}

// ───────────────────────── Helpers ─────────────────────────

/**
 * Runs tasks with at most `limit` in flight; results keep input order. `order` (a
 * permutation of indices) sets dispatch order, e.g. longest-first.
 */
export async function mapBounded<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>, order?: number[]): Promise<R[]> {
  const out: R[] = new Array(items.length);
  const queue = order && order.length === items.length ? [...order] : items.map((_, i) => i);
  let next = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < queue.length) {
      const i = queue[next++]!;
      out[i] = await fn(items[i]!, i);
    }
  });
  await Promise.all(workers);
  return out;
}

/**
 * Relative render cost per output second, measured at 1080×1920 on the Xeon host
 * (procedural raster ≈ 4, perspective camera ≈ 2.1, 2.5D layers ≈ 1.6, stock ≈ 1).
 */
const COST_PER_SEC: Readonly<Record<ProductionMode, number>> = {
  procedural_3d: 4,
  hybrid: 5,
  "2d_composition": 2.1,
  "2_5d_layered": 1.6,
  stock_composite: 1,
};

/** Longest-processing-time-first dispatch order (shortens the critical path under a bounded pool). */
export function longestFirstOrder(modes: ProductionMode[], durations: number[]): number[] {
  return modes
    .map((m, i) => ({ i, cost: (COST_PER_SEC[m] ?? 2) * (durations[i] ?? 1) }))
    .sort((a, b) => b.cost - a.cost || a.i - b.i)
    .map((x) => x.i);
}

export function resolveShotConcurrency(requested?: number): number {
  const base = Number.isFinite(requested) && (requested as number) > 0 ? Math.floor(requested as number) : resolveAdaptiveConcurrency().sceneConcurrency;
  return Math.max(1, Math.min(MAX_SHOT_CONCURRENCY, base));
}

function rssSampler(): { stop: () => number } {
  let peak = process.memoryUsage().rss;
  const timer = setInterval(() => {
    peak = Math.max(peak, process.memoryUsage().rss);
  }, 200);
  timer.unref?.();
  return {
    stop: () => {
      clearInterval(timer);
      peak = Math.max(peak, process.memoryUsage().rss);
      return Math.round((peak / (1024 * 1024)) * 10) / 10;
    },
  };
}

async function assemble(clips: string[], decisions: EditDecision[], fps: number, encoder: IntermediateEncoder, outPath: string): Promise<IntermediateEncoder> {
  const totalFrames = Math.round(decisions.reduce((a, d) => a + d.durationSec, 0) * fps);
  const fc = `${buildXfadeChain(decisions, { fps })}`;
  const run = (enc: IntermediateEncoder) =>
    trackedExecFile(
      getFFmpegCommand(),
      [
        "-y", "-hide_banner", "-v", "error",
        ...clips.flatMap((c) => ["-i", c]),
        "-filter_complex", `${fc.replace(/\[vout\]$/, "")},format=yuv420p[vout]`,
        "-map", "[vout]",
        ...intermediateEncodeArgs(enc, fps),
        "-frames:v", String(totalFrames),
        "-an", outPath,
      ],
      { timeout: 600_000 }
    );
  try {
    await run(encoder);
    return encoder;
  } catch (e) {
    if (encoder !== "h264_nvenc") throw e;
    await run("libx264");
    return "libx264";
  }
}

// ───────────────────────── Render ─────────────────────────

async function renderInternal(input: DirectedRenderInput, force: ReadonlySet<string>): Promise<DirectedRenderResult> {
  const t0 = Date.now();
  const rss = rssSampler();
  try {
    const { sequence, width, height, workDir } = input;
    const fps = Math.round(input.fps > 0 ? input.fps : 30);
    if (!sequence.shots.length) throw new Error("renderDirectedSequence: sequence has no shots");
    fs.mkdirSync(workDir, { recursive: true });
    fs.mkdirSync(path.dirname(path.resolve(input.outputPath)), { recursive: true });

    const decisions = editDecisionsForSequence(sequence, fps);
    const renderDurs = clipDurationsForXfade(decisions);
    const encoder = input.encoder ?? (await resolveIntermediateEncoder());
    const concurrency = resolveShotConcurrency(input.concurrency);
    const safeZone = resolveSafeZone(input.safeZone);
    let done = 0;
    const order = longestFirstOrder(sequence.shots.map((s) => s.productionMode), renderDurs);
    const results: ShotClipResult[] = await mapBounded(
      sequence.shots,
      concurrency,
      async (shot, i) => {
        const r = await renderShotClip(shot, sequence.style, {
          outW: width,
          outH: height,
          fps,
          durationSec: renderDurs[i]!,
          workDir,
          encoder,
          safeZone,
          force: force.has(shot.shotId),
          proceduralRenderScale: input.proceduralRenderScale,
          cameraSupersample: input.cameraSupersample,
        });
        done++;
        input.onProgress?.(Math.round((done / sequence.shots.length) * 70));
        return r;
      },
      order
    );
    const clipsMs = Date.now() - t0;

    const tA = Date.now();
    const assembled = path.join(workDir, "assembled.mp4");
    const assemblyEncoder = await assemble(results.map((r) => r.clipPath), decisions, fps, encoder, assembled);
    const assemblyMs = Date.now() - tA;
    input.onProgress?.(80);

    const tF = Date.now();
    const totalSec = Math.round(decisions.reduce((a, d) => a + d.durationSec, 0) * fps) / fps;
    const finishDir = path.join(workDir, "finish");
    fs.mkdirSync(finishDir, { recursive: true });
    const fin = await new FFmpegRenderer().finishAssembledVideo({
      videoPath: assembled,
      audio: { ...input.audio, timelineSec: input.audio.timelineSec ?? totalSec },
      subtitles: input.subtitles,
      outputPath: input.outputPath,
      width,
      height,
      fps,
      tempDir: finishDir,
      fallbackTimelineSec: totalSec,
      exactDurationSec: totalSec,
    });
    const finishMs = Date.now() - tF;
    input.onProgress?.(100);

    const clips: DirectedClipInfo[] = results.map((r, i) => ({
      shotId: sequence.shots[i]!.shotId,
      clipPath: r.clipPath,
      motionClass: r.motionClass,
      productionMode: r.productionMode,
      plannedProductionMode: sequence.shots[i]!.productionMode,
      encoder: r.encoder,
      renderMs: r.renderMs,
      cacheHit: r.cacheHit,
      filterHash: r.filterHash,
      frames: r.frames,
      attempts: r.attempts,
    }));
    const intermediate: Record<string, number> = {};
    for (const c of clips) intermediate[c.encoder] = (intermediate[c.encoder] ?? 0) + 1;
    const peakRssMb = rss.stop();
    const result: DirectedRenderResult = {
      outputPath: input.outputPath,
      clips,
      decisions,
      clipsMs,
      assemblyMs,
      finishMs,
      totalMs: Date.now() - t0,
      encoderSummary: { intermediate, assembly: assemblyEncoder, final: fin.videoCodec, concurrency },
      peakRssMb,
      manifestPath: path.join(workDir, "render_manifest.json"),
    };
    fs.writeFileSync(
      result.manifestPath,
      JSON.stringify(
        {
          version: "m30.1",
          jobId: sequence.jobId,
          renderedAt: new Date().toISOString(),
          outputPath: result.outputPath,
          size: { width, height, fps },
          totalSec,
          decisions,
          clips,
          timings: { clipsMs, assemblyMs, finishMs, totalMs: result.totalMs },
          encoderSummary: result.encoderSummary,
          peakRssMb,
        },
        null,
        2
      )
    );
    return result;
  } finally {
    rss.stop();
  }
}

export async function renderDirectedSequence(input: DirectedRenderInput): Promise<DirectedRenderResult> {
  return renderInternal(input, new Set());
}

/**
 * Re-renders only `shotIds` (others come from the shot cache), reassembles and finishes.
 * The previous final is first copied to `<dir>/final.v<version>.mp4` for rollback.
 */
export async function rerenderShots(
  input: DirectedRenderInput & { shotIds: string[]; previousOutputPath: string; version: number }
): Promise<RerenderResult> {
  const known = new Set(input.sequence.shots.map((s) => s.shotId));
  const unknown = input.shotIds.filter((id) => !known.has(id));
  if (unknown.length) throw new Error(`rerenderShots: unknown shotIds ${unknown.join(", ")}`);
  if (!fs.existsSync(input.previousOutputPath)) throw new Error(`rerenderShots: previous output missing: ${input.previousOutputPath}`);
  const rollbackPath = path.join(path.dirname(path.resolve(input.previousOutputPath)), `final.v${input.version}.mp4`);
  if (path.resolve(rollbackPath) !== path.resolve(input.previousOutputPath)) fs.copyFileSync(input.previousOutputPath, rollbackPath);
  const res = await renderInternal(input, new Set(input.shotIds));
  return {
    ...res,
    rerendered: res.clips.filter((c) => !c.cacheHit).map((c) => c.shotId),
    reused: res.clips.filter((c) => c.cacheHit).map((c) => c.shotId),
    rollbackPath,
    version: input.version,
  };
}

// ───────────────────────── Job routing ─────────────────────────

export function isDirectedConfig(config: RenderJobConfig): config is RenderJobConfig & { directed: NonNullable<RenderJobConfig["directed"]> } {
  const d = config.directed;
  return !!d && typeof d.workDir === "string" && !!d.sequence && Array.isArray(d.sequence.shots) && d.sequence.shots.length > 0;
}

export function directedInputFromConfig(config: RenderJobConfig, onProgress?: (pct: number) => void): DirectedRenderInput {
  if (!isDirectedConfig(config)) throw new Error("render config has no directed sequence");
  return {
    sequence: config.directed.sequence,
    audio: config.audio,
    subtitles: config.subtitles,
    outputPath: config.outputPath,
    width: config.width,
    height: config.height,
    fps: config.fps,
    workDir: config.directed.workDir,
    onProgress,
  };
}
