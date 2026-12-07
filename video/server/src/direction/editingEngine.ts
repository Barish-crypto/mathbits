/**
 * M30.1 editing engine (A8): narrative-aware cut timing, transition choice and
 * the FFmpeg xfade/concat graph that renders it.
 *
 * Timing honesty: cut points come from the planned shot starts (narration
 * segments) and may only move onto real TTS word gaps (snapCutsToPauses).
 * No beat/onset timestamps are invented here.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import type { EditDecision, PlanEdit, ShotSpec, TransitionKind, XfadeNameFor } from "./types.js";

const execFileAsync = promisify(execFile);

// ───────────────────────── Transition safety ─────────────────────────

export const XFADE_CANDIDATES = [
  "fade",
  "dissolve",
  "smoothleft",
  "smoothright",
  "slideleft",
  "wipeleft",
  "fadeblack",
  "zoomin",
  "hblur",
  "circleopen",
] as const;

/**
 * xfade transitions that produced no unintended black frames (blackdetect
 * d=0.02:pix_th=0.08), no new frozen segments and the exact joined duration
 * when probed with probeXfadeSafety on FFmpeg 9.1 / Windows 10 (2026-12-07):
 * 3×2s 1080x1920@30 clips, 0.3s xfade → 5.400s for all 10 candidates, 0 black
 * segments except fadeblack (2 frames per seam, inside the window), 0 freezes.
 * The M15.1 "1-frame black seam" claim did not reproduce with equal-format inputs.
 */
export const SAFE_XFADE: ReadonlySet<string> = new Set<string>([
  "fade",
  "dissolve",
  "smoothleft",
  "smoothright",
  "slideleft",
  "wipeleft",
  "fadeblack",
  "zoomin",
  "hblur",
  "circleopen",
]);

/** Transitions whose black frames are by design (only inside the overlap window). */
const INTENTIONAL_BLACK = new Set(["fadeblack", "fadewhite"]);

export function xfadeNameFor(kind: TransitionKind): string | null {
  const safeOr = (name: string): string => (SAFE_XFADE.has(name) ? name : "fade");
  switch (kind) {
    case "hard_cut":
    case "match_cut":
      return null;
    case "crossfade":
      return "fade";
    case "dissolve":
      return safeOr("dissolve");
    case "whip_left":
      return SAFE_XFADE.has("smoothleft") ? "smoothleft" : safeOr("slideleft");
    case "whip_right":
      return SAFE_XFADE.has("smoothright") ? "smoothright" : "fade";
    case "zoom_through":
      return safeOr("zoomin");
    case "fade_black":
      return "fadeblack";
    default:
      return "fade";
  }
}
const xfadeNameForContract: XfadeNameFor = xfadeNameFor;
void xfadeNameForContract;

export interface DetectedSegment {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface XfadeProbeResult {
  transition: string;
  safe: boolean;
  expectedSec: number;
  durationSec: number;
  blackSegments: DetectedSegment[];
  unintendedBlackSec: number;
  freezeSegments: DetectedSegment[];
  baselineFreezeSegments: number;
  error?: string;
}

export function parseDetectSegments(stderr: string, kind: "black" | "freeze"): DetectedSegment[] {
  const out: DetectedSegment[] = [];
  if (kind === "black") {
    const re = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)\s+black_duration:\s*([\d.]+)/g;
    for (const m of stderr.matchAll(re)) {
      out.push({ startSec: Number(m[1]), endSec: Number(m[2]), durationSec: Number(m[3]) });
    }
    return out;
  }
  const starts = [...stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...stderr.matchAll(/freeze_end:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  starts.forEach((s, i) => {
    const e = ends[i] ?? Number.NaN;
    out.push({ startSec: s, endSec: e, durationSec: Number.isFinite(e) ? e - s : Number.NaN });
  });
  return out;
}

async function ff(args: string[]): Promise<string> {
  const { stderr } = await execFileAsync(getFFmpegCommand(), args, { maxBuffer: 64 * 1024 * 1024 });
  return stderr;
}

export async function probeDurationSec(file: string): Promise<number> {
  const { stdout } = await execFileAsync(getFFprobeCommand(), [
    "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file,
  ]);
  return Number(stdout.trim());
}

export async function detectBlackAndFreeze(file: string): Promise<{ black: DetectedSegment[]; freeze: DetectedSegment[] }> {
  const stderr = await ff([
    "-hide_banner", "-nostats", "-i", file,
    "-vf", "blackdetect=d=0.02:pix_th=0.08,freezedetect=n=-60dB:d=0.1",
    "-an", "-f", "null", "-",
  ]);
  return { black: parseDetectSegments(stderr, "black"), freeze: parseDetectSegments(stderr, "freeze") };
}

/**
 * Renders three distinct moving 1080x1920 clips, joins them with each candidate
 * xfade and measures black/freeze/duration. Used to (re)derive SAFE_XFADE.
 */
export async function probeXfadeSafety(opts: {
  workDir: string;
  transitions?: readonly string[];
  transitionSec?: number;
  clipSec?: number;
  width?: number;
  height?: number;
  fps?: number;
}): Promise<XfadeProbeResult[]> {
  const td = opts.transitionSec ?? 0.3;
  const clipSec = opts.clipSec ?? 2;
  const w = opts.width ?? 1080;
  const h = opts.height ?? 1920;
  const fps = opts.fps ?? 30;
  const transitions = opts.transitions ?? XFADE_CANDIDATES;
  fs.mkdirSync(opts.workDir, { recursive: true });
  const enc = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps)];
  const sources = [
    `testsrc2=s=${w}x${h}:r=${fps}:d=${clipSec}`,
    `mandelbrot=s=${Math.round(w / 2)}x${Math.round(h / 2)}:r=${fps},trim=duration=${clipSec},scale=${w}:${h}`,
    `smptehdbars=s=${w}x${h}:r=${fps}:d=${clipSec},hue=h=t*120`,
  ];
  const clips: string[] = [];
  for (let i = 0; i < sources.length; i++) {
    const p = path.join(opts.workDir, `probe_src${i}.mp4`);
    if (!fs.existsSync(p)) {
      await ff(["-y", "-v", "error", "-f", "lavfi", "-i", sources[i]!, ...enc, p]);
    }
    clips.push(p);
  }
  const inputs = clips.flatMap((c) => ["-i", c]);
  const baseline = path.join(opts.workDir, "probe_baseline.mp4");
  await ff(["-y", "-v", "error", ...inputs, "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[vout]", "-map", "[vout]", ...enc, baseline]);
  const baseDetect = await detectBlackAndFreeze(baseline);

  const expectedSec = 3 * clipSec - 2 * td;
  const windows = [clipSec - td, 2 * clipSec - 2 * td].map((o) => ({ s: o, e: o + td }));
  const results: XfadeProbeResult[] = [];
  for (const t of transitions) {
    const out = path.join(opts.workDir, `probe_${t}.mp4`);
    const fc =
      `[0:v][1:v]xfade=transition=${t}:duration=${td}:offset=${windows[0]!.s}[x1];` +
      `[x1][2:v]xfade=transition=${t}:duration=${td}:offset=${windows[1]!.s},format=yuv420p[vout]`;
    try {
      await ff(["-y", "-v", "error", ...inputs, "-filter_complex", fc, "-map", "[vout]", ...enc, out]);
      const durationSec = await probeDurationSec(out);
      const { black, freeze } = await detectBlackAndFreeze(out);
      const frame = 1 / fps;
      let unintendedBlackSec = 0;
      for (const b of black) {
        if (INTENTIONAL_BLACK.has(t)) {
          const inside = windows.some((win) => b.startSec >= win.s - frame && b.endSec <= win.e + frame);
          if (inside) continue;
        }
        unintendedBlackSec += b.durationSec;
      }
      const safe =
        unintendedBlackSec === 0 &&
        freeze.length <= baseDetect.freeze.length &&
        Math.abs(durationSec - expectedSec) <= frame + 1e-6;
      results.push({
        transition: t, safe, expectedSec, durationSec, blackSegments: black,
        unintendedBlackSec: round6(unintendedBlackSec), freezeSegments: freeze,
        baselineFreezeSegments: baseDetect.freeze.length,
      });
    } catch (err) {
      results.push({
        transition: t, safe: false, expectedSec, durationSec: Number.NaN, blackSegments: [],
        unintendedBlackSec: Number.NaN, freezeSegments: [], baselineFreezeSegments: baseDetect.freeze.length,
        error: err instanceof Error ? err.message.slice(0, 300) : String(err),
      });
    }
  }
  return results;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

// ───────────────────────── Edit planning ─────────────────────────

export const MIN_SHOT_SEC = 0.8;
export const MAX_HOLD_SEC = 3.4;
export const MAX_HOLD_PAYOFF_SEC = 4.2;
export const HOOK_RANGE_SEC: readonly [number, number] = [1.0, 2.0];
export const RETIME_TOLERANCE = 0.2;
export const MAX_NON_CUT_RATIO = 0.5;
export const CROSSFADE_SEC = 0.3;
export const CROSSFADE_SHORT_SEC = 0.25;
export const DISSOLVE_SEC = 0.4;
export const WHIP_SEC = 0.25;
export const ZOOM_THROUGH_SEC = 0.3;

/**
 * PlanEdit input plus optional context. segmentId/environment/subject are not
 * in the PlanEdit Pick; when absent, segments are inferred from purpose changes
 * and environment changes from shotType changes.
 */
export type EditShotInput = Pick<
  ShotSpec,
  "shotId" | "narrativePurpose" | "shotType" | "cameraMovement" | "durationSec" | "startSec" | "continuityReferences"
> &
  Partial<Pick<ShotSpec, "segmentId" | "environment" | "subject">>;

function maxHoldFor(purpose: ShotSpec["narrativePurpose"]): number {
  return purpose === "payoff" || purpose === "cta" ? MAX_HOLD_PAYOFF_SEC : MAX_HOLD_SEC;
}

/** Planned cut frames from shot starts; falls back to scaled durations when starts are unusable. */
function plannedFrames(shots: EditShotInput[], totalFrames: number, fps: number): number[] {
  const n = shots.length;
  const starts = shots.map((s) => s.startSec);
  const startsUsable =
    starts.every((s) => Number.isFinite(s)) &&
    starts.every((s, i) => i === 0 || s > starts[i - 1]!) &&
    starts[n - 1]! * fps < totalFrames;
  let cuts: number[];
  if (startsUsable) {
    cuts = starts.map((s, i) => (i === 0 ? 0 : Math.round(s * fps)));
  } else {
    const durs = shots.map((s) => (Number.isFinite(s.durationSec) && s.durationSec > 0 ? s.durationSec : 1));
    const sum = durs.reduce((a, b) => a + b, 0);
    let acc = 0;
    cuts = durs.map((d) => {
      const c = Math.round((acc / sum) * totalFrames);
      acc += d;
      return c;
    });
  }
  for (let i = 1; i < n; i++) cuts[i] = Math.max(cuts[i]!, cuts[i - 1]! + 1);
  for (let i = n - 1; i >= 1; i--) cuts[i] = Math.min(cuts[i]!, totalFrames - (n - i));
  return cuts.map((c, i) => (i + 1 < n ? cuts[i + 1]! : totalFrames) - c);
}

interface Bounds {
  planned: number[];
  minF: number;
  maxF: number[];
}

/** Move frames from shot `from` to adjacent shot `to`; returns frames actually moved. */
function transfer(d: number[], from: number, to: number, want: number, cap: number): number {
  const k = Math.max(0, Math.min(want, cap));
  d[from] = d[from]! - k;
  d[to] = d[to]! + k;
  return k;
}

function retime(d: number[], b: Bounds, purposes: ShotSpec["narrativePurpose"][], fps: number): void {
  const n = d.length;
  const lo = (i: number) => Math.max(b.minF, Math.ceil(b.planned[i]! * (1 - RETIME_TOLERANCE)));
  const hi = (i: number) => Math.min(b.maxF[i]!, Math.floor(b.planned[i]! * (1 + RETIME_TOLERANCE)));
  const shrinkCap = (i: number) => Math.max(0, d[i]! - lo(i));
  const growCap = (i: number) => Math.max(0, hi(i) - d[i]!);
  const neighbours = (i: number) => [i + 1, i - 1].filter((j) => j >= 0 && j < n);

  for (let pass = 0; pass < 3; pass++) {
    // Hard minimum: the short shot may grow past its own ±20%, donors may not.
    for (let i = 0; i < n; i++) {
      for (const j of neighbours(i)) {
        if (d[i]! >= b.minF) break;
        transfer(d, j, i, b.minF - d[i]!, shrinkCap(j));
      }
    }
    // Max hold / hook ceiling: shrink within own −20%, recipients within +20% and their max.
    for (let i = 0; i < n; i++) {
      const ceiling = purposes[i] === "hook" ? Math.round(HOOK_RANGE_SEC[1] * fps) : b.maxF[i]!;
      for (const j of neighbours(i)) {
        const excess = d[i]! - ceiling;
        if (excess <= 0) break;
        transfer(d, i, j, excess, Math.min(shrinkCap(i), growCap(j)));
      }
    }
    // Hook floor (soft): grow toward 1.0s within own +20%.
    for (let i = 0; i < n; i++) {
      if (purposes[i] !== "hook") continue;
      const floorF = Math.round(HOOK_RANGE_SEC[0] * fps);
      for (const j of neighbours(i)) {
        const need = floorF - d[i]!;
        if (need <= 0) break;
        transfer(d, j, i, need, Math.min(shrinkCap(j), growCap(i)));
      }
    }
  }
}

function sameSegment(a: EditShotInput, b: EditShotInput): boolean {
  if (a.segmentId && b.segmentId) return a.segmentId === b.segmentId;
  return a.narrativePurpose === b.narrativePurpose;
}

function environmentChanged(a: EditShotInput, b: EditShotInput): { changed: boolean; evidence: string } {
  if (a.environment && b.environment && a.environment !== b.environment) {
    return { changed: true, evidence: `environment ${a.environment}→${b.environment}` };
  }
  if (a.subject && b.subject && a.subject !== b.subject) {
    return { changed: true, evidence: `subject ${a.subject}→${b.subject}` };
  }
  if ((a.environment && b.environment) || (a.subject && b.subject)) {
    return { changed: false, evidence: "same environment/subject" };
  }
  if (a.shotType !== b.shotType) return { changed: true, evidence: `shotType ${a.shotType}→${b.shotType} (env inferred)` };
  return { changed: false, evidence: `same shotType ${a.shotType} (env inferred)` };
}

const NON_CUT_PRIORITY: Record<TransitionKind, number> = {
  hard_cut: 0,
  match_cut: 0,
  crossfade: 1,
  fade_black: 2,
  zoom_through: 3,
  whip_left: 4,
  whip_right: 4,
  dissolve: 5,
};

export function isCut(kind: TransitionKind): boolean {
  return kind === "hard_cut" || kind === "match_cut";
}

export function planEdit(shots: EditShotInput[], opts: { totalSec: number; fps: number }): EditDecision[] {
  const n = shots.length;
  const fps = opts.fps;
  if (!n || !(fps > 0) || !(opts.totalSec > 0)) return [];
  const totalFrames = Math.max(n, Math.round(opts.totalSec * fps));
  const planned = plannedFrames(shots, totalFrames, fps);
  const d = [...planned];
  const purposes = shots.map((s) => s.narrativePurpose);
  const minF = Math.round(MIN_SHOT_SEC * fps);
  const maxF = shots.map((s) => Math.round(maxHoldFor(s.narrativePurpose) * fps));
  retime(d, { planned, minF, maxF }, purposes, fps);

  const kinds: TransitionKind[] = [];
  const secs: number[] = [];
  const reasons: string[] = [];
  let whipUsed = false;
  let zoomUsed = false;
  for (let i = 0; i < n; i++) {
    const cur = shots[i]!;
    if (i === 0) {
      kinds.push("hard_cut");
      secs.push(0);
      reasons.push("first shot: no transition in");
      continue;
    }
    const prev = shots[i - 1]!;
    const env = environmentChanged(prev, cur);
    const shortSide = Math.min(d[i - 1]!, d[i]!) / fps;
    if ((cur.continuityReferences ?? []).includes(prev.shotId)) {
      kinds.push("match_cut");
      secs.push(0);
      reasons.push(`continuity reference to ${prev.shotId}`);
    } else if (sameSegment(prev, cur)) {
      kinds.push("hard_cut");
      secs.push(0);
      reasons.push(cur.segmentId ? `same segment ${cur.segmentId}` : `same purpose ${cur.narrativePurpose} (segment inferred)`);
    } else if (prev.narrativePurpose === "problem" && cur.narrativePurpose === "payoff") {
      kinds.push("dissolve");
      secs.push(DISSOLVE_SEC);
      reasons.push("payoff after problem");
    } else if (
      !whipUsed &&
      prev.narrativePurpose === "hook" &&
      cur.narrativePurpose === "context" &&
      prev.cameraMovement !== "static"
    ) {
      whipUsed = true;
      const left = /left/.test(prev.cameraMovement);
      kinds.push(left ? "whip_left" : "whip_right");
      secs.push(WHIP_SEC);
      reasons.push(`energetic hook→context (hook camera ${prev.cameraMovement})`);
    } else if (!zoomUsed && cur.narrativePurpose === "emphasis") {
      zoomUsed = true;
      kinds.push("zoom_through");
      secs.push(ZOOM_THROUGH_SEC);
      reasons.push("emphasis shot");
    } else if (env.changed) {
      const sec = shortSide < 1.5 ? CROSSFADE_SHORT_SEC : CROSSFADE_SEC;
      kinds.push("crossfade");
      secs.push(sec);
      reasons.push(`new segment, ${env.evidence}`);
    } else {
      kinds.push("hard_cut");
      secs.push(0);
      reasons.push(`new segment, ${env.evidence}`);
    }
  }

  const boundaries = n - 1;
  const cap = Math.floor(boundaries * MAX_NON_CUT_RATIO);
  const nonCut = kinds.map((k, i) => ({ k, i })).filter((x) => x.i > 0 && !isCut(x.k));
  if (nonCut.length > cap) {
    const demote = [...nonCut]
      .sort(
        (a, b) =>
          NON_CUT_PRIORITY[a.k] - NON_CUT_PRIORITY[b.k] ||
          Math.min(d[a.i - 1]!, d[a.i]!) - Math.min(d[b.i - 1]!, d[b.i]!) ||
          b.i - a.i
      )
      .slice(0, nonCut.length - cap);
    for (const { k, i } of demote) {
      reasons[i] = `${reasons[i]}; ${k} demoted to hard_cut (non-cut cap ${cap}/${boundaries})`;
      kinds[i] = "hard_cut";
      secs[i] = 0;
    }
  }

  const out: EditDecision[] = [];
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const s = shots[i]!;
    const notes: string[] = [reasons[i]!];
    const plannedSec = planned[i]! / fps;
    if (d[i] !== planned[i]) notes.push(`retimed ${fmt(plannedSec)}→${fmt(d[i]! / fps)}s`);
    if (d[i]! > maxF[i]!) notes.push(`long_hold ${fmt(d[i]! / fps)}s > ${maxHoldFor(s.narrativePurpose)}s (director should split)`);
    if (d[i]! < minF) notes.push(`short_shot ${fmt(d[i]! / fps)}s < ${MIN_SHOT_SEC}s (neighbours could not donate)`);
    if (s.narrativePurpose === "hook" && d[i]! > Math.round(HOOK_RANGE_SEC[1] * fps)) notes.push("hook_slow");
    let tdFrames = Math.round(secs[i]! * fps);
    if (i > 0 && tdFrames > 0 && tdFrames >= Math.min(d[i - 1]!, d[i]!)) {
      notes.push(`${kinds[i]} → hard_cut (overlap ${tdFrames}f ≥ shot length)`);
      kinds[i] = "hard_cut";
      tdFrames = 0;
    }
    out.push({
      shotId: s.shotId,
      startSec: acc / fps,
      durationSec: d[i]! / fps,
      transitionIn: kinds[i]!,
      transitionSec: tdFrames / fps,
      reason: notes.join("; "),
    });
    acc += d[i]!;
  }
  return out;
}
const planEditContract: PlanEdit = planEdit;
void planEditContract;

function fmt(n: number): string {
  return n.toFixed(2);
}

// ───────────────────────── Render math ─────────────────────────

/** Outgoing clip i is extended by the next transition's overlap so incoming shots start on their planned frame. */
export function clipDurationsForXfade(decisions: EditDecision[]): number[] {
  return decisions.map((d, i) => {
    const next = decisions[i + 1];
    const overlap = next && xfadeNameFor(next.transitionIn) !== null ? next.transitionSec : 0;
    return d.durationSec + overlap;
  });
}

export interface XfadeOffset {
  /** Index of the incoming shot. */
  index: number;
  transition: string;
  offsetSec: number;
  durationSec: number;
}

/** xfade offset = planned start of the incoming shot (relative to the accumulated stream). */
export function xfadeOffsets(decisions: EditDecision[]): XfadeOffset[] {
  const out: XfadeOffset[] = [];
  decisions.forEach((d, i) => {
    const name = i === 0 ? null : xfadeNameFor(d.transitionIn);
    if (name === null || !(d.transitionSec > 0)) return;
    out.push({ index: i, transition: name, offsetSec: d.startSec, durationSec: d.transitionSec });
  });
  return out;
}

const n6 = (x: number) => String(round6(x));

/**
 * -filter_complex body for inputs [0:v]..[N-1:v] (rendered with clipDurationsForXfade)
 * → [vout]. Hard-cut runs are joined with concat; xfade runs only between groups.
 * Every group is normalised with settb=AVTB (and fps when given) because concat
 * outputs 1/1000000 while encoded inputs are e.g. 1/15360, and xfade rejects
 * mismatched timebases.
 */
export function buildXfadeChain(decisions: EditDecision[], opts: { fps?: number } = {}): string {
  const n = decisions.length;
  if (!n) return "";
  const xf = new Map(xfadeOffsets(decisions).map((x) => [x.index, x]));
  const groups: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (i === 0 || xf.has(i)) groups.push([i]);
    else groups[groups.length - 1]!.push(i);
  }
  const norm = `${opts.fps ? `fps=${opts.fps},` : ""}settb=AVTB`;
  const parts: string[] = [];
  groups.forEach((g, gi) => {
    const label = groups.length === 1 ? "[vout]" : `[g${gi}]`;
    const ins = g.map((i) => `[${i}:v]`).join("");
    parts.push(g.length === 1 ? `${ins}${norm}${label}` : `${ins}concat=n=${g.length}:v=1:a=0,${norm}${label}`);
  });
  let acc = "[g0]";
  for (let gi = 1; gi < groups.length; gi++) {
    const x = xf.get(groups[gi]![0]!)!;
    const outLabel = gi === groups.length - 1 ? "[vout]" : `[x${gi}]`;
    parts.push(`${acc}[g${gi}]xfade=transition=${x.transition}:duration=${n6(x.durationSec)}:offset=${n6(x.offsetSec)}${outLabel}`);
    acc = outLabel;
  }
  return parts.join(";");
}

// ───────────────────────── Pause snapping ─────────────────────────

export const SNAP_MAX_SHIFT_SEC = 0.15;

/**
 * Moves internal cut points ≤ maxShiftSec onto real gaps between TTS words
 * (words[k].endSec < words[k+1].startSec). Total length is unchanged; a cut
 * only moves when a whole frame of the gap is reachable and both adjacent
 * shots stay ≥ MIN_SHOT_SEC and longer than their transitions.
 */
export function snapCutsToPauses(
  decisions: EditDecision[],
  words: Array<{ startSec: number; endSec: number }>,
  opts: { fps?: number; maxShiftSec?: number } = {}
): EditDecision[] {
  const fps = opts.fps ?? 30;
  const maxShift = opts.maxShiftSec ?? SNAP_MAX_SHIFT_SEC;
  const out = decisions.map((d) => ({ ...d }));
  if (out.length < 2) return out;
  const sorted = words
    .filter((w) => Number.isFinite(w.startSec) && Number.isFinite(w.endSec))
    .sort((a, b) => a.startSec - b.startSec);
  const gaps: Array<{ s: number; e: number }> = [];
  for (let k = 0; k + 1 < sorted.length; k++) {
    const s = sorted[k]!.endSec;
    const e = sorted[k + 1]!.startSec;
    if (e > s) gaps.push({ s, e });
  }
  const frames = out.map((d) => Math.round(d.startSec * fps));
  const totalFrames = Math.round((out[out.length - 1]!.startSec + out[out.length - 1]!.durationSec) * fps);
  const minF = Math.round(MIN_SHOT_SEC * fps);
  for (let i = 1; i < out.length; i++) {
    const cut = frames[i]! / fps;
    if (gaps.some((g) => cut >= g.s && cut <= g.e)) continue;
    let best: { f: number; gap: { s: number; e: number } } | null = null;
    for (const g of gaps) {
      const fLo = Math.ceil(g.s * fps - 1e-9);
      const fHi = Math.floor(g.e * fps + 1e-9);
      if (fLo > fHi) continue;
      const mid = Math.round(((g.s + g.e) / 2) * fps);
      const candidates = [Math.min(fHi, Math.max(fLo, mid)), Math.min(fHi, Math.max(fLo, frames[i]!))];
      for (const f of candidates) {
        if (Math.abs(f / fps - cut) > maxShift + 1e-9) continue;
        if (!best || Math.abs(f - frames[i]!) < Math.abs(best.f - frames[i]!)) best = { f, gap: g };
      }
    }
    if (!best) continue;
    const prevStart = frames[i - 1]!;
    const nextStart = i + 1 < out.length ? frames[i + 1]! : totalFrames;
    const prevLen = best.f - prevStart;
    const curLen = nextStart - best.f;
    const tdPrev = Math.round(out[i - 1]!.transitionSec * fps);
    const tdCur = Math.round(out[i]!.transitionSec * fps);
    const tdNext = i + 1 < out.length ? Math.round(out[i + 1]!.transitionSec * fps) : 0;
    if (prevLen < minF || curLen < minF || prevLen <= tdPrev || curLen <= Math.max(tdCur, tdNext)) continue;
    const shift = (best.f - frames[i]!) / fps;
    frames[i] = best.f;
    out[i]!.reason += `; snapped ${shift >= 0 ? "+" : ""}${shift.toFixed(3)}s to word gap ${best.gap.s.toFixed(2)}–${best.gap.e.toFixed(2)}s`;
  }
  for (let i = 0; i < out.length; i++) {
    const end = i + 1 < out.length ? frames[i + 1]! : totalFrames;
    out[i]!.startSec = frames[i]! / fps;
    out[i]!.durationSec = (end - frames[i]!) / fps;
  }
  return out;
}

// ───────────────────────── Rhythm ─────────────────────────

export function rhythmStats(decisions: EditDecision[]): {
  meanSec: number;
  cv: number;
  minSec: number;
  maxSec: number;
  nonCutRatio: number;
} {
  const durs = decisions.map((d) => d.durationSec);
  if (!durs.length) return { meanSec: 0, cv: 0, minSec: 0, maxSec: 0, nonCutRatio: 0 };
  const mean = durs.reduce((a, b) => a + b, 0) / durs.length;
  const variance = durs.reduce((a, b) => a + (b - mean) ** 2, 0) / durs.length;
  const boundaries = decisions.length - 1;
  const nonCut = decisions.filter((d, i) => i > 0 && !isCut(d.transitionIn) && d.transitionSec > 0).length;
  return {
    meanSec: round6(mean),
    cv: mean > 0 ? round6(Math.sqrt(variance) / mean) : 0,
    minSec: Math.min(...durs),
    maxSec: Math.max(...durs),
    nonCutRatio: boundaries > 0 ? round6(nonCut / boundaries) : 0,
  };
}
