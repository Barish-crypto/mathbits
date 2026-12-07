/**
 * M30.1 procedural true-3D shot: an abstract "concept" scene (floor tiles, floating
 * blocks / coins / cards, distant pillars, per-object depth fog) rasterised by the M19
 * CPU renderer (virtualProduction/renderTrue3d.ts) through a moving perspective camera,
 * then encoded with libx264 ultrafast.
 *
 * Honest limits of the M19 rasteriser: axis-aligned boxes and planes only (coins are flat
 * squares), flat per-face shading, no anti-aliasing, triangles crossing the near plane are
 * dropped, fog is per object (colour lerp by camera distance), not per pixel.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { renderTrue3dFrame } from "../virtualProduction/renderTrue3d.js";
import type { CameraState, MeshPrim, TimelineFrame, Vec3, VirtualWorld } from "../virtualProduction/types.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import type { CameraMovement } from "./types.js";

export type Rgb = [number, number, number];

export interface ProceduralShotOptions {
  durationSec: number;
  fps: number;
  outW: number;
  outH: number;
  movement: CameraMovement;
  palette: string[];
  outPath: string;
  label?: string;
  /** Internal raster size as a fraction of outW×outH; upscaled with lanczos. */
  renderScale?: number;
}

export interface ProceduralShotResult {
  outPath: string;
  motionClass: "true_3d";
  frames: number;
  renderMs: number;
  renderW: number;
  renderH: number;
  rasterMs: number;
  encodeMs: number;
}

/**
 * Measured on Xeon E5-2680 v4 (single-threaded JS raster), 2s @30fps: 1080×1920 ≈ 8.3s,
 * 540×960 + lanczos ≈ 2.6s. Full size is inside the ~20s budget, so it is the default;
 * pass renderScale 0.5 for previews or long shots.
 */
export const DEFAULT_RENDER_SCALE = 1;

const NAMED_COLORS: Readonly<Record<string, Rgb>> = {
  black: [12, 12, 14],
  white: [235, 235, 235],
  gray: [128, 128, 128],
  grey: [128, 128, 128],
  red: [210, 50, 50],
  crimson: [180, 20, 50],
  orange: [240, 140, 40],
  amber: [255, 176, 0],
  gold: [230, 180, 60],
  yellow: [240, 210, 60],
  cream: [240, 228, 200],
  beige: [215, 195, 160],
  brown: [120, 80, 50],
  green: [60, 170, 90],
  emerald: [20, 160, 110],
  mint: [150, 230, 190],
  olive: [120, 130, 60],
  teal: [30, 150, 150],
  cyan: [60, 200, 220],
  blue: [50, 100, 210],
  navy: [25, 40, 90],
  indigo: [70, 50, 160],
  purple: [130, 60, 180],
  violet: [150, 90, 210],
  magenta: [210, 60, 170],
  pink: [240, 130, 170],
  silver: [190, 195, 205],
  charcoal: [45, 48, 54],
  slate: [80, 95, 115],
};

export const DEFAULT_PALETTE: readonly Rgb[] = [
  [30, 40, 70],
  [230, 180, 60],
  [60, 200, 220],
  [240, 130, 170],
  [235, 235, 235],
];

/** Parses "#rrggbb" / "rrggbb" / colour words (first known word in a phrase, e.g. "warm amber"). */
export function parsePalette(palette: string[] | undefined): Rgb[] {
  const out: Rgb[] = [];
  for (const raw of palette ?? []) {
    const s = String(raw || "").trim().toLowerCase();
    const hex = /^#?([0-9a-f]{6})$/.exec(s);
    if (hex) {
      const v = parseInt(hex[1], 16);
      out.push([(v >> 16) & 255, (v >> 8) & 255, v & 255]);
      continue;
    }
    const word = s.split(/[^a-z]+/).find((w) => w in NAMED_COLORS);
    if (word) out.push(NAMED_COLORS[word]);
  }
  return out.length >= 2 ? out : out.length === 1 ? [out[0], ...DEFAULT_PALETTE.slice(1)] : [...DEFAULT_PALETTE];
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scaleRgb(c: Rgb, k: number): Rgb {
  return [Math.min(255, Math.round(c[0] * k)), Math.min(255, Math.round(c[1] * k)), Math.min(255, Math.round(c[2] * k))];
}

function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];
}

function luma(c: Rgb): number {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}

interface Floater {
  mesh: MeshPrim;
  phase: number;
}

export interface ConceptScene {
  ambient: Rgb;
  fog: Rgb;
  statics: MeshPrim[];
  floaters: Floater[];
}

/** Deterministic concept scene for a palette + label seed. */
export function buildConceptScene(palette: Rgb[], label = "concept"): ConceptScene {
  const rnd = mulberry32(hashString(label));
  const sorted = [...palette].sort((a, b) => luma(a) - luma(b));
  const dark = sorted[0];
  const accents = palette.filter((c) => c !== dark);
  const ambient = scaleRgb(dark, 0.55).map((v) => Math.max(10, v)) as Rgb;
  // M19 drawSkyFloor paints the un-tiled floor band ≈ rgb(36,39,47); fog converges there.
  const fog = mixRgb(ambient, [36, 39, 47], 0.6);
  const statics: MeshPrim[] = [];
  const tileA = scaleRgb(mixRgb(dark, [60, 60, 70], 0.5), 0.9);
  const tileB = scaleRgb(tileA, 1.35);
  const addTiles = (x0: number, x1: number, z0: number, z1: number, step: number) => {
    for (let ix = x0; ix < x1; ix += step) {
      for (let iz = z0; iz < z1; iz += step) {
        statics.push({
          id: `tile-${ix}-${iz}`,
          kind: "plane",
          center: { x: ix + step / 2, y: 0, z: iz + step / 2 },
          size: { x: step, y: 0.02, z: step },
          color: (Math.round(ix / step) + Math.round(iz / step)) & 1 ? tileA : tileB,
        });
      }
    }
  };
  addTiles(-5, 5, -10, 8, 1);
  addTiles(-12, 12, -34, -10, 2);
  for (let i = 0; i < 7; i++) {
    const h = 2.5 + rnd() * 3.5;
    statics.push({
      id: `pillar-${i}`,
      kind: "box",
      center: { x: -4.5 + i * 1.5 + rnd() * 0.5, y: h / 2, z: -11 - rnd() * 3 },
      size: { x: 0.7, y: h, z: 0.7 },
      color: scaleRgb(accents[i % accents.length], 0.8),
    });
  }
  const kinds: Array<{ size: Vec3 }> = [
    { size: { x: 0.55, y: 0.09, z: 0.55 } }, // coin
    { size: { x: 0.7, y: 1.0, z: 0.05 } }, // card
    { size: { x: 0.5, y: 0.5, z: 0.5 } }, // block
  ];
  const floaters: Floater[] = [];
  // Hero: a floating stack of coins on the camera axis.
  for (let i = 0; i < 4; i++) {
    floaters.push({
      phase: 0.1,
      mesh: {
        id: `hero-${i}`,
        kind: "box",
        center: { x: 0.08 * (i % 2), y: 1.05 + i * 0.16, z: 0 },
        size: { x: 0.8, y: 0.12, z: 0.8 },
        color: scaleRgb(accents[0], 1.2),
      },
    });
  }
  // The portrait frustum is narrow (≈ ±2 world units at 6m), so floaters cluster near the axis.
  for (let i = 0; i < 18; i++) {
    const k = kinds[i % kinds.length];
    const s = 0.9 + rnd() * 0.7;
    const z = -8 + rnd() * 10;
    const spread = 1.2 + (2 - z) * 0.12;
    floaters.push({
      phase: rnd(),
      mesh: {
        id: `float-${i}`,
        kind: "box",
        center: { x: (rnd() * 2 - 1) * spread, y: 0.5 + rnd() * 2.6, z },
        size: { x: k.size.x * s, y: k.size.y * s, z: k.size.z * s },
        color: scaleRgb(accents[(i + 1) % accents.length], 1.25),
      },
    });
  }
  return { ambient, fog, statics, floaters };
}

const FOG_NEAR = 5;
const FOG_FAR = 30;
const FOG_MAX = 0.85;

/** Scene at time t seen from `cam`: floaters bob, every mesh fogged by its camera distance. */
export function worldAt(scene: ConceptScene, tSec: number, cam: CameraState): VirtualWorld {
  const fogged = (m: MeshPrim): MeshPrim => {
    const d = Math.hypot(m.center.x - cam.position.x, m.center.y - cam.position.y, m.center.z - cam.position.z);
    const f = Math.min(FOG_MAX, Math.max(0, (d - FOG_NEAR) / (FOG_FAR - FOG_NEAR)) * FOG_MAX);
    return { ...m, color: mixRgb(m.color, scene.fog, f) };
  };
  const meshes = [
    ...scene.statics.map(fogged),
    ...scene.floaters.map((fl) =>
      fogged({ ...fl.mesh, center: { ...fl.mesh.center, y: fl.mesh.center.y + 0.12 * Math.sin(2 * Math.PI * (tSec * 0.5 + fl.phase)) } })
    ),
  ];
  return { id: "m30-concept", layers: [], meshes, ambient: scene.ambient, lightDir: { x: 0.35, y: 0.85, z: 0.4 } };
}

const BASE_POS: Vec3 = { x: 0, y: 1.8, z: 6 };
const BASE_LOOK: Vec3 = { x: 0, y: 1.2, z: -1 };
const FOV_DEG = 62;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(u: number): number {
  const x = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0));
  return x * x * (3 - 2 * x);
}

/** Perspective camera for a contract CameraMovement at shot progress u ∈ [0,1] (smoothstep eased). */
export function cameraForMovement(movement: CameraMovement, u: number): CameraState {
  const e = smoothstep(u);
  const pos = { ...BASE_POS };
  const look = { ...BASE_LOOK };
  switch (movement) {
    case "push_in":
    case "dolly_in":
      pos.z = lerp(6, 3.2, e);
      break;
    case "pull_out":
    case "dolly_out":
      pos.z = lerp(3.2, 6.5, e);
      pos.y = lerp(1.7, 2.0, e);
      break;
    case "pan_left":
    case "pan_right":
      look.x = (movement === "pan_left" ? -1 : 1) * lerp(-0.9, 0.9, e);
      break;
    case "tilt_up":
      look.y = lerp(0.3, 2.3, e);
      break;
    case "tilt_down":
      look.y = lerp(2.3, 0.3, e);
      break;
    case "truck_left":
    case "truck_right":
    case "tracking": {
      const dir = movement === "truck_left" ? -1 : 1;
      const x = dir * lerp(-1.3, 1.3, e);
      pos.x = x;
      look.x = x;
      if (movement === "tracking") pos.z = lerp(6, 5, e);
      break;
    }
    case "orbit_left":
    case "orbit_right": {
      const a = (movement === "orbit_left" ? -1 : 1) * lerp(-0.6, 0.6, e);
      const dx = BASE_POS.x - BASE_LOOK.x;
      const dz = BASE_POS.z - BASE_LOOK.z;
      pos.x = BASE_LOOK.x + dx * Math.cos(a) - dz * Math.sin(a);
      pos.z = BASE_LOOK.z + dx * Math.sin(a) + dz * Math.cos(a);
      break;
    }
    case "crane_up":
      pos.y = lerp(0.7, 2.9, e);
      look.y = lerp(0.9, 1.3, e);
      break;
    case "crane_down":
      pos.y = lerp(2.9, 0.7, e);
      look.y = lerp(1.3, 0.9, e);
      break;
    case "handheld_drift": {
      const t = Math.min(1, Math.max(0, u));
      pos.x += 0.07 * Math.sin(t * 5.1);
      pos.y += 0.05 * Math.sin(t * 7.3 + 1);
      pos.z = lerp(6, 5.6, e);
      break;
    }
    case "static":
    default:
      break;
  }
  return { position: pos, lookAt: look, fovDeg: FOV_DEG, move: "static" };
}

let availableCache: boolean | undefined;

/** True when FFmpeg can be launched (the rasteriser itself is pure JS and always present). */
export function proceduralAvailable(): boolean {
  if (availableCache !== undefined) return availableCache;
  const ff = getFFmpegCommand();
  if (path.isAbsolute(ff)) {
    availableCache = fs.existsSync(ff);
  } else {
    const r = spawnSync(ff, ["-version"], { windowsHide: true, timeout: 10_000, stdio: "ignore" });
    availableCache = r.status === 0;
  }
  return availableCache;
}

function evenDim(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

export async function renderProceduralShot(opts: ProceduralShotOptions): Promise<ProceduralShotResult> {
  const t0 = Date.now();
  const fps = Number.isFinite(opts.fps) && opts.fps > 0 ? Math.round(opts.fps) : 30;
  const durationSec = Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 2;
  const outW = evenDim(opts.outW > 0 ? opts.outW : 1080);
  const outH = evenDim(opts.outH > 0 ? opts.outH : 1920);
  const scale = Math.min(1, Math.max(0.1, opts.renderScale ?? DEFAULT_RENDER_SCALE));
  const renderW = evenDim(outW * scale);
  const renderH = evenDim(outH * scale);
  const frames = Math.max(1, Math.round(durationSec * fps));
  const scene = buildConceptScene(parsePalette(opts.palette), opts.label ?? "concept");

  fs.mkdirSync(path.dirname(path.resolve(opts.outPath)), { recursive: true });
  const rawPath = path.join(os.tmpdir(), `m30-proc-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.rgb`);
  const fd = fs.openSync(rawPath, "w");
  try {
    for (let i = 0; i < frames; i++) {
      const u = frames > 1 ? i / (frames - 1) : 0;
      const camera = cameraForMovement(opts.movement, u);
      const timeSec = i / fps;
      const frame: TimelineFrame = { index: i, timeSec, shotId: opts.label ?? "procedural", shotLocalT: u, camera };
      fs.writeSync(fd, renderTrue3dFrame(worldAt(scene, timeSec, camera), frame, renderW, renderH));
    }
  } finally {
    fs.closeSync(fd);
  }
  const rasterMs = Date.now() - t0;

  const vf = renderW === outW && renderH === outH ? "format=yuv420p" : `scale=${outW}:${outH}:flags=lanczos,format=yuv420p`;
  try {
    await trackedExecFile(getFFmpegCommand(), [
      "-y", "-v", "error",
      "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${renderW}x${renderH}`, "-framerate", String(fps), "-i", rawPath,
      "-vf", vf, "-frames:v", String(frames),
      "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
      opts.outPath,
    ], { timeout: 300_000 });
  } finally {
    fs.rmSync(rawPath, { force: true });
  }
  const renderMs = Date.now() - t0;
  return { outPath: opts.outPath, motionClass: "true_3d", frames, renderMs, renderW, renderH, rasterMs, encodeMs: renderMs - rasterMs };
}
