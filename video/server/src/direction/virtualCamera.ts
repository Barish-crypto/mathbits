/**
 * M30.1 virtual camera for stills (A5).
 *
 * Builds eased, keyframed framing paths on the source image plane and compiles
 * them to an FFmpeg filter chain. Every move here is a 2D crop/zoom/roll of a
 * still image, so the honest label is "2d_transform" ("static" when nothing
 * moves) — never "true_3d". Orbit is a 2D approximation (lateral shift + small
 * roll + zoom), not a viewpoint change.
 */
import type {
  CameraKeyframe,
  CameraMovement,
  CameraPath,
  CameraPathForShot,
  CompileCameraFor2D,
  CompiledCamera,
  Easing,
  EvaluateCamera,
  MotionClass,
  ShotSpec,
  ShotType,
} from "./types.js";
import { ease, easeExpr } from "./easing.js";

type ShotInput = Parameters<CameraPathForShot>[0];

/** Paths are normalised; speed caps and roll coverage assume a 9:16 portrait frame (height / width). */
export const FRAME_ASPECT_HW = 16 / 9;
export const MAX_BASE_ZOOM = 3.2;
/**
 * Base crop on a source still. A tighter digital crop only magnifies pixels (live run:
 * a 3.2× "macro" on a phone photo read as an abstract blur), so tight shot types must
 * come from the asset itself, not from zooming into it.
 */
export const STILL_MAX_BASE_ZOOM = 1.5;
export const MAX_ZOOM = 4;
/** Peak apparent speed cap, in output frame widths per second. */
export const MAX_SPEED_FRAME_WIDTHS_PER_SEC = 0.08;
export const PUNCHY_SPEED_FRAME_WIDTHS_PER_SEC = 0.1;
export const MAX_ROLL_DEG = 1.5;
/** Shot length at which a move reaches full amplitude. */
export const REFERENCE_DURATION_SEC = 4;

const ALL_MOVEMENTS: readonly CameraMovement[] = [
  "static",
  "push_in",
  "pull_out",
  "pan_left",
  "pan_right",
  "tilt_up",
  "tilt_down",
  "dolly_in",
  "dolly_out",
  "truck_left",
  "truck_right",
  "orbit_left",
  "orbit_right",
  "crane_up",
  "crane_down",
  "tracking",
  "handheld_drift",
];
export const CAMERA_MOVEMENTS = ALL_MOVEMENTS;

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : v > hi ? hi : v;
}

function round6(v: number): number {
  return Math.round(v * 1e6) / 1e6;
}

export function motionClassForMovement(m: CameraMovement): MotionClass {
  return m === "static" ? "static" : "2d_transform";
}

/** Normalised half-extents of a (possibly rolled) crop window at `zoom`. */
export function windowHalfExtents(zoom: number, rotationDeg = 0, aspectHW = FRAME_ASPECT_HW): { hx: number; hy: number } {
  const z = Math.max(1, zoom);
  const r = (Math.abs(rotationDeg) * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { hx: (c + aspectHW * s) / (2 * z), hy: (c + s / aspectHW) / (2 * z) };
}

/** Smallest zoom at which a window rolled by `rotationDeg` still covers only source pixels. */
export function minZoomForRoll(rotationDeg: number, aspectHW = FRAME_ASPECT_HW): number {
  const { hx, hy } = windowHalfExtents(1, rotationDeg, aspectHW);
  return Math.max(1, 2 * hx, 2 * hy);
}

function clampWindow(k: CameraKeyframe, aspectHW = FRAME_ASPECT_HW): CameraKeyframe {
  const rot = clamp(k.rotationDeg ?? 0, -MAX_ROLL_DEG, MAX_ROLL_DEG);
  const zoom = clamp(Math.max(k.zoom, minZoomForRoll(rot, aspectHW)), 1, MAX_ZOOM);
  const { hx, hy } = windowHalfExtents(zoom, rot, aspectHW);
  const out: CameraKeyframe = {
    ...k,
    t: clamp(k.t, 0, 1),
    zoom: round6(zoom),
    cx: round6(hx >= 0.5 ? 0.5 : clamp(k.cx, hx, 1 - hx)),
    cy: round6(hy >= 0.5 ? 0.5 : clamp(k.cy, hy, 1 - hy)),
  };
  if (rot !== 0 || k.rotationDeg !== undefined) out.rotationDeg = round6(rot);
  return out;
}

// ───────────────────────── Shot → base framing ─────────────────────────

const DEFAULT_FOCAL_BY_TYPE: Record<ShotType, number> = {
  extreme_wide: 16,
  wide: 24,
  establishing: 20,
  aerial: 18,
  medium: 35,
  tracking: 35,
  over_the_shoulder: 40,
  point_of_view: 28,
  medium_close_up: 50,
  close_up: 70,
  extreme_close_up: 90,
  macro: 85,
};

/** Wide shots read better with slower moves; very tight shots magnify motion. */
const AMPLITUDE_BY_TYPE: Partial<Record<ShotType, number>> = {
  extreme_wide: 0.8,
  establishing: 0.8,
  aerial: 0.85,
  extreme_close_up: 0.75,
  macro: 0.7,
  close_up: 0.9,
};

export function baseZoomForFocal(focalLengthMm: number | undefined, shotType?: ShotType): number {
  const f = typeof focalLengthMm === "number" && Number.isFinite(focalLengthMm) && focalLengthMm > 0
    ? focalLengthMm
    : DEFAULT_FOCAL_BY_TYPE[shotType ?? "medium"] ?? 35;
  return clamp(f / 24, 1, MAX_BASE_ZOOM);
}

function compositionCentre(c: ShotSpec["composition"]): { cx: number; cy: number } {
  switch (c) {
    case "rule_of_thirds_left":
      return { cx: 0.4, cy: 0.5 };
    case "rule_of_thirds_right":
      return { cx: 0.6, cy: 0.5 };
    case "negative_space_top":
      return { cx: 0.5, cy: 0.56 };
    default:
      return { cx: 0.5, cy: 0.5 };
  }
}

function isPunchy(shot: ShotInput): boolean {
  return shot.narrativePurpose === "hook" || shot.narrativePurpose === "emphasis";
}

/** 0.25..1 (×1.2 for hook/emphasis): short shots move less. */
export function amplitudeForShot(shot: Pick<ShotInput, "durationSec" | "shotType" | "narrativePurpose">): number {
  const dur = Number.isFinite(shot.durationSec) && shot.durationSec > 0 ? shot.durationSec : 3;
  const byDuration = clamp(dur / REFERENCE_DURATION_SEC, 0.25, 1);
  const byType = AMPLITUDE_BY_TYPE[shot.shotType] ?? 1;
  const punch = shot.narrativePurpose === "hook" || shot.narrativePurpose === "emphasis" ? 1.2 : 1;
  return byDuration * byType * punch;
}

// ───────────────────────── Movement builders ─────────────────────────

interface Frame {
  cx: number;
  cy: number;
  z: number;
}

type Kf = Omit<CameraKeyframe, "focalLengthMm">;

/** Shift a pair of centres together so both fit inside [lo, hi]. */
function fitPair(a: number, b: number, lo: number, hi: number): [number, number] {
  if (lo >= hi) return [0.5, 0.5];
  const span = Math.min(Math.abs(b - a), hi - lo);
  const dir = b >= a ? 1 : -1;
  const mid = clamp((a + b) / 2, lo + span / 2, hi - span / 2);
  return [mid - (dir * span) / 2, mid + (dir * span) / 2];
}

/**
 * Keyframes for `movement` at motion scale `s` (1 = full amplitude). Travel is
 * expressed in output-frame units then converted to source-plane units.
 */
function buildKeyframes(movement: CameraMovement, base: Frame, s: number, durationSec: number): Kf[] {
  const { cx, cy, z } = base;
  const two = (a: Partial<Kf>, b: Partial<Kf>, easing: Easing = "ease_in_out"): Kf[] => [
    { t: 0, cx, cy, zoom: z, ...a },
    { t: 1, cx, cy, zoom: z, easing, ...b },
  ];
  const lateral = (frameWidths: number, sign: 1 | -1, zMin = z, easing: Easing = "ease_in_out"): Kf[] => {
    // Need 1 - 1/zoom ≥ travel/zoom → zoom ≥ 1 + travel (plus a small margin).
    const zoom = Math.min(MAX_ZOOM, Math.max(zMin, 1 + frameWidths + 0.02));
    const d = frameWidths / zoom;
    const half = 0.5 / zoom;
    const [a, b] = fitPair(cx - (sign * d) / 2, cx + (sign * d) / 2, half, 1 - half);
    return two({ cx: a, zoom }, { cx: b, zoom }, easing);
  };
  const vertical = (frameHeights: number, sign: 1 | -1, z0 = z, z1 = z): Kf[] => {
    const zMin = Math.min(z0, z1);
    const lift = Math.max(0, 1 + frameHeights + 0.02 - zMin);
    const a0 = Math.min(MAX_ZOOM, z0 + lift);
    const a1 = Math.min(MAX_ZOOM, z1 + lift);
    const d = frameHeights / Math.min(a0, a1);
    const half = 0.5 / Math.min(a0, a1);
    const [p, q] = fitPair(cy - (sign * d) / 2, cy + (sign * d) / 2, half, 1 - half);
    return two({ cy: p, zoom: a0 }, { cy: q, zoom: a1 });
  };

  switch (movement) {
    case "static":
      return two({}, {}, "linear");
    case "push_in":
      return two({}, { zoom: z * (1 + 0.2 * s) });
    case "pull_out":
      return two({ zoom: z * (1 + 0.2 * s) }, {});
    case "dolly_in":
      return two({}, { zoom: z * (1 + 0.22 * s), cy: cy - 0.03 * s });
    case "dolly_out":
      return two({ zoom: z * (1 + 0.22 * s), cy: cy - 0.03 * s }, {});
    case "pan_left":
      return lateral(0.16 * s, -1);
    case "pan_right":
      return lateral(0.16 * s, 1);
    // Truck: camera translates, so frame a touch tighter (nearer subject) with a
    // smoothstep profile; pan keeps the lens framing with cubic ease_in_out.
    case "truck_left":
      return lateral(0.24 * s, -1, z * 1.06, "smoothstep");
    case "truck_right":
      return lateral(0.24 * s, 1, z * 1.06, "smoothstep");
    case "tilt_up":
      return vertical(0.1 * s, -1);
    case "tilt_down":
      return vertical(0.1 * s, 1);
    case "crane_up":
      return vertical(0.12 * s, -1, z * (1 + 0.12 * s), z);
    case "crane_down":
      return vertical(0.12 * s, 1, z, z * (1 + 0.12 * s));
    case "orbit_left":
    case "orbit_right": {
      const sign = movement === "orbit_left" ? -1 : 1;
      const roll = Math.min(MAX_ROLL_DEG, 1.2 * s);
      const zoom0 = Math.max(z, minZoomForRoll(roll) + 0.15 * s + 0.02);
      const zoom1 = zoom0 * (1 + 0.08 * s);
      const d = (0.14 * s) / zoom0;
      const { hx } = windowHalfExtents(zoom0, roll);
      const [a, b] = fitPair(cx - (sign * d) / 2, cx + (sign * d) / 2, hx, 1 - hx);
      return two(
        { cx: a, zoom: zoom0, rotationDeg: 0 },
        { cx: b, zoom: zoom1, rotationDeg: -sign * roll }
      );
    }
    case "tracking": {
      // ease_in → linear → ease_out with matched velocities at the joins:
      // cubic ease_in ends at 3·Δ1/0.15 = linear Δ2/0.7 → Δ1 = Δ2·0.15/(3·0.7).
      const travel = 0.26 * s;
      const zoom = Math.min(MAX_ZOOM, Math.max(z, 1 + travel + 0.02));
      const total = travel / zoom;
      const mid = total / (1 + (2 * 0.15) / (3 * 0.7));
      const edge = (total - mid) / 2;
      const half = 0.5 / zoom;
      const [a, b] = fitPair(cx - total / 2, cx + total / 2, half, 1 - half);
      const k = (b - a) / total;
      return [
        { t: 0, cx: a, cy, zoom },
        { t: 0.15, cx: a + edge * k, cy, zoom, easing: "ease_in" },
        { t: 0.85, cx: a + (edge + mid) * k, cy, zoom, easing: "linear" },
        { t: 1, cx: b, cy, zoom, easing: "ease_out" },
      ];
    }
    case "handheld_drift": {
      // Deterministic sum-of-sines sampled in seconds (frequency independent of
      // shot length); ease_in_out between samples approximates the sine shape.
      const dur = Math.max(0.5, durationSec);
      const segments = clamp(Math.round(dur * 1.5), 2, 12);
      const zoom = Math.min(MAX_ZOOM, Math.max(z, 1.07));
      const ax = (0.014 * Math.min(1, 1.4 * s)) / zoom;
      const ay = (0.011 * Math.min(1, 1.4 * s)) / zoom;
      const kfs: Kf[] = [];
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const sec = t * dur;
        const nx = 0.62 * Math.sin(2 * Math.PI * (0.41 * sec + 0.13)) + 0.38 * Math.sin(2 * Math.PI * (0.97 * sec + 0.57));
        const ny = 0.58 * Math.sin(2 * Math.PI * (0.33 * sec + 0.71)) + 0.42 * Math.sin(2 * Math.PI * (0.83 * sec + 0.29));
        const nz = Math.sin(2 * Math.PI * (0.23 * sec + 0.37));
        const k: Kf = { t, cx: cx + ax * nx, cy: cy + ay * ny, zoom: zoom * (1 + 0.006 * nz) };
        if (i > 0) k.easing = "ease_in_out";
        kfs.push(k);
      }
      return kfs;
    }
  }
}

/** Upper-bound apparent speed (output frame widths / second) of a path, sampled. */
export function peakApparentSpeed(path: CameraPath, durationSec: number, samples = 240): number {
  const dur = Math.max(1e-3, durationSec);
  let peak = 0;
  let prev = evaluateCamera(path, 0);
  for (let i = 1; i <= samples; i++) {
    const cur = evaluateCamera(path, i / samples);
    const dt = dur / samples;
    const z = (prev.zoom + cur.zoom) / 2;
    const vx = Math.abs(cur.cx - prev.cx) * z;
    const vy = Math.abs(cur.cy - prev.cy) * z * FRAME_ASPECT_HW;
    // Frame edge (half a frame width from centre) under zoom.
    const vz = 0.5 * Math.abs(Math.log(cur.zoom / prev.zoom));
    // Frame corner under roll: half-diagonal in frame widths × angle.
    const vr = 0.5 * Math.hypot(1, FRAME_ASPECT_HW) * Math.abs(((cur.rotationDeg ?? 0) - (prev.rotationDeg ?? 0)) * Math.PI / 180);
    peak = Math.max(peak, (vx + vy + vz + vr) / dt);
    prev = cur;
  }
  return peak;
}

function finalisePath(movement: CameraMovement, kfs: Kf[]): CameraPath {
  const keyframes = kfs.map((k) => {
    const c = clampWindow(k as CameraKeyframe);
    return { ...c, focalLengthMm: round6(24 * c.zoom) };
  });
  return { movement, keyframes, motionClass: motionClassForMovement(movement) };
}

export const cameraPathForShot: CameraPathForShot = (shot) => {
  const movement: CameraMovement = ALL_MOVEMENTS.includes(shot.cameraMovement) ? shot.cameraMovement : "static";
  const dur = Number.isFinite(shot.durationSec) && shot.durationSec > 0 ? shot.durationSec : 3;
  const zBase = Math.min(STILL_MAX_BASE_ZOOM, baseZoomForFocal(shot.focalLengthMm, shot.shotType));
  const centre = compositionCentre(shot.composition);
  const half = 0.5 / zBase;
  const base: Frame = {
    z: zBase,
    cx: clamp(centre.cx, half, 1 - half),
    cy: clamp(centre.cy, half, 1 - half),
  };
  const cap = isPunchy(shot) ? PUNCHY_SPEED_FRAME_WIDTHS_PER_SEC : MAX_SPEED_FRAME_WIDTHS_PER_SEC;
  let s = amplitudeForShot(shot);
  let path = finalisePath(movement, buildKeyframes(movement, base, s, dur));
  if (movement !== "static") {
    for (let i = 0; i < 4; i++) {
      const v = peakApparentSpeed(path, dur);
      if (v <= cap * 1.001) break;
      s *= (cap / v) * 0.98;
      path = finalisePath(movement, buildKeyframes(movement, base, s, dur));
    }
  }
  if (shot.productionMode === "2_5d_layered" && movement !== "static") {
    // Hint for the compositor only; this camera itself stays a 2D transform.
    path.parallaxStrength = round6(0.35 * Math.min(1, s));
  }
  return path;
};

// ───────────────────────── Evaluation ─────────────────────────

function sortedKeyframes(path: CameraPath): CameraKeyframe[] {
  const kfs = (path.keyframes ?? []).filter((k) => k && Number.isFinite(k.t));
  if (kfs.length === 0) return [{ t: 0, cx: 0.5, cy: 0.5, zoom: 1 }];
  return [...kfs].sort((a, b) => a.t - b.t);
}

/** Unclamped eased interpolation — exactly what the compiled FFmpeg expressions compute. */
export function interpolateCamera(path: CameraPath, t: number): CameraKeyframe {
  const kfs = sortedKeyframes(path);
  const p = clamp(t, 0, 1);
  let i = 0;
  while (i < kfs.length - 2 && p > kfs[i + 1].t) i++;
  const a = kfs[i];
  const b = kfs[Math.min(i + 1, kfs.length - 1)];
  const span = b.t - a.t;
  const u = span > 1e-9 ? (p - a.t) / span : p >= b.t ? 1 : 0;
  const e = a === b ? 0 : ease(b.easing ?? "ease_in_out", u);
  const za = Math.max(1, a.zoom);
  const zb = Math.max(1, b.zoom);
  const ra = a.rotationDeg ?? 0;
  const rb = b.rotationDeg ?? 0;
  const k: CameraKeyframe = {
    t: p,
    cx: a.cx + (b.cx - a.cx) * e,
    cy: a.cy + (b.cy - a.cy) * e,
    zoom: za * Math.pow(zb / za, e),
    easing: b.easing,
  };
  if (a.rotationDeg !== undefined || b.rotationDeg !== undefined) k.rotationDeg = ra + (rb - ra) * e;
  return k;
}

export const evaluateCamera: EvaluateCamera = (path, t) => {
  const c = clampWindow(interpolateCamera(path, t));
  return { ...c, t: clamp(t, 0, 1), focalLengthMm: round6(24 * c.zoom) };
};

// ───────────────────────── FFmpeg expressions ─────────────────────────

function num(v: number): string {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? "0" : String(r);
}

type Axis = "cx" | "cy" | "zoom" | "rotationDeg";

function axisValue(k: CameraKeyframe, axis: Axis): number {
  if (axis === "rotationDeg") return k.rotationDeg ?? 0;
  if (axis === "zoom") return Math.max(1, k.zoom);
  return k[axis];
}

/**
 * Piecewise eased expression of one axis over progress `p` (an FFmpeg
 * expression in [0,1], ideally `ld(9)`). Zoom interpolates geometrically.
 * Uses expression register 0 as scratch.
 */
export function axisExpr(path: CameraPath, axis: Axis, p: string): string {
  const kfs = sortedKeyframes(path);
  const values = kfs.map((k) => axisValue(k, axis));
  if (values.every((v) => Math.abs(v - values[0]) < 1e-9)) return num(values[0]);
  let expr = num(values[values.length - 1]);
  for (let i = kfs.length - 2; i >= 0; i--) {
    const a = values[i];
    const b = values[i + 1];
    const t0 = kfs[i].t;
    const span = kfs[i + 1].t - t0;
    let seg: string;
    if (Math.abs(b - a) < 1e-9 || span <= 1e-9) {
      seg = num(span <= 1e-9 ? b : a);
    } else {
      const u = `st(0,clip((${p}-${num(t0)})/${num(span)},0,1))`;
      const e = easeExpr(kfs[i + 1].easing ?? "ease_in_out", "ld(0)");
      seg = axis === "zoom"
        ? `(${u};${num(a)}*pow(${num(b / a)},${e}))`
        : `(${u};${num(a)}+${num(b - a)}*${e})`;
    }
    expr = i === kfs.length - 2 ? seg : `if(lt(${p},${num(kfs[i + 1].t)}),${seg},${expr})`;
  }
  return expr;
}

function pathHasRoll(path: CameraPath): boolean {
  return path.keyframes.some((k) => Math.abs(k.rotationDeg ?? 0) > 1e-6);
}

function pathIsStatic(path: CameraPath): boolean {
  const kfs = sortedKeyframes(path);
  const f = kfs[0];
  return kfs.every((k) =>
    Math.abs(k.cx - f.cx) < 1e-9 && Math.abs(k.cy - f.cy) < 1e-9 && Math.abs(k.zoom - f.zoom) < 1e-9 &&
    Math.abs((k.rotationDeg ?? 0) - (f.rotationDeg ?? 0)) < 1e-9
  );
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

export type CompileStrategy = "perspective" | "zoompan";

export interface CompileOptions {
  durationSec: number;
  fps: number;
  outW: number;
  outH: number;
  strategy?: CompileStrategy;
  /** Working canvas as a multiple of the output size. */
  supersample?: number;
}

/** Working canvas size the compiled filter expects. */
export function workingCanvasSize(outW: number, outH: number, strategy: CompileStrategy = DEFAULT_STRATEGY, supersample?: number): { workW: number; workH: number } {
  const ss = supersample ?? DEFAULT_SUPERSAMPLE[strategy];
  return { workW: even(outW * ss), workH: even(outH * ss) };
}

/**
 * Exact filter the renderer must place before the compiled camera filter.
 * It keeps a single source frame (the compiled filter generates every output
 * frame itself), then scales/crops to cover the working canvas.
 */
export function prepareCanvasFilter(workW: number, workH: number): string {
  const w = even(workW);
  const h = even(workH);
  return `trim=end_frame=1,setpts=PTS-STARTPTS,scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`;
}

const DEFAULT_STRATEGY: CompileStrategy = "perspective";
const DEFAULT_SUPERSAMPLE: Record<CompileStrategy, number> = { perspective: 2, zoompan: 4 };

function frameCount(durationSec: number, fps: number): number {
  const dur = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 2;
  const rate = Number.isFinite(fps) && fps > 0 ? fps : 30;
  return Math.max(1, Math.round(dur * rate));
}

/** Repeat the single canvas frame n times on an exact 1/fps timebase (no dup/drop). */
function loopFrames(n: number, fps: number): string {
  return `loop=loop=${n - 1}:size=1:start=0,settb=1/${fps},setpts=N,fps=${fps}`;
}

/** perspective: true sub-pixel bilinear warp of the (rolled) window, then downscale. */
function perspectiveFilter(path: CameraPath, n: number, fps: number, outW: number, outH: number): string {
  const last = Math.max(1, n - 1);
  const p = `ld(9)`;
  const pre = `st(9,clip(on/${last},0,1));`;
  const cx = axisExpr(path, "cx", p);
  const cy = axisExpr(path, "cy", p);
  const z = axisExpr(path, "zoom", p);
  const roll = pathHasRoll(path);
  // Registers: 1 cx(px) 2 cy(px) 3 half-w 4 half-h 5 cos 6 sin.
  const setup = [
    pre,
    `st(1,(${cx})*W);`,
    `st(2,(${cy})*H);`,
    `st(7,${z});`,
    `st(3,W/2/ld(7));`,
    `st(4,H/2/ld(7));`,
    roll ? `st(8,(${axisExpr(path, "rotationDeg", p)})*PI/180);st(5,cos(ld(8)));st(6,sin(ld(8)));` : "",
  ].join("");
  const corner = (sx: -1 | 1, sy: -1 | 1, coord: "x" | "y"): string => {
    const dx = `${sx}*ld(3)`;
    const dy = `${sy}*ld(4)`;
    if (!roll) return coord === "x" ? `${setup}ld(1)+${dx}` : `${setup}ld(2)+${dy}`;
    return coord === "x"
      ? `${setup}ld(1)+(${dx})*ld(5)-(${dy})*ld(6)`
      : `${setup}ld(2)+(${dx})*ld(6)+(${dy})*ld(5)`;
  };
  const args = [
    `x0='${corner(-1, -1, "x")}'`, `y0='${corner(-1, -1, "y")}'`,
    `x1='${corner(1, -1, "x")}'`, `y1='${corner(1, -1, "y")}'`,
    `x2='${corner(-1, 1, "x")}'`, `y2='${corner(-1, 1, "y")}'`,
    `x3='${corner(1, 1, "x")}'`, `y3='${corner(1, 1, "y")}'`,
  ].join(":");
  return [
    loopFrames(n, fps),
    `perspective=${args}:interpolation=linear:sense=source:eval=frame`,
    `scale=${outW}:${outH}:flags=bicubic`,
  ].join(",");
}

/** zoompan on a supersampled canvas; integer crop offsets are 1/supersample output px. */
function zoompanFilter(path: CameraPath, n: number, fps: number, outW: number, outH: number): string {
  const last = Math.max(1, n - 1);
  const p = `ld(9)`;
  const pre = `st(9,clip(on/${last},0,1));`;
  const z = `${pre}${axisExpr(path, "zoom", p)}`;
  const x = `${pre}(${axisExpr(path, "cx", p)})*iw-iw/zoom/2`;
  const y = `${pre}(${axisExpr(path, "cy", p)})*ih-ih/zoom/2`;
  return `zoompan=z='${z}':x='${x}':y='${y}':d=${n}:s=${outW}x${outH}:fps=${fps}`;
}

export function compileCameraWithStrategy(path: CameraPath, opts: CompileOptions): CompiledCamera {
  const strategy = opts.strategy ?? DEFAULT_STRATEGY;
  const fps = Number.isFinite(opts.fps) && opts.fps > 0 ? opts.fps : 30;
  const outW = even(Number.isFinite(opts.outW) && opts.outW > 0 ? opts.outW : 1080);
  const outH = even(Number.isFinite(opts.outH) && opts.outH > 0 ? opts.outH : 1920);
  const n = frameCount(opts.durationSec, fps);
  const { workW, workH } = workingCanvasSize(outW, outH, strategy, opts.supersample);
  const isStatic = pathIsStatic(path);
  const motionClass: MotionClass = isStatic ? "static" : path.motionClass === "static" ? "2d_transform" : path.motionClass;
  let filter: string;
  if (isStatic) {
    const k = evaluateCamera(path, 0);
    const w = even(workW / k.zoom);
    const h = even(workH / k.zoom);
    const x = Math.round(clamp(k.cx * workW - w / 2, 0, workW - w));
    const y = Math.round(clamp(k.cy * workH - h / 2, 0, workH - h));
    filter = [
      `crop=${w}:${h}:${x}:${y}`,
      `scale=${outW}:${outH}:flags=lanczos`,
      loopFrames(n, fps),
    ].join(",");
  } else if (strategy === "zoompan") {
    filter = zoompanFilter(path, n, fps, outW, outH);
  } else {
    filter = perspectiveFilter(path, n, fps, outW, outH);
  }
  filter += `,trim=end_frame=${n}`;
  return {
    filter,
    prepareFilter: prepareCanvasFilter(workW, workH),
    workW,
    workH,
    motionClass,
    description: describeCamera(path),
  };
}

export const compileCameraFor2D: CompileCameraFor2D = (path, opts) => compileCameraWithStrategy(path, opts);

// ───────────────────────── Description ─────────────────────────

export function describeCamera(path: CameraPath): string {
  const kfs = sortedKeyframes(path);
  const a = kfs[0];
  const b = kfs[kfs.length - 1];
  const f = (k: CameraKeyframe) =>
    `(${k.cx.toFixed(3)},${k.cy.toFixed(3)}) z${k.zoom.toFixed(3)}` +
    (k.rotationDeg ? ` roll${k.rotationDeg.toFixed(2)}°` : "");
  const easings = [...new Set(kfs.slice(1).map((k) => k.easing ?? "ease_in_out"))].join("/");
  const label = path.motionClass === "static" || pathIsStatic(path)
    ? `static framing ${f(a)} [static]`
    : `${path.movement} ${f(a)} → ${f(b)}, ${kfs.length} keyframes, ${easings} [${path.motionClass}: 2D crop/zoom${pathHasRoll(path) ? "/roll" : ""} of a still${path.movement.startsWith("orbit") ? ", orbit approximated in 2D" : ""}]`;
  return path.parallaxStrength ? `${label} parallaxHint=${path.parallaxStrength}` : label;
}
