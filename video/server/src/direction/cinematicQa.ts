/**
 * M30.1 cinematic QA on the FINAL MP4 (A11).
 *
 * Cost model: one ffprobe call, one reduced-size ffmpeg decode pass
 * (signalstats + blackdetect + freezedetect + scdet, per-frame metadata to a
 * file), plus one single-frame dHash decode per planned shot.
 *
 * Everything here is pixel statistics. There is no local vision model, so no
 * finding claims to recognise what is depicted.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { computeVideoFrameDHash, hammingHex } from "./dhash.js";
import type {
  AnalyzeFinalMp4,
  CinematicQaReport,
  DirectedSequence,
  MotionClass,
  QaFinding,
  ShotSpec,
} from "./types.js";

// ───────────────────────── Thresholds ─────────────────────────

export const QA_THRESHOLDS = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationToleranceSec: 1,
  blackMinSec: 0.15,
  freezeWarnSec: 1.2,
  freezeFailSec: 2.0,
  /** Mean per-frame YDIF (0..255 luma, measured at 270x480) below which a shot reads as static. */
  staticYdif: 0.35,
  repeatHamming: 6,
  driftZ: 2.5,
  driftYavgAbs: 45,
  driftSatAbs: 30,
  rhythmCv: 0.12,
  rhythmMinShots: 4,
  hookMaxSec: 2.6,
  endingWindowSec: 0.5,
  /** Below this per-frame YDIF the last frames count as frozen. */
  endingFrozenYdif: 0.5,
  /** scdet cuts closer than this to either end of the video are encoder/fade artefacts. */
  cutEdgeSec: 0.2,
} as const;

const ANALYSIS_SCALE = "270:480";
const SCDET_THRESHOLD = 10;

const LIMITATIONS_BASE = [
  "semantic image recognition: no local vision model; subject/meaning of frames is not evaluated",
  "asset-to-narration alignment is taken from the planned AlignmentResult (lexical metadata), not verified on pixels",
  "composition, framing and subtitle legibility are not evaluated",
  "motion is measured as mean luma frame difference (YDIF) at 270x480; it cannot distinguish camera motion from on-screen text or overlay changes",
  "repeated visuals use a 64-bit dHash of one mid-shot frame; dark or low-texture frames can collide",
  "scdet does not detect dissolves/crossfades as cuts",
  "audio content (voice clarity, music mix) is not evaluated beyond stream presence",
];

// ───────────────────────── Types ─────────────────────────

export interface FrameStat {
  t: number;
  ydif: number;
  yavg: number;
  satavg: number;
  scdScore: number;
}

export interface Span {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface DetectedCut {
  t: number;
  score: number;
}

export interface TechnicalInfo {
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  videoCodec: string;
  audioCodec: string;
  hasAudio: boolean;
}

export interface SignalPassResult {
  frames: FrameStat[];
  black: Span[];
  freeze: Span[];
  cuts: DetectedCut[];
  elapsedMs: number;
}

export interface BuildReportOptions {
  targetDurationSec?: number;
  /** Shots were derived by the probe CLI (legacy output), not planned by the director. */
  pseudoShots?: "scdet" | "windows";
}

// ───────────────────────── Parsers (pure) ─────────────────────────

function num(s: string | undefined): number {
  const n = s === undefined ? NaN : Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Parses `metadata=mode=print` output (frame header line followed by key=value lines). */
export function parseMetadataLog(text: string): FrameStat[] {
  const frames: FrameStat[] = [];
  let cur: FrameStat | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const head = /^frame:\s*\d+\s+pts:\s*-?\d+\s+pts_time:\s*(-?[\d.eE+-]+)/.exec(line);
    if (head) {
      if (cur) frames.push(cur);
      cur = { t: num(head[1]), ydif: 0, yavg: 0, satavg: 0, scdScore: 0 };
      continue;
    }
    if (!cur) continue;
    const kv = /^lavfi\.([\w.]+)=(.*)$/.exec(line);
    if (!kv) continue;
    const v = num(kv[2]);
    if (!Number.isFinite(v)) continue;
    switch (kv[1]) {
      case "signalstats.YDIF":
        cur.ydif = v;
        break;
      case "signalstats.YAVG":
        cur.yavg = v;
        break;
      case "signalstats.SATAVG":
        cur.satavg = v;
        break;
      case "scd.score":
        cur.scdScore = v;
        break;
    }
  }
  if (cur) frames.push(cur);
  return frames.filter((f) => Number.isFinite(f.t));
}

/**
 * Parses blackdetect / freezedetect / scdet log lines from ffmpeg stderr.
 * A freeze still open at EOF is closed at `durationSec` when provided.
 */
export function parseDetectLog(stderr: string, durationSec?: number): { black: Span[]; freeze: Span[]; cuts: DetectedCut[] } {
  const black: Span[] = [];
  const freeze: Span[] = [];
  const cuts: DetectedCut[] = [];
  let openFreeze: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const b = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)/.exec(line);
    if (b) {
      const s = num(b[1]);
      const e = num(b[2]);
      if (Number.isFinite(s) && Number.isFinite(e) && e >= s) black.push({ startSec: s, endSec: e, durationSec: e - s });
      continue;
    }
    const fs0 = /freeze_start:\s*([\d.]+)/.exec(line);
    if (fs0) {
      openFreeze = num(fs0[1]);
      continue;
    }
    const fe = /freeze_end:\s*([\d.]+)/.exec(line);
    if (fe && openFreeze !== null) {
      const e = num(fe[1]);
      if (Number.isFinite(e)) freeze.push({ startSec: openFreeze, endSec: e, durationSec: e - openFreeze });
      openFreeze = null;
      continue;
    }
    const c = /scd\.score:\s*([\d.]+),\s*lavfi\.scd\.time:\s*([\d.]+)/.exec(line);
    if (c) {
      const t = num(c[2]);
      const score = num(c[1]);
      if (Number.isFinite(t) && Number.isFinite(score)) cuts.push({ t, score });
    }
  }
  if (openFreeze !== null && durationSec !== undefined && durationSec > openFreeze) {
    freeze.push({ startSec: openFreeze, endSec: durationSec, durationSec: durationSec - openFreeze });
  }
  return { black, freeze, cuts };
}

function parseRate(r: string | undefined): number {
  if (!r) return 0;
  const [a, b] = r.split("/").map(Number);
  if (!Number.isFinite(a)) return 0;
  if (b === undefined) return a!;
  return Number.isFinite(b) && b! > 0 ? a! / b! : 0;
}

// ───────────────────────── FFmpeg passes ─────────────────────────

export async function probeTechnical(videoPath: string): Promise<TechnicalInfo> {
  const { stdout } = await trackedExecFile(
    getFFprobeCommand(),
    ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", videoPath],
    { timeout: 60_000 },
  );
  const j = JSON.parse(stdout) as {
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string; duration?: string }>;
    format?: { duration?: string };
  };
  const v = j.streams?.find((s) => s.codec_type === "video");
  const a = j.streams?.find((s) => s.codec_type === "audio");
  const dur = num(j.format?.duration ?? v?.duration);
  return {
    width: v?.width ?? 0,
    height: v?.height ?? 0,
    fps: Math.round(parseRate(v?.r_frame_rate) * 1000) / 1000,
    durationSec: Number.isFinite(dur) ? dur : 0,
    videoCodec: v?.codec_name ?? "none",
    audioCodec: a?.codec_name ?? "none",
    hasAudio: !!a,
  };
}

/** Escapes a path for use as a quoted filter option value (Windows drive colon included). */
export function escapeFilterPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/'/g, "'\\\\\\''").replace(/:/g, "\\:");
}

/** The single reduced-size decode pass. */
export async function runSignalPass(videoPath: string, opts: { workDir?: string; durationSec?: number } = {}): Promise<SignalPassResult> {
  const tmpDir = opts.workDir ? null : fs.mkdtempSync(path.join(os.tmpdir(), "cqa-"));
  const dir = opts.workDir ?? tmpDir!;
  fs.mkdirSync(dir, { recursive: true });
  const metaPath = path.join(dir, `cinematic_qa_frames_${process.pid}_${Date.now()}.txt`);
  const vf = [
    `scale=${ANALYSIS_SCALE}:flags=fast_bilinear`,
    "signalstats",
    "blackdetect=d=0.1:pix_th=0.08",
    "freezedetect=n=0.003:d=1.2",
    `scdet=threshold=${SCDET_THRESHOLD}`,
    `metadata=mode=print:file='${escapeFilterPath(metaPath)}'`,
  ].join(",");
  const t0 = Date.now();
  try {
    const { stderr } = await trackedExecFile(
      getFFmpegCommand(),
      ["-hide_banner", "-nostats", "-v", "info", "-i", videoPath, "-an", "-sn", "-vf", vf, "-f", "null", "-"],
      { timeout: 10 * 60_000 },
    );
    const elapsedMs = Date.now() - t0;
    const frames = fs.existsSync(metaPath) ? parseMetadataLog(fs.readFileSync(metaPath, "utf8")) : [];
    const durationSec = opts.durationSec ?? (frames.length ? frames[frames.length - 1]!.t : undefined);
    return { frames, ...parseDetectLog(stderr, durationSec), elapsedMs };
  } finally {
    fs.rmSync(metaPath, { force: true });
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ───────────────────────── Statistics helpers ─────────────────────────

const r3 = (n: number) => Math.round(n * 1000) / 1000;

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function std(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

function overlap(a0: number, a1: number, b0: number, b1: number): number {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

export interface ShotStats {
  shotId: string;
  startSec: number;
  endSec: number;
  frames: number;
  ydif: number;
  yavg: number;
  satavg: number;
  dHash: string | null;
}

/**
 * Per-shot means over the inner part of the shot window (10% trimmed each side,
 * at most 0.25s) so transitions do not leak into neighbours; scdet cut frames
 * are excluded from the motion mean.
 */
export function shotWindowStats(frames: FrameStat[], shot: Pick<ShotSpec, "shotId" | "startSec" | "durationSec">): Omit<ShotStats, "dHash"> {
  const s = shot.startSec;
  const e = shot.startSec + shot.durationSec;
  const trim = Math.min(0.25, shot.durationSec * 0.1);
  let inner = frames.filter((f) => f.t >= s + trim && f.t < e - trim);
  if (!inner.length) inner = frames.filter((f) => f.t >= s && f.t < e);
  const motion = inner.filter((f, i) => !(i === 0 && f.t === 0) && f.scdScore < SCDET_THRESHOLD);
  return {
    shotId: shot.shotId,
    startSec: s,
    endSec: e,
    frames: inner.length,
    ydif: r3(mean(motion.map((f) => f.ydif))),
    yavg: r3(mean(inner.map((f) => f.yavg))),
    satavg: r3(mean(inner.map((f) => f.satavg))),
  };
}

function isAlgorithmVizShot(shot: ShotSpec): boolean {
  const a = shot.visualAssets?.[0];
  if (!a) return false;
  if (a.provider === "algorithm_viz") return true;
  const attr = a.attribution as
    | { realtime?: boolean; singleBoard?: boolean; algorithmTimeline?: string }
    | undefined;
  return !!(attr?.realtime || attr?.singleBoard || attr?.algorithmTimeline);
}

function isStaticByDesign(shot: ShotSpec): boolean {
  // MathBits single-board: motion is board state f(t), not camera Ken Burns — treat as designed.
  if (isAlgorithmVizShot(shot)) return true;
  if (shot.camera) return shot.camera.motionClass === "static";
  return shot.cameraMovement === "static";
}

function linked(a: ShotSpec, b: ShotSpec): boolean {
  return (a.continuityReferences ?? []).includes(b.shotId) || (b.continuityReferences ?? []).includes(a.shotId);
}

function shotAt(shots: ShotSpec[], s: number, e: number): ShotSpec | undefined {
  let best: ShotSpec | undefined;
  let bestOv = 0;
  for (const sh of shots) {
    const ov = overlap(s, e, sh.startSec, sh.startSec + sh.durationSec);
    if (ov > bestOv) {
      bestOv = ov;
      best = sh;
    }
  }
  return best;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  });
  await Promise.all(workers);
  return out;
}

// ───────────────────────── Report builder ─────────────────────────

/**
 * Builds the report from an already-run probe + signal pass. Only the dHash
 * frame samples touch the video again.
 */
export async function buildCinematicReport(
  videoPath: string,
  sequence: DirectedSequence,
  technical: TechnicalInfo,
  pass: SignalPassResult,
  opts: BuildReportOptions = {},
): Promise<CinematicQaReport> {
  const T = QA_THRESHOLDS;
  const findings: QaFinding[] = [];
  const limitations = [...LIMITATIONS_BASE];
  const methods = ["ffprobe", "signalstats", "blackdetect", "freezedetect", "scdet"];
  const dur = technical.durationSec;
  const shots = [...sequence.shots].sort((a, b) => a.startSec - b.startSec || a.index - b.index);
  const lastShot = shots[shots.length - 1];
  const plannedFadeOut = lastShot?.transitionOut === "fade_black";

  // Technical.
  if (technical.width !== T.width || technical.height !== T.height) {
    findings.push({
      id: "technical:resolution",
      category: "technical",
      severity: "fail",
      component: "rendering",
      message: `Resolution ${technical.width}x${technical.height}, expected ${T.width}x${T.height}`,
      evidence: [{ metric: "resolution", value: `${technical.width}x${technical.height}`, threshold: `${T.width}x${T.height}` }],
    });
  }
  if (Math.abs(technical.fps - T.fps) > 0.01) {
    findings.push({
      id: "technical:fps",
      category: "technical",
      severity: "warn",
      component: "rendering",
      message: `Frame rate ${technical.fps} fps, expected ${T.fps}`,
      evidence: [{ metric: "r_frame_rate", value: technical.fps, threshold: T.fps }],
    });
  }
  if (opts.targetDurationSec !== undefined && Math.abs(dur - opts.targetDurationSec) > T.durationToleranceSec) {
    findings.push({
      id: "technical:duration",
      category: "technical",
      severity: "fail",
      component: "editing",
      message: `Duration ${dur.toFixed(2)}s deviates from target ${opts.targetDurationSec}s by more than ${T.durationToleranceSec}s`,
      evidence: [{ metric: "duration_sec", value: r3(dur), threshold: `${opts.targetDurationSec}±${T.durationToleranceSec}` }],
    });
  }
  if (!technical.hasAudio) {
    findings.push({
      id: "technical:audio",
      category: "technical",
      severity: "fail",
      component: "rendering",
      message: "No audio stream in final MP4",
      evidence: [{ metric: "audio_streams", value: 0, threshold: 1 }],
    });
  }
  if (technical.videoCodec !== "h264") {
    findings.push({
      id: "technical:video_codec",
      category: "technical",
      severity: "warn",
      component: "rendering",
      message: `Video codec ${technical.videoCodec}, expected h264`,
      evidence: [{ metric: "video_codec", value: technical.videoCodec, threshold: "h264" }],
    });
  }

  // Black segments.
  let blackSegments = 0;
  for (const b of pass.black) {
    if (b.durationSec <= T.blackMinSec) continue;
    const atEnd = b.endSec >= dur - 0.15 && b.startSec >= dur - 1.5;
    if (atEnd && plannedFadeOut) continue;
    blackSegments++;
    const shot = shotAt(shots, b.startSec, b.endSec);
    const prev = shot ? shots[shots.indexOf(shot) - 1] : undefined;
    const plannedFade =
      !!shot &&
      b.durationSec <= 0.6 &&
      (shot.transitionIn === "fade_black" || shot.transitionOut === "fade_black" || prev?.transitionOut === "fade_black");
    findings.push({
      id: `black:${b.startSec.toFixed(2)}`,
      category: "visual",
      severity: plannedFade ? "info" : "fail",
      shotId: shot?.shotId,
      component: "rendering",
      message: plannedFade
        ? `Black ${b.durationSec.toFixed(2)}s at ${b.startSec.toFixed(2)}s inside a planned fade_black transition`
        : `Black frames for ${b.durationSec.toFixed(2)}s at ${b.startSec.toFixed(2)}–${b.endSec.toFixed(2)}s`,
      evidence: [
        {
          metric: "black_duration_sec",
          value: r3(b.durationSec),
          threshold: T.blackMinSec,
          timeSec: r3(b.startSec),
          detail: `blackdetect d=0.1 pix_th=0.08; ${b.startSec.toFixed(2)}–${b.endSec.toFixed(2)}s`,
        },
      ],
    });
  }

  // Frozen spans.
  let frozenSegments = 0;
  let frozenSec = 0;
  for (const f of pass.freeze) {
    if (f.durationSec < T.freezeWarnSec) continue;
    // A black span reports as frozen too; let the black finding own it.
    const blackCover = pass.black.reduce((acc, b) => acc + overlap(f.startSec, f.endSec, b.startSec, b.endSec), 0);
    if (blackCover >= f.durationSec * 0.8) continue;
    frozenSegments++;
    frozenSec += f.durationSec;
    const shot = shotAt(shots, f.startSec, f.endSec);
    const designedStatic = shot ? isStaticByDesign(shot) : false;
    const severity = f.durationSec >= T.freezeFailSec && !designedStatic ? "fail" : "warn";
    findings.push({
      id: shot ? `freeze:${shot.shotId}` : `freeze:${f.startSec.toFixed(2)}`,
      category: "visual",
      severity,
      shotId: shot?.shotId,
      component: "camera",
      message: `Frozen picture for ${f.durationSec.toFixed(2)}s at ${f.startSec.toFixed(2)}–${f.endSec.toFixed(2)}s${designedStatic ? " (shot planned static)" : ""}`,
      evidence: [
        {
          metric: "freeze_duration_sec",
          value: r3(f.durationSec),
          threshold: severity === "fail" ? T.freezeFailSec : T.freezeWarnSec,
          timeSec: r3(f.startSec),
          detail: `freezedetect n=0.003 d=1.2; ${f.startSec.toFixed(2)}–${f.endSec.toFixed(2)}s`,
        },
      ],
    });
  }
  const idCount = new Map<string, number>();
  for (const f of findings) {
    const n = (idCount.get(f.id) ?? 0) + 1;
    idCount.set(f.id, n);
    if (n > 1) f.id = `${f.id}#${n}`;
  }

  // Per-shot stats + dHash.
  const stats = shots.map((s) => shotWindowStats(pass.frames, s));
  const hashes = await mapLimit(shots, 4, (s) => computeVideoFrameDHash(videoPath, Math.min(Math.max(0, dur - 0.05), s.startSec + s.durationSec / 2)));
  const shotStats: ShotStats[] = stats.map((s, i) => ({ ...s, dHash: hashes[i] ?? null }));
  if (hashes.some((h) => h)) methods.push("dhash");
  else if (shots.length) limitations.push("dHash frame sampling failed; repeated-visual check skipped");

  // Static shots.
  for (let i = 0; i < shots.length; i++) {
    const shot = shots[i]!;
    const st = shotStats[i]!;
    if (isStaticByDesign(shot) || st.frames < 3) continue;
    if (st.ydif < T.staticYdif) {
      findings.push({
        id: `static:${shot.shotId}`,
        category: "cinematic",
        severity: "warn",
        shotId: shot.shotId,
        component: "camera",
        message: `Shot ${shot.shotId} reads as static (mean YDIF ${st.ydif}) although planned ${shot.camera?.motionClass ?? shot.cameraMovement}`,
        evidence: [{ metric: "mean_ydif", value: st.ydif, threshold: T.staticYdif, timeSec: r3(shot.startSec), detail: `${st.frames} frames` }],
      });
    }
  }

  // Repeated visuals.
  const nearDup: Array<[number, number, number]> = [];
  for (let i = 0; i < shots.length; i++) {
    for (let j = i + 1; j < shots.length; j++) {
      const a = shotStats[i]!.dHash;
      const b = shotStats[j]!.dHash;
      if (!a || !b) continue;
      const h = hammingHex(a, b);
      if (h <= T.repeatHamming) nearDup.push([i, j, h]);
    }
  }
  const reported = new Set<number>();
  for (const [i, j, h] of nearDup) {
    const a = shots[i]!;
    const b = shots[j]!;
    // One finding per repeating shot, against its earliest unlinked match.
    if (linked(a, b) || reported.has(j)) continue;
    reported.add(j);
    findings.push({
      id: `repeat:${a.shotId}:${b.shotId}`,
      category: "visual",
      severity: "warn",
      shotId: b.shotId,
      component: "asset",
      message: `Shot ${b.shotId} repeats the visual of ${a.shotId} without a continuity reference`,
      evidence: [
        {
          metric: "dhash_hamming",
          value: h,
          threshold: T.repeatHamming,
          timeSec: r3(b.startSec + b.durationSec / 2),
          detail: `${a.shotId}@${(a.startSec + a.durationSec / 2).toFixed(2)}s=${shotStats[i]!.dHash} vs ${b.shotId}=${shotStats[j]!.dHash}`,
        },
      ],
    });
  }
  let distinctShotVisuals = 0;
  for (let j = 0; j < shotStats.length; j++) {
    if (!shotStats[j]!.dHash) continue;
    if (!nearDup.some(([i, jj]) => jj === j && shotStats[i]!.dHash)) distinctShotVisuals++;
  }

  // Colour drift (leave-one-out jumps; z-score only meaningful with enough shots).
  const measured = shotStats.filter((s) => s.frames > 0);
  const yAll = measured.map((s) => s.yavg);
  const sAll = measured.map((s) => s.satavg);
  const yMean = mean(yAll);
  const sMean = mean(sAll);
  const yStd = std(yAll);
  const sStd = std(sAll);
  if (measured.length >= 3) {
    for (const st of measured) {
      const others = measured.filter((o) => o !== st);
      const yJump = Math.abs(st.yavg - mean(others.map((o) => o.yavg)));
      const sJump = Math.abs(st.satavg - mean(others.map((o) => o.satavg)));
      const yZ = yStd > 0 ? Math.abs(st.yavg - yMean) / yStd : 0;
      const sZ = sStd > 0 ? Math.abs(st.satavg - sMean) / sStd : 0;
      const hit = yZ > T.driftZ || sZ > T.driftZ || yJump > T.driftYavgAbs || sJump > T.driftSatAbs;
      if (!hit) continue;
      findings.push({
        id: `drift:${st.shotId}`,
        category: "cinematic",
        severity: "warn",
        shotId: st.shotId,
        component: "lighting",
        message: `Shot ${st.shotId} colour/exposure deviates from the sequence (YAVG ${st.yavg} vs ${r3(yMean)}, SATAVG ${st.satavg} vs ${r3(sMean)})`,
        evidence: [
          { metric: "yavg_jump", value: r3(yJump), threshold: T.driftYavgAbs, timeSec: r3(st.startSec), detail: `z=${r3(yZ)} (limit ${T.driftZ})` },
          { metric: "satavg_jump", value: r3(sJump), threshold: T.driftSatAbs, timeSec: r3(st.startSec), detail: `z=${r3(sZ)} (limit ${T.driftZ})` },
        ],
      });
    }
  }
  const cvY = yMean > 0 ? yStd / yMean : 0;
  const cvS = sMean > 1 ? sStd / sMean : 0;
  const colorConsistency = measured.length ? r3(Math.max(0, Math.min(1, 1 - (cvY + cvS) / 2))) : 0;

  // Rhythm.
  const durations = shots.map((s) => s.durationSec);
  const shotDurationCv = r3(mean(durations) > 0 ? std(durations) / mean(durations) : 0);
  if (opts.pseudoShots === "windows") {
    limitations.push("rhythm not evaluated: shots are equal pseudo-windows, not planned shots");
  } else if (shots.length >= T.rhythmMinShots && shotDurationCv < T.rhythmCv) {
    findings.push({
      id: "rhythm:monotone",
      category: "cinematic",
      severity: "warn",
      component: "editing",
      message: `Shot durations are nearly uniform (CV ${shotDurationCv}); edit rhythm is monotone`,
      evidence: [{ metric: "shot_duration_cv", value: shotDurationCv, threshold: T.rhythmCv, detail: durations.map((d) => d.toFixed(2)).join(",") }],
    });
  }

  // Cuts vs plan.
  const cuts = pass.cuts.filter((c) => c.t >= T.cutEdgeSec && c.t <= dur - T.cutEdgeSec);
  const plannedHardCuts = shots.slice(1).filter((s, i) => s.transitionIn === "hard_cut" && shots[i]!.transitionOut !== "fade_black").length;
  if (!opts.pseudoShots && plannedHardCuts >= 1 && cuts.length < plannedHardCuts) {
    const severe = plannedHardCuts >= 2 && cuts.length < plannedHardCuts * 0.5;
    findings.push({
      id: "cuts:missing",
      category: "technical",
      severity: severe ? "warn" : "info",
      component: "rendering",
      message: `Detected ${cuts.length} hard cuts, plan has ${plannedHardCuts}`,
      evidence: [{ metric: "scdet_cuts", value: cuts.length, threshold: plannedHardCuts, detail: `scdet threshold=${SCDET_THRESHOLD}; times ${cuts.map((c) => c.t.toFixed(2)).join(",") || "none"}` }],
    });
  }

  // Alignment (planned, lexical).
  const aligned = shots.filter((s) => s.alignment);
  for (const s of aligned) {
    const a = s.alignment!;
    const contradictions = a.contradictions ?? [];
    if (!contradictions.length && a.confidence !== "low" && a.confidence !== "uncertain") continue;
    findings.push({
      id: `alignment:${s.shotId}`,
      category: "narrative",
      severity: contradictions.length ? "fail" : "warn",
      shotId: s.shotId,
      component: "asset",
      message: contradictions.length
        ? `Asset metadata for ${s.shotId} contradicts the concept (${contradictions.join(", ")})`
        : `Asset for ${s.shotId} has ${a.confidence} alignment confidence`,
      evidence: [
        {
          metric: "alignment_score",
          value: r3(a.score),
          threshold: "confidence ≥ medium, no contradictions",
          timeSec: r3(s.startSec),
          detail: `method=${a.method}; confidence=${a.confidence}; matched=[${a.matchedTerms.join(", ")}]; contradictions=[${contradictions.join(", ")}]${a.note ? `; ${a.note}` : ""}`,
        },
      ],
    });
  }
  const alignmentMean = aligned.length ? r3(mean(aligned.map((s) => s.alignment!.score))) : 0;
  if (!aligned.length) limitations.push("alignmentMean = 0: no planned AlignmentResult on any shot");
  else {
    const methodsUsed = [...new Set(aligned.map((s) => s.alignment!.method))].join(",");
    limitations.push(`alignmentMean is the planned score (method: ${methodsUsed}), not a pixel check`);
  }

  // Hook.
  const first = shots[0];
  const mathBitsSingleBoard = shots.length === 1 && !!first && isAlgorithmVizShot(first);
  if (first) {
    // MathBits product is one continuous 20–25s board — not a multi-shot hook edit.
    if (first.durationSec > T.hookMaxSec && opts.pseudoShots !== "windows" && !mathBitsSingleBoard) {
      findings.push({
        id: "hook:long",
        category: "cinematic",
        severity: "warn",
        shotId: first.shotId,
        component: "editing",
        message: `Opening shot lasts ${first.durationSec.toFixed(2)}s (> ${T.hookMaxSec}s)`,
        evidence: [{ metric: "first_shot_sec", value: r3(first.durationSec), threshold: T.hookMaxSec, timeSec: 0 }],
      });
    }
    const st = shotStats[0]!;
    if (st.frames >= 3 && st.ydif < T.staticYdif && !mathBitsSingleBoard) {
      findings.push({
        id: "hook:static",
        category: "cinematic",
        severity: "warn",
        shotId: first.shotId,
        component: "camera",
        message: `Opening shot is visually static (mean YDIF ${st.ydif})`,
        evidence: [{ metric: "mean_ydif", value: st.ydif, threshold: T.staticYdif, timeSec: 0 }],
      });
    }
  }

  // Ending.
  if (dur > T.endingWindowSec) {
    const w0 = dur - T.endingWindowSec;
    const blackEnd = pass.black.reduce((acc, b) => acc + overlap(w0, dur, b.startSec, b.endSec), 0);
    const tail = pass.frames.filter((f) => f.t >= w0).slice(1);
    const maxTailYdif = tail.length ? Math.max(...tail.map((f) => f.ydif)) : Infinity;
    const freezeEnd = pass.freeze.some((f) => f.endSec >= dur - 0.1) || (tail.length >= 5 && maxTailYdif < T.endingFrozenYdif);
    const isBlack = blackEnd >= T.endingWindowSec * 0.5;
    const designedStill = lastShot ? isStaticByDesign(lastShot) : false;
    if ((isBlack && !plannedFadeOut) || (!isBlack && freezeEnd && !designedStill)) {
      findings.push({
        id: "ending:dead_tail",
        category: "cinematic",
        severity: "warn",
        shotId: lastShot?.shotId,
        component: "rendering",
        message: `Last ${T.endingWindowSec}s is ${isBlack ? "black" : "frozen"} without a planned fade/static ending`,
        evidence: [
          { metric: isBlack ? "black_sec_in_tail" : "max_tail_ydif", value: isBlack ? r3(blackEnd) : r3(maxTailYdif), threshold: isBlack ? T.endingWindowSec * 0.5 : T.endingFrozenYdif, timeSec: r3(w0) },
        ],
      });
    }
  }

  if (opts.pseudoShots) {
    limitations.push(
      `shots are pseudo-shots derived from ${opts.pseudoShots === "scdet" ? "scdet cuts" : "equal 2.5s windows"} (no DirectedSequence); camera intent, alignment and cut plan are unknown`,
    );
  }

  const motionClassCounts: Record<MotionClass, number> = { true_3d: 0, "2_5d_parallax": 0, "2d_transform": 0, ken_burns: 0, static: 0 };
  for (const s of shots) motionClassCounts[s.camera?.motionClass ?? "static"]++;

  const motionFrames = pass.frames.slice(1);
  return {
    videoPath,
    analyzedAt: new Date().toISOString(),
    methods,
    limitations,
    technical: { ...technical, durationSec: r3(technical.durationSec) },
    metrics: {
      blackSegments,
      frozenSegments,
      frozenSec: r3(frozenSec),
      detectedCuts: cuts.length,
      plannedShots: shots.length,
      distinctShotVisuals,
      meanMotion: r3(mean(motionFrames.map((f) => f.ydif))),
      motionPerShot: shotStats.map((s) => ({ shotId: s.shotId, ydif: s.ydif })),
      colorConsistency,
      shotDurationCv,
      alignmentMean,
      motionClassCounts,
    },
    findings,
    passed: !findings.some((f) => f.severity === "fail"),
  };
}

// ───────────────────────── Legacy pseudo-shots ─────────────────────────

/**
 * Shot boundaries for outputs without a DirectedSequence: scdet cuts when at
 * least one usable cut exists, else equal windows. Pseudo-shots carry no
 * camera plan, alignment or continuity data.
 */
export function derivePseudoShots(
  durationSec: number,
  cuts: DetectedCut[],
  opts: { windowSec?: number; minShotSec?: number } = {},
): { mode: "scdet" | "windows"; shots: ShotSpec[] } {
  const windowSec = opts.windowSec ?? 2.5;
  const minShotSec = opts.minShotSec ?? 0.5;
  const usable = cuts
    .map((c) => c.t)
    .filter((t) => t >= QA_THRESHOLDS.cutEdgeSec && t <= durationSec - QA_THRESHOLDS.cutEdgeSec)
    .sort((a, b) => a - b);
  const bounds: number[] = [0];
  let mode: "scdet" | "windows" = "scdet";
  for (const t of usable) if (t - bounds[bounds.length - 1]! >= minShotSec) bounds.push(t);
  if (bounds.length === 1) {
    mode = "windows";
    for (let t = windowSec; durationSec - t >= windowSec / 2; t += windowSec) bounds.push(t);
  }
  if (durationSec - bounds[bounds.length - 1]! < minShotSec && bounds.length > 1) bounds.pop();
  bounds.push(durationSec);
  const shots: ShotSpec[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const startSec = r3(bounds[i]!);
    shots.push({
      shotId: `pseudo-${i + 1}`,
      sceneId: `pseudo-${i + 1}`,
      segmentId: "",
      index: i,
      narrativePurpose: i === 0 ? "hook" : "context",
      subject: "unknown (legacy output)",
      composition: "centered",
      shotType: "medium",
      cameraMovement: "push_in",
      focalLengthMm: 35,
      depthOfField: "medium",
      lighting: "natural_daylight",
      colorPalette: [],
      durationSec: r3(bounds[i + 1]! - bounds[i]!),
      startSec,
      transitionIn: "hard_cut",
      transitionOut: "hard_cut",
      narrationSegment: "",
      visualAssets: [],
      continuityReferences: [],
      productionMode: "2d_composition",
      renderingInstructions: [`pseudo-shot from ${mode}; camera intent unknown`],
    });
  }
  return { mode, shots };
}

export function writeReport(report: CinematicQaReport, file: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(report, null, 2), "utf8");
}

export const analyzeFinalMp4: AnalyzeFinalMp4 = async (videoPath, sequence, opts = {}) => {
  if (!fs.existsSync(videoPath)) throw new Error(`analyzeFinalMp4: video not found: ${videoPath}`);
  const technical = await probeTechnical(videoPath);
  const pass = await runSignalPass(videoPath, { workDir: opts.workDir, durationSec: technical.durationSec });
  const report = await buildCinematicReport(videoPath, sequence, technical, pass, { targetDurationSec: opts.targetDurationSec });
  if (opts.workDir) writeReport(report, path.join(opts.workDir, "cinematic_qa.json"));
  return report;
};
