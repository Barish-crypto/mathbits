/**
 * M30.1 shot renderer (A10): one ShotSpec → one graded intermediate clip of an exact
 * frame count, cached by content hash so unchanged shots are reused on revision.
 *
 * Stills go through buildCompositionGraph (virtual camera / 2.5D layers), procedural
 * shots through the M19 rasteriser, video assets through stock_composite. Every FFmpeg
 * failure walks down a fallback ladder and the result reports the motion class that was
 * actually rendered (never the planned one).
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { getFFmpegCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { logger } from "../utils/logger.js";
import { buildCompositionGraph } from "./sceneComposer.js";
import { cameraPathForShot, compileCameraFor2D, compileCameraWithStrategy, evaluateCamera } from "./virtualCamera.js";
import { gradeFilter, shotGradeIntensity } from "./styleProfiles.js";
import { DEFAULT_RENDER_SCALE, buildConceptScene, cameraForMovement, parsePalette, worldAt } from "./proceduralShot.js";
import { renderTrue3dFrame } from "../virtualProduction/renderTrue3d.js";
import {
  ALGO_MOTION_FPS,
  motionProfileFor,
  readAlgorithmTimeline,
  renderAlgorithmTimelineMp4,
  timelinePathForPoster,
} from "./algorithmViz.js";
import type { TimelineFrame } from "../virtualProduction/types.js";
import type { CameraPath, MotionClass, ProductionMode, ShotAssetRef, ShotSpec, StyleProfile } from "./types.js";

export type IntermediateEncoder = "libx264" | "h264_nvenc";

export interface ShotSafeZone {
  topPct: number;
  bottomPct: number;
  sidePct: number;
}

export interface ShotRenderOptions {
  outW: number;
  outH: number;
  fps: number;
  /** Render length including the outgoing xfade overlap. */
  durationSec: number;
  workDir: string;
  encoder?: IntermediateEncoder;
  overlay?: { text?: string; style?: "title" | "caption_safe" | "none" };
  safeZone?: ShotSafeZone;
  /** Ignore the cache and re-render (targeted revisions). */
  force?: boolean;
  /** Procedural raster scale (proceduralShot renderScale); default full size. */
  proceduralRenderScale?: number;
  /** Virtual-camera working canvas multiple; default = virtualCamera's (2× for perspective). */
  cameraSupersample?: number;
}

export interface ShotClipResult {
  clipPath: string;
  motionClass: MotionClass;
  productionMode: ProductionMode;
  encoder: IntermediateEncoder;
  renderMs: number;
  cacheHit: boolean;
  filterHash: string;
  frames: number;
  /** Plan labels tried, in order, with the outcome (evidence for QA / manifest). */
  attempts: string[];
}

const FFMPEG_TIMEOUT_MS = 300_000;
const CACHE_VERSION = 1;
/** libx264 preset for intermediates (re-encoded by assembly + final pass). */
export const X264_INTERMEDIATE_PRESET = "veryfast";
export const INTERMEDIATE_CRF = 18;

// ───────────────────────── Encoders ─────────────────────────

export function intermediateEncodeArgs(encoder: IntermediateEncoder, fps: number): string[] {
  if (encoder === "h264_nvenc") {
    return [
      "-c:v", "h264_nvenc", "-preset", "p4", "-tune", "hq", "-rc", "vbr", "-cq", "19", "-b:v", "0",
      "-pix_fmt", "yuv420p", "-r", String(fps),
    ];
  }
  return [
    "-c:v", "libx264", "-preset", X264_INTERMEDIATE_PRESET, "-crf", String(INTERMEDIATE_CRF),
    "-pix_fmt", "yuv420p", "-r", String(fps),
  ];
}

let nvencProbe: Promise<boolean> | undefined;

/** One tiny NVENC encode per process; the result is cached. */
export function probeNvenc(): Promise<boolean> {
  nvencProbe ??= trackedExecFile(
    getFFmpegCommand(),
    ["-hide_banner", "-v", "error", "-f", "lavfi", "-i", "color=c=black:s=256x256:r=30:d=0.2", "-c:v", "h264_nvenc", "-preset", "p4", "-f", "null", "-"],
    { timeout: 30_000 }
  ).then(
    () => true,
    () => false
  );
  return nvencProbe;
}

export function resetNvencProbeForTests(value?: boolean): void {
  nvencProbe = value === undefined ? undefined : Promise.resolve(value);
}

/**
 * Measured on Xeon E5-2680 v4 + GTX 1660, 6-shot 15s 1080×1920 sequence (sequenceRenderer
 * benchmark, final libx264): total 22.4s libx264 vs 21.3s h264_nvenc intermediates. Shot
 * clips are filter-bound (same time either way); NVENC wins ~0.9s on assembly. So "auto"
 * prefers NVENC when the runtime probe succeeds.
 */
export const AUTO_PREFERS_NVENC = true;

/** DIRECTED_INTERMEDIATE_ENCODER = auto (default) | libx264 | h264_nvenc. */
export async function resolveIntermediateEncoder(env: NodeJS.ProcessEnv = process.env): Promise<IntermediateEncoder> {
  const want = String(env.DIRECTED_INTERMEDIATE_ENCODER ?? "auto").trim().toLowerCase();
  if (want === "libx264") return "libx264";
  if (want === "h264_nvenc" || (want === "auto" && AUTO_PREFERS_NVENC)) {
    return (await probeNvenc()) ? "h264_nvenc" : "libx264";
  }
  return "libx264";
}

// ───────────────────────── Filters ─────────────────────────

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

export function frameCountFor(durationSec: number, fps: number): number {
  const d = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 2;
  return Math.max(1, Math.round(d * fps));
}

function escapeDrawText(s: string): string {
  return s
    .replace(/\\/g, "")
    .replace(/:/g, " ")
    .replace(/'/g, "")
    .replace(/%/g, "")
    .replace(/\n/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 42);
}

export function safeZoneBoxes(w: number, h: number, safe: ShotSafeZone): string[] {
  const topPct = Number.isFinite(safe.topPct) ? safe.topPct : 0.12;
  const bottomPct = Number.isFinite(safe.bottomPct) ? safe.bottomPct : 0.2;
  const topH = Math.floor(h * topPct);
  const botH = Math.floor(h * bottomPct);
  return [
    `drawbox=x=0:y=0:w=${w}:h=${topH}:color=black@0.18:t=fill`,
    `drawbox=x=0:y=${h - botH}:w=${w}:h=${botH}:color=black@0.22:t=fill`,
  ];
}

export const DEFAULT_BRAND_WATERMARK = "@xnct.official";

/**
 * Centered bottom brand watermark (`@xnct.official`) scaled proportionally for 9:16 video.
 * Placed cleanly in the bottom margin (y ≈ 94.5% of height, 30px at 1080×1920)
 * so it stays balanced and never overlaps algorithm/domain boards.
 * Set BRAND_WATERMARK_HANDLE=off (or empty) to disable.
 */
function resolveWatermarkFontFile(): string | null {
  const candidates = [
    process.env.FFMPEG_DRAWTEXT_FONT,
    "C:/Windows/Fonts/arial.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
  ].filter((p): p is string => Boolean(p));
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
    }
  }
  return null;
}

export function brandWatermarkFilter(
  h: number,
  handleRaw = process.env.BRAND_WATERMARK_HANDLE ?? DEFAULT_BRAND_WATERMARK
): string | null {
  const raw = String(handleRaw ?? "").trim();
  if (!raw || /^(off|none|false|0)$/i.test(raw)) return null;
  const text = escapeDrawText(raw);
  if (!text) return null;
  const size = Math.max(14, Math.round((30 * h) / 1920));
  const y = Math.max(0, h - Math.round(h * 0.055));
  const font = resolveWatermarkFontFile();
  const fontPart = font ? `fontfile='${font}':` : "";
  return `drawtext=${fontPart}text='${text}':fontcolor=white@0.85:fontsize=${size}:borderw=2:bordercolor=black@0.65:shadowcolor=black@0.45:shadowx=0:shadowy=2:x=(w-text_w)/2:y=${y}`;
}

function drawTextFilter(opts: ShotRenderOptions, h: number): string | null {
  const parts: string[] = [];
  const ov = opts.overlay;
  if (ov && ov.style && ov.style !== "none" && ov.text) {
    const text = escapeDrawText(ov.text);
    if (text) {
      const safe = opts.safeZone ?? { topPct: 0.12, bottomPct: 0.22, sidePct: 0.06 };
      const y = ov.style === "title" ? Math.floor(h * (safe.topPct + 0.08)) : Math.floor(h * (1 - safe.bottomPct - 0.12));
      const size = Math.max(12, Math.round((48 * h) / 1920));
      parts.push(`drawtext=text='${text}':fontcolor=white:fontsize=${size}:borderw=3:bordercolor=black@0.55:x=(w-text_w)/2:y=${y}`);
    }
  }
  const wm = brandWatermarkFilter(h);
  if (wm) parts.push(wm);
  return parts.length ? parts.join(",") : null;
}

/** MathBits algorithm / M4.2 domain board — keep lavfi colors as authored (no rim-light grade). */
export function isAlgorithmVizPrimary(shot: Pick<ShotSpec, "visualAssets">): boolean {
  const a = shot.visualAssets?.[0];
  return !!(a && (a.provider === "algorithm_viz" || a.provider === "domain_viz"));
}

/** grade_intensity:x / grade_intensity=x in renderingInstructions overrides the purpose default. */
export function gradeIntensityFor(shot: Pick<ShotSpec, "narrativePurpose" | "renderingInstructions" | "visualAssets">): number {
  if (isAlgorithmVizPrimary(shot)) return 0;
  for (const ins of shot.renderingInstructions ?? []) {
    const m = /grade_intensity\s*[:=]\s*([0-9]*\.?[0-9]+)/i.exec(String(ins));
    if (m) {
      const v = Number(m[1]);
      if (Number.isFinite(v)) return Math.min(1, Math.max(0, v));
    }
  }
  return shotGradeIntensity(shot.narrativePurpose);
}

/** grade → safe-zone boxes → optional drawtext → yuv420p → exactly `frames` frames. */
function finishingChain(grade: string, zones: string[], drawText: string | null, frames: number): string {
  return [grade, ...zones, drawText ?? "", "format=yuv420p", `trim=end_frame=${frames}`, "setpts=PTS-STARTPTS"]
    .filter(Boolean)
    .join(",");
}

/**
 * Slower copy of a camera path for the 2.5D background plane: every keyframe moves
 * `factor` of the way from the first keyframe, then is clamped to a valid window.
 */
export function backgroundCameraPath(cam: CameraPath, factor = 0.4): CameraPath {
  const kfs = [...cam.keyframes].sort((a, b) => a.t - b.t);
  const k0 = kfs[0];
  if (!k0) return cam;
  const r0 = k0.rotationDeg ?? 0;
  const raw = kfs.map((k) => {
    const out = {
      ...k,
      cx: k0.cx + (k.cx - k0.cx) * factor,
      cy: k0.cy + (k.cy - k0.cy) * factor,
      zoom: Math.max(1, k0.zoom) * Math.pow(Math.max(1, k.zoom) / Math.max(1, k0.zoom), factor),
    };
    if (k.rotationDeg !== undefined) out.rotationDeg = r0 + (k.rotationDeg - r0) * factor;
    return out;
  });
  const tmp: CameraPath = { movement: cam.movement, keyframes: raw, motionClass: cam.motionClass };
  return { ...tmp, keyframes: raw.map((k) => ({ ...evaluateCamera(tmp, k.t), t: k.t, easing: k.easing })) };
}

// ───────────────────────── Plans ─────────────────────────

interface Plan {
  label: string;
  /** FFmpeg args before encoder/output (inputs + filters). `{TEXT}` variants handled by caller. */
  args: string[];
  /** Same args with drawtext removed (null when the plan has no text). */
  argsNoText: string[] | null;
  motionClass: MotionClass;
  productionMode: ProductionMode;
  /** Runs before the FFmpeg call (procedural raster). Returns extra inputs already in args. */
  prepare?: () => Promise<void>;
  cacheKey: unknown;
  /** Source file that must decode before this plan is attempted. */
  asset?: string;
}

const STILL_KINDS: ReadonlySet<ShotAssetRef["kind"]> = new Set(["photo", "ai_image", "svg"]);

function primaryAsset(shot: ShotSpec): ShotAssetRef | undefined {
  return (shot.visualAssets ?? []).find((a) => a && typeof a.localPath === "string" && a.localPath.trim() && fs.existsSync(a.localPath));
}

function stillInput(file: string, fps: number, dur: number): string[] {
  return ["-loop", "1", "-framerate", String(fps), "-t", dur.toFixed(6), "-i", file];
}

function videoInput(file: string, dur: number): string[] {
  return ["-stream_loop", "-1", "-t", dur.toFixed(6), "-i", file];
}

interface Ctx {
  shot: ShotSpec;
  style: StyleProfile;
  opts: ShotRenderOptions;
  outW: number;
  outH: number;
  fps: number;
  frames: number;
  dur: number;
  grade: string;
  zones: string[];
  drawText: string | null;
  clipDir: string;
}

function graphPlan(
  c: Ctx,
  label: string,
  inputs: string[],
  filterComplex: string,
  motionClass: MotionClass,
  productionMode: ProductionMode,
  cacheKey: unknown
): Plan {
  const mk = (text: string | null) => [
    ...inputs,
    "-filter_complex",
    `${filterComplex};[vcomp]${finishingChain(c.grade, c.zones, text, c.frames)}[vout]`,
    "-map",
    "[vout]",
  ];
  return {
    label,
    args: mk(c.drawText),
    argsNoText: c.drawText ? mk(null) : null,
    motionClass,
    productionMode,
    cacheKey,
  };
}

function simplePlan(c: Ctx, label: string, inputs: string[], vf: string, productionMode: ProductionMode): Plan {
  const mk = (text: string | null) => [...inputs, "-vf", [vf, finishingChain(c.grade, c.zones, text, c.frames)].join(","), "-map", "0:v"];
  return { label, args: mk(c.drawText), argsNoText: c.drawText ? mk(null) : null, motionClass: "static", productionMode, cacheKey: label };
}

function cameraFor(c: Ctx): CameraPath {
  return c.shot.camera && Array.isArray(c.shot.camera.keyframes) && c.shot.camera.keyframes.length >= 2
    ? c.shot.camera
    : cameraPathForShot(c.shot);
}

function compileCamera(c: Ctx, camPath: CameraPath) {
  const base = { durationSec: c.dur, fps: c.fps, outW: c.outW, outH: c.outH };
  return c.opts.cameraSupersample ? compileCameraWithStrategy(camPath, { ...base, supersample: c.opts.cameraSupersample }) : compileCameraFor2D(camPath, base);
}

function stillComposition(c: Ctx, file: string, mode: "2d_composition" | "2_5d_layered"): Plan {
  const camPath = cameraFor(c);
  const camera = compileCamera(c, camPath);
  const backgroundCamera =
    mode === "2_5d_layered"
      ? compileCameraWithStrategy(backgroundCameraPath(camPath), { durationSec: c.dur, fps: c.fps, outW: c.outW, outH: c.outH, supersample: 1 })
      : undefined;
  const g = buildCompositionGraph({
    mode,
    composition: c.shot.composition,
    camera,
    backgroundCamera,
    outW: c.outW,
    outH: c.outH,
    fps: c.fps,
    durationSec: c.dur,
    atmosphere: c.shot.atmosphere,
    depthOfField: c.shot.depthOfField,
  });
  return { ...graphPlan(c, mode, stillInput(file, c.fps, c.dur), g.filterComplex, g.motionClass, mode, { mode, g: g.filterComplex }), asset: file };
}

function proceduralPlan(c: Ctx, existingClip?: string): Plan {
  const shot = c.shot;
  const scale = c.opts.proceduralRenderScale;
  const palette = shot.colorPalette?.length ? shot.colorPalette : c.style.palette;
  const key = { movement: shot.cameraMovement, palette, label: shot.shotId, scale, w: c.outW, h: c.outH, frames: c.frames, fps: c.fps };
  const plateHash = createHash("sha1").update(JSON.stringify(key)).digest("hex").slice(0, 12);
  const platePath = existingClip ?? path.join(c.clipDir, `${shot.shotId}_plate_${plateHash}.mp4`);
  const g = buildCompositionGraph({
    mode: "procedural_3d",
    composition: shot.composition,
    camera: { filter: "null", workW: c.outW, workH: c.outH, motionClass: "true_3d", description: "procedural" },
    outW: c.outW,
    outH: c.outH,
    fps: c.fps,
    durationSec: c.dur,
    atmosphere: shot.atmosphere,
    depthOfField: shot.depthOfField,
  });
  const plan = graphPlan(c, existingClip ? "procedural_passthrough" : "procedural_3d", videoInput(platePath, c.dur), g.filterComplex, "true_3d", "procedural_3d", { proc: key, existingClip, g: g.filterComplex });
  if (existingClip) {
    plan.asset = existingClip;
  } else {
    plan.prepare = async () => {
      if (fs.existsSync(platePath) && fs.statSync(platePath).size > 0) return;
      await renderProceduralPlate({ outPath: platePath, frames: c.frames, fps: c.fps, outW: c.outW, outH: c.outH, movement: shot.cameraMovement, palette, label: shot.shotId, renderScale: scale });
    };
  }
  return plan;
}

// ───────────────────────── Procedural raster (worker thread) ─────────────────────────

interface RasterJob {
  m30ProceduralRaster: true;
  rawPath: string;
  frames: number;
  /** Frame range [startFrame, endFrame) written at its byte offset in a pre-sized file. */
  startFrame: number;
  endFrame: number;
  fps: number;
  renderW: number;
  renderH: number;
  movement: ShotSpec["cameraMovement"];
  palette: string[];
  label: string;
}

/** Workers per procedural raster (frames are independent; the scene is deterministic). */
export const PROCEDURAL_RASTER_WORKERS = 4;

/** Same per-frame loop as proceduralShot.renderProceduralShot, writing raw rgb24 at fixed offsets. */
function rasterToFile(job: RasterJob): void {
  const scene = buildConceptScene(parsePalette(job.palette), job.label);
  const frameBytes = job.renderW * job.renderH * 3;
  const fd = fs.openSync(job.rawPath, "r+");
  try {
    for (let i = job.startFrame; i < job.endFrame; i++) {
      const u = job.frames > 1 ? i / (job.frames - 1) : 0;
      const camera = cameraForMovement(job.movement, u);
      const timeSec = i / job.fps;
      const frame: TimelineFrame = { index: i, timeSec, shotId: job.label, shotLocalT: u, camera };
      const buf = renderTrue3dFrame(worldAt(scene, timeSec, camera), frame, job.renderW, job.renderH);
      fs.writeSync(fd, buf, 0, buf.length, i * frameBytes);
    }
  } finally {
    fs.closeSync(fd);
  }
}

if (!isMainThread && (workerData as Partial<RasterJob> | null)?.m30ProceduralRaster) {
  try {
    rasterToFile(workerData as RasterJob);
    parentPort?.postMessage({ ok: true });
  } catch (e) {
    parentPort?.postMessage({ ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Last raster mode used ("worker" keeps the event loop free for concurrent FFmpeg shots). */
export let lastProceduralRasterMode: "worker" | "main_thread" | undefined;

function rasterInWorker(job: RasterJob): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };
    const w = new Worker(new URL(import.meta.url), { workerData: job });
    w.once("message", (m: { ok: boolean; error?: string }) => done(m.ok ? undefined : new Error(m.error ?? "raster failed")));
    w.once("error", (e) => done(e));
    w.once("exit", (code) => done(code === 0 ? undefined : new Error(`raster worker exited with code ${code}`)));
  });
}

/**
 * Procedural plate: raster in a worker thread (synchronous JS would otherwise block every
 * other shot's FFmpeg completion), encode on the main thread through trackedExecFile so
 * job cancel can kill it. Falls back to an in-thread raster if the worker cannot start.
 */
async function renderProceduralPlate(o: {
  outPath: string;
  frames: number;
  fps: number;
  outW: number;
  outH: number;
  movement: ShotSpec["cameraMovement"];
  palette: string[];
  label: string;
  renderScale?: number;
}): Promise<void> {
  const scale = Math.min(1, Math.max(0.1, o.renderScale ?? DEFAULT_RENDER_SCALE));
  const renderW = even(o.outW * scale);
  const renderH = even(o.outH * scale);
  const rawPath = `${o.outPath}.${process.pid}.${Date.now()}.rgb`;
  const job: RasterJob = {
    m30ProceduralRaster: true, rawPath, frames: o.frames, startFrame: 0, endFrame: o.frames,
    fps: o.fps, renderW, renderH, movement: o.movement, palette: o.palette, label: o.label,
  };
  const tmp = `${o.outPath}.tmp.mp4`;
  try {
    const fd = fs.openSync(rawPath, "w");
    fs.ftruncateSync(fd, o.frames * renderW * renderH * 3);
    fs.closeSync(fd);
    const k = Math.max(1, Math.min(PROCEDURAL_RASTER_WORKERS, Math.ceil(o.frames / 8)));
    const chunks = Array.from({ length: k }, (_, i) => ({
      ...job,
      startFrame: Math.floor((i * o.frames) / k),
      endFrame: Math.floor(((i + 1) * o.frames) / k),
    }));
    try {
      await Promise.all(chunks.map((ch) => rasterInWorker(ch)));
      lastProceduralRasterMode = "worker";
    } catch (e) {
      logger.warn("procedural raster worker failed — rastering on the main thread", { error: shortErr(e) });
      rasterToFile(job);
      lastProceduralRasterMode = "main_thread";
    }
    const vf = renderW === o.outW && renderH === o.outH ? "format=yuv420p" : `scale=${o.outW}:${o.outH}:flags=lanczos,format=yuv420p`;
    await ffmpeg([
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${renderW}x${renderH}`, "-framerate", String(o.fps), "-i", rawPath,
      "-vf", vf, "-frames:v", String(o.frames),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", tmp,
    ]);
    fs.renameSync(tmp, o.outPath);
  } finally {
    fs.rmSync(rawPath, { force: true });
    fs.rmSync(tmp, { force: true });
  }
}

function hybridPlan(c: Ctx, file: string): Plan {
  const plate = proceduralPlan(c);
  const platePath = plate.args[plate.args.indexOf("-i") + 1]!;
  const camPath = cameraFor(c);
  const camera = compileCamera(c, camPath);
  const g = buildCompositionGraph({
    mode: "hybrid",
    composition: c.shot.composition,
    camera,
    outW: c.outW,
    outH: c.outH,
    fps: c.fps,
    durationSec: c.dur,
    atmosphere: c.shot.atmosphere,
    depthOfField: c.shot.depthOfField,
    backgroundInputLabel: "[1:v]",
  });
  const p = graphPlan(c, "hybrid", [...stillInput(file, c.fps, c.dur), ...videoInput(platePath, c.dur)], g.filterComplex, g.motionClass, "hybrid", {
    hybrid: plate.cacheKey,
    g: g.filterComplex,
  });
  p.prepare = plate.prepare;
  p.asset = file;
  return p;
}

function staticStillPlan(c: Ctx, file: string, isVideo: boolean): Plan {
  const inputs = isVideo ? videoInput(file, c.dur) : stillInput(file, c.fps, c.dur);
  const vf = `scale=${c.outW}:${c.outH}:force_original_aspect_ratio=decrease,pad=${c.outW}:${c.outH}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${c.fps},tpad=stop_mode=clone:stop_duration=${c.dur.toFixed(6)}`;
  return { ...simplePlan(c, "static_scale_pad", inputs, vf, isVideo ? "stock_composite" : "2d_composition"), asset: file };
}

function colorPlanePlan(c: Ctx): Plan {
  const w = c.outW;
  const h = c.outH;
  const vf = [
    `drawbox=x=0:y=0:w=${w}:h=${Math.floor(h * 0.3)}:color=white@0.2:t=fill`,
    `drawbox=x=0:y=${Math.floor(h * 0.7)}:w=${w}:h=${Math.floor(h * 0.3)}:color=black@0.15:t=fill`,
  ].join(",");
  const p = simplePlan(c, "color_plane", ["-f", "lavfi", "-i", `color=c=0x2a6fdb:s=${w}x${h}:r=${c.fps}:d=${c.dur.toFixed(6)}`], vf, "2d_composition");
  return p;
}

function resolveAlgorithmTimelinePath(asset: ShotAssetRef): string | null {
  const fromAttr = asset.attribution?.algorithmTimeline;
  if (typeof fromAttr === "string" && fromAttr.trim() && fs.existsSync(fromAttr)) return fromAttr;
  if (asset.localPath) {
    const sibling = timelinePathForPoster(asset.localPath);
    if (fs.existsSync(sibling)) return sibling;
  }
  return null;
}

/**
 * Realtime algorithm boards: timeline JSON is the scene; frames are sampled via vizFrameAt(t)
 * at prepare() for this shot's exact duration (Manim-style f(t), not a prebaked filmstrip).
 */
function algorithmRealtimePlan(c: Ctx, asset: ShotAssetRef): Plan | null {
  const timeline = resolveAlgorithmTimelinePath(asset);
  if (!timeline) return null;
  let motionFps = ALGO_MOTION_FPS;
  try {
    const kind = String(readAlgorithmTimeline(timeline).kind || "");
    motionFps = motionProfileFor(kind).motionFps;
  } catch {
    /* keep default */
  }
  const platePath = path.join(c.clipDir, `${safeId(c.shot.shotId)}_algo_live.mp4`);
  const vf =
    `scale=${c.outW}:${c.outH}:force_original_aspect_ratio=decrease,` +
    `pad=${c.outW}:${c.outH}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,` +
    `fps=${c.fps},trim=duration=${c.dur.toFixed(6)},setpts=PTS-STARTPTS,format=yuv420p`;
  const plan = simplePlan(c, "algorithm_viz_realtime", videoInput(platePath, c.dur), vf, "stock_composite");
  plan.motionClass = "2d_transform";
  plan.asset = platePath;
  plan.cacheKey = { algoRealtime: true, timeline, dur: c.dur, fps: c.fps, motionFps };
  plan.prepare = async () => {
    if (fs.existsSync(platePath) && fs.statSync(platePath).size > 8_000) return;
    await renderAlgorithmTimelineMp4(platePath, timeline, {
      durationSec: c.dur,
      outFps: c.fps,
      motionFps,
      width: c.outW,
      height: c.outH,
    });
  };
  return plan;
}

/** Ordered fallback ladder: planned mode → simpler 2D camera → static scale/pad → colour plane. */
function buildPlans(c: Ctx): Plan[] {
  const shot = c.shot;
  const asset = primaryAsset(shot);
  const plans: Plan[] = [];
  const mode = shot.productionMode;
  if (asset?.kind === "procedural") {
    plans.push(proceduralPlan(c, asset.localPath));
    plans.push(staticStillPlan(c, asset.localPath, true));
  } else if (mode === "procedural_3d") {
    plans.push(proceduralPlan(c));
    if (asset && STILL_KINDS.has(asset.kind)) {
      plans.push(stillComposition(c, asset.localPath, "2d_composition"));
      plans.push(staticStillPlan(c, asset.localPath, false));
    }
  } else if (asset?.provider === "algorithm_viz") {
    const realtime = algorithmRealtimePlan(c, asset);
    if (realtime) plans.push(realtime);
    if (asset.kind === "video") {
      const vf =
        `scale=${c.outW}:${c.outH}:force_original_aspect_ratio=decrease,` +
        `pad=${c.outW}:${c.outH}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,` +
        `fps=${c.fps},trim=duration=${c.dur.toFixed(6)},setpts=PTS-STARTPTS,format=yuv420p`;
      plans.push({
        ...simplePlan(c, "algorithm_viz_motion", videoInput(asset.localPath, c.dur), vf, "stock_composite"),
        motionClass: "2d_transform",
        asset: asset.localPath,
      });
    }
    // Never ken-burns / push_in a teaching board — static pad only as last resort.
    plans.push(staticStillPlan(c, asset.localPath, asset.kind === "video"));
  } else if (asset?.kind === "video") {
    const g = buildCompositionGraph({
      mode: "stock_composite",
      composition: shot.composition,
      camera: { filter: "null", workW: c.outW, workH: c.outH, motionClass: "2d_transform", description: "stock" },
      outW: c.outW,
      outH: c.outH,
      fps: c.fps,
      durationSec: c.dur,
      atmosphere: shot.atmosphere,
      depthOfField: shot.depthOfField,
    });
    plans.push({
      ...graphPlan(c, "stock_composite", videoInput(asset.localPath, c.dur), g.filterComplex, g.motionClass, "stock_composite", { g: g.filterComplex }),
      asset: asset.localPath,
    });
    plans.push(staticStillPlan(c, asset.localPath, true));
  } else if (asset && STILL_KINDS.has(asset.kind)) {
    if (mode === "hybrid") plans.push(hybridPlan(c, asset.localPath));
    if (mode === "2_5d_layered" || mode === "hybrid") plans.push(stillComposition(c, asset.localPath, "2_5d_layered"));
    plans.push(stillComposition(c, asset.localPath, "2d_composition"));
    plans.push(staticStillPlan(c, asset.localPath, false));
  }
  plans.push(colorPlanePlan(c));
  return plans;
}

// ───────────────────────── Cache ─────────────────────────

interface CacheMeta {
  version: number;
  shotId: string;
  filterHash: string;
  motionClass: MotionClass;
  productionMode: ProductionMode;
  encoder: IntermediateEncoder;
  frames: number;
  attempts: string[];
  renderMs: number;
  renderedAt: string;
}

function assetFingerprint(shot: ShotSpec): unknown {
  return (shot.visualAssets ?? []).slice(0, 1).map((a) => {
    try {
      const st = fs.statSync(a.localPath);
      return { p: path.resolve(a.localPath), size: st.size, mtime: Math.round(st.mtimeMs) };
    } catch {
      return { p: a.localPath, missing: true };
    }
  });
}

function safeId(id: string): string {
  return id.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 64) || "shot";
}

// ───────────────────────── Render ─────────────────────────

async function ffmpeg(args: string[]): Promise<void> {
  await trackedExecFile(getFFmpegCommand(), ["-y", "-hide_banner", "-v", "error", ...args], { timeout: FFMPEG_TIMEOUT_MS });
}

function shortErr(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const lines = msg.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("Command failed"));
  return (lines.slice(-2).join(" | ") || msg).slice(0, 240);
}

const decodeCache = new Map<string, Promise<string | null>>();

/**
 * Decodes one frame of `file`. Returns null when it decodes, else the error. Needed because
 * `-loop 1` on an undecodable still makes FFmpeg retry forever instead of failing.
 */
export function assetDecodeError(file: string): Promise<string | null> {
  let key = path.resolve(file);
  try {
    const st = fs.statSync(file);
    key += `|${st.size}|${Math.round(st.mtimeMs)}`;
  } catch {
    return Promise.resolve("asset missing");
  }
  let p = decodeCache.get(key);
  if (!p) {
    p = trackedExecFile(getFFmpegCommand(), ["-hide_banner", "-v", "error", "-xerror", "-i", file, "-frames:v", "1", "-f", "null", "-"], { timeout: 30_000 }).then(
      () => null,
      (e) => shortErr(e)
    );
    decodeCache.set(key, p);
  }
  return p;
}

/** Mid-grey target and the share of the gap to it that exposure normalisation closes. */
const EXPOSURE_TARGET = 0.5;
const EXPOSURE_PULL = 0.5;
/** Stills within this of the target are left alone. */
const EXPOSURE_DEADBAND = 0.12;
const EXPOSURE_GAMMA_MIN = 0.75;
const EXPOSURE_GAMMA_MAX = 1.35;

/**
 * eq gamma that pulls a still's mean luma (0..1) halfway to mid-grey, or null when it is
 * already close. Mixed stock (white product shots next to dim interiors) drifted
 * 50–60 YAVG between cuts; gamma keeps blacks and whites where they are.
 */
export function exposureGammaFor(meanLuma: number): number | null {
  if (!(Number.isFinite(meanLuma) && meanLuma > 0.02 && meanLuma < 0.98)) return null;
  if (Math.abs(meanLuma - EXPOSURE_TARGET) <= EXPOSURE_DEADBAND) return null;
  const want = meanLuma + EXPOSURE_PULL * (EXPOSURE_TARGET - meanLuma);
  const gamma = Math.log(meanLuma) / Math.log(want);
  return Math.round(Math.min(EXPOSURE_GAMMA_MAX, Math.max(EXPOSURE_GAMMA_MIN, gamma)) * 1000) / 1000;
}

const lumaCache = new Map<string, Promise<number | null>>();

/** Mean luma (0..1) of a still from a 64-px-wide decode; null when it cannot be measured. */
export function stillMeanLuma(file: string): Promise<number | null> {
  let key = path.resolve(file);
  try {
    const st = fs.statSync(file);
    key += `|${st.size}|${Math.round(st.mtimeMs)}`;
  } catch {
    return Promise.resolve(null);
  }
  let p = lumaCache.get(key);
  if (!p) {
    p = trackedExecFile(
      getFFmpegCommand(),
      ["-hide_banner", "-v", "error", "-i", file, "-frames:v", "1", "-vf", "scale=64:-2,format=gray,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"],
      { timeout: 30_000 }
    ).then(
      (r) => {
        const m = /YAVG=([0-9.]+)/.exec(String(r.stdout ?? ""));
        return m ? Number(m[1]) / 255 : null;
      },
      () => null
    );
    lumaCache.set(key, p);
  }
  return p;
}

const ENCODER_ERROR = /nvenc|NVENC|OpenEncodeSession|No capable devices|CUDA|Error while opening encoder|encoder/i;
const TEXT_ERROR = /drawtext|font/i;

export async function renderShotClip(shot: ShotSpec, style: StyleProfile, opts: ShotRenderOptions): Promise<ShotClipResult> {
  const t0 = Date.now();
  const fps = Math.round(Number.isFinite(opts.fps) && opts.fps > 0 ? opts.fps : 30);
  const outW = even(opts.outW > 0 ? opts.outW : 1080);
  const outH = even(opts.outH > 0 ? opts.outH : 1920);
  const frames = frameCountFor(opts.durationSec, fps);
  const dur = frames / fps;
  const encoder: IntermediateEncoder = opts.encoder ?? "libx264";
  const clipDir = path.join(opts.workDir, "shot_clips");
  fs.mkdirSync(clipDir, { recursive: true });

  const still = primaryAsset(shot);
  const algoBoard = isAlgorithmVizPrimary(shot);
  // Signature algorithm boards (e.g. Gradient Descent final_improved) are authored in lavfi —
  // rim-light grade / exposure pull / safe-zone dimmers wash out cyan HUD + cursor trail.
  const gamma =
    !algoBoard && still && (still.kind === "photo" || still.kind === "ai_image")
      ? exposureGammaFor((await stillMeanLuma(still.localPath)) ?? Number.NaN)
      : null;
  const grade = algoBoard ? "" : gradeFilter(style, { intensity: gradeIntensityFor(shot) });
  const c: Ctx = {
    shot,
    style,
    opts,
    outW,
    outH,
    fps,
    frames,
    dur,
    grade: gamma ? [`eq=gamma=${gamma}`, grade].filter(Boolean).join(",") : grade,
    zones: !algoBoard && opts.safeZone ? safeZoneBoxes(outW, outH, opts.safeZone) : [],
    drawText: algoBoard ? null : drawTextFilter(opts, outH),
    clipDir,
  };
  const plans = buildPlans(c);
  const filterHash = createHash("sha1")
    .update(JSON.stringify({ v: CACHE_VERSION, asset: assetFingerprint(shot), plan: plans[0]!.cacheKey, args: plans[0]!.args, frames, fps, outW, outH, encoder }))
    .digest("hex")
    .slice(0, 16);
  const clipPath = path.join(clipDir, `${safeId(shot.shotId)}_${filterHash}.mp4`);
  const metaPath = `${clipPath}.json`;

  if (!opts.force && fs.existsSync(clipPath) && fs.statSync(clipPath).size > 0 && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as CacheMeta;
      if (meta.version === CACHE_VERSION && meta.filterHash === filterHash && meta.frames === frames) {
        return {
          clipPath,
          motionClass: meta.motionClass,
          productionMode: meta.productionMode,
          encoder: meta.encoder,
          renderMs: Date.now() - t0,
          cacheHit: true,
          filterHash,
          frames,
          attempts: meta.attempts,
        };
      }
    } catch {
      /* unreadable sidecar → re-render */
    }
  }

  const tmpPath = path.join(clipDir, `${safeId(shot.shotId)}_${filterHash}.tmp.mp4`);
  const attempts: string[] = [];
  for (const plan of plans) {
    // prepare first — algorithm realtime plates are created here; checking decode before
    // prepare falsely skips with "asset missing" and falls back to zoomed stills.
    try {
      await plan.prepare?.();
    } catch (e) {
      attempts.push(`${plan.label}: prepare failed (${shortErr(e)})`);
      continue;
    }
    if (plan.asset) {
      const bad = await assetDecodeError(plan.asset);
      if (bad) {
        attempts.push(`${plan.label}: skipped (asset not decodable: ${bad})`);
        continue;
      }
    }
    const variants = plan.argsNoText ? [plan.args, plan.argsNoText] : [plan.args];
    for (let vi = 0; vi < variants.length; vi++) {
      const encoders: IntermediateEncoder[] = encoder === "h264_nvenc" ? ["h264_nvenc", "libx264"] : ["libx264"];
      let lastErr = "";
      for (let ei = 0; ei < encoders.length; ei++) {
        const enc = encoders[ei]!;
        const label = `${plan.label}${vi === 1 ? "(no drawtext)" : ""}@${enc}`;
        try {
          await ffmpeg([...variants[vi]!, ...intermediateEncodeArgs(enc, fps), "-frames:v", String(frames), "-an", tmpPath]);
          fs.renameSync(tmpPath, clipPath);
          attempts.push(`${label}: ok`);
          const renderMs = Date.now() - t0;
          const meta: CacheMeta = {
            version: CACHE_VERSION,
            shotId: shot.shotId,
            filterHash,
            motionClass: plan.motionClass,
            productionMode: plan.productionMode,
            encoder: enc,
            frames,
            attempts,
            renderMs,
            renderedAt: new Date().toISOString(),
          };
          fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));
          if (plan !== plans[0] || vi > 0) {
            logger.warn("shot rendered via fallback", { shotId: shot.shotId, planned: shot.productionMode, rendered: plan.label, motionClass: plan.motionClass });
          }
          return { clipPath, motionClass: plan.motionClass, productionMode: plan.productionMode, encoder: enc, renderMs, cacheHit: false, filterHash, frames, attempts };
        } catch (e) {
          lastErr = shortErr(e);
          attempts.push(`${label}: failed (${lastErr})`);
          if (enc === "h264_nvenc" && !ENCODER_ERROR.test(lastErr)) break;
        }
      }
      if (vi === 0 && plan.argsNoText && !TEXT_ERROR.test(lastErr)) break;
    }
  }
  fs.rmSync(tmpPath, { force: true });
  throw new Error(`renderShotClip(${shot.shotId}) failed on every fallback: ${attempts.join("; ")}`);
}
