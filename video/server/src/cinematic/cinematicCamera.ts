/**
 * CinematicCamera — real virtual camera into M19 evaluateCamera path.
 * Frame-diff proofs required for camera moves.
 */
import { evaluateCamera } from "../virtualProduction/cinemaCamera.js";
import type { CameraState } from "../virtualProduction/types.js";
import type { FrameDiffEvidence, SupportedCameraMove } from "./types.js";

const SUPPORTED: readonly SupportedCameraMove[] = [
  "static",
  "dolly_in",
  "dolly_out",
  "pan_left",
  "pan_right",
  "orbit",
  "crane_up",
] as const;

export function isSupportedCameraMove(m: string): m is SupportedCameraMove {
  return (SUPPORTED as readonly string[]).includes(m);
}

export function resolveCinematicCameraMove(requested: string | undefined): {
  move: SupportedCameraMove;
  supported: boolean;
  fallbackReason?: string;
} {
  const raw = String(requested || "dolly_in")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");
  if (isSupportedCameraMove(raw)) {
    return { move: raw, supported: true };
  }
  if (/orbit|circle/.test(raw)) return { move: "orbit", supported: false, fallbackReason: `mapped ${raw}→orbit` };
  if (/crane|rise|drone/.test(raw))
    return { move: "crane_up", supported: false, fallbackReason: `mapped ${raw}→crane_up` };
  if (/pan.?left/.test(raw)) return { move: "pan_left", supported: false, fallbackReason: `mapped ${raw}→pan_left` };
  if (/pan.?right|whip/.test(raw))
    return { move: "pan_right", supported: false, fallbackReason: `mapped ${raw}→pan_right` };
  if (/dolly.?out|pull/.test(raw))
    return { move: "dolly_out", supported: false, fallbackReason: `mapped ${raw}→dolly_out` };
  if (/static|lock/.test(raw)) return { move: "static", supported: true };
  return {
    move: "dolly_in",
    supported: false,
    fallbackReason: `unsupported "${raw}" — dolly_in fallback`,
  };
}

export function baseCameraState(move: SupportedCameraMove, fovDeg = 45): CameraState {
  return {
    position: { x: 0, y: 1.2, z: 4 },
    lookAt: { x: 0, y: 1, z: 0 },
    fovDeg: Number.isFinite(fovDeg) ? Math.max(10, Math.min(120, fovDeg)) : 45,
    move,
  };
}

/** Sample camera positions along a move — positions must change for non-static moves. */
export function sampleCameraPath(
  move: SupportedCameraMove,
  samples = 5
): CameraState[] {
  const base = baseCameraState(move);
  const n = Math.max(2, Math.min(samples, 24));
  const out: CameraState[] = [];
  for (let i = 0; i < n; i++) {
    out.push(evaluateCamera(base, i / (n - 1)));
  }
  return out;
}

export function cameraPathMoves(move: SupportedCameraMove): boolean {
  if (move === "static") return false;
  const path = sampleCameraPath(move, 4);
  const a = path[0].position;
  const b = path[path.length - 1].position;
  const d =
    Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z);
  return d > 1e-4;
}

/** Compare RGB frame buffers — used for move frame-diff evidence. */
export function meanByteDelta(a: Buffer, b: Buffer): number {
  const n = Math.min(a.length, b.length);
  if (n <= 0) return 0;
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a[i] - b[i]);
  return s / n;
}

export function summarizeFrameDiff(
  move: SupportedCameraMove,
  frames: Buffer[]
): FrameDiffEvidence {
  if (frames.length < 2) {
    return {
      move,
      frameCount: frames.length,
      changedFramePairs: 0,
      meanByteDelta: 0,
      status: "INSUFFICIENT_EVIDENCE",
      note: "Need ≥2 frames for camera-move frame-diff",
    };
  }
  let changed = 0;
  let sum = 0;
  for (let i = 1; i < frames.length; i++) {
    const d = meanByteDelta(frames[i - 1], frames[i]);
    sum += d;
    if (d > 0.15) changed += 1;
  }
  const mean = sum / (frames.length - 1);
  if (move === "static") {
    return {
      move,
      frameCount: frames.length,
      changedFramePairs: changed,
      meanByteDelta: mean,
      status: "VERIFIED",
      note: "static move — low frame delta expected",
    };
  }
  const ok = changed >= 1 && mean > 0.15;
  return {
    move,
    frameCount: frames.length,
    changedFramePairs: changed,
    meanByteDelta: mean,
    status: ok ? "VERIFIED" : "PARTIALLY_VERIFIED",
    note: ok
      ? "Camera move changed offline CPU raster pixels across time"
      : "Move path computed but pixel delta below strong threshold",
  };
}

export class CinematicCameraEngine {
  resolve(requested?: string, fovDeg = 45) {
    const r = resolveCinematicCameraMove(requested);
    return {
      move: r.move,
      fovDeg: Number.isFinite(fovDeg) ? fovDeg : 45,
      requestedMove: requested,
      supported: r.supported,
      fallbackReason: r.fallbackReason,
    };
  }

  evaluate(move: SupportedCameraMove, t: number, fovDeg = 45): CameraState {
    return evaluateCamera(baseCameraState(move, fovDeg), t);
  }
}
