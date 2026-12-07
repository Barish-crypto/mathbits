/**
 * Module B — Cinema camera evaluation (moves + view helpers).
 */
import type { CameraMove, CameraState, Vec3 } from "./types.js";

export function lerp(a: number, b: number, t: number): number {
  const tt = Number.isFinite(t) ? t : 0;
  const aa = Number.isFinite(a) ? a : 0;
  const bb = Number.isFinite(b) ? b : aa;
  return aa + (bb - aa) * tt;
}

export function lerpVec(a: Vec3, b: Vec3, t: number): Vec3 {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t) };
}

function rotateY(p: Vec3, pivot: Vec3, radians: number): Vec3 {
  const dx = p.x - pivot.x;
  const dz = p.z - pivot.z;
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return {
    x: pivot.x + dx * c - dz * s,
    y: p.y,
    z: pivot.z + dx * s + dz * c,
  };
}

/**
 * Evaluate camera at local shot progress t ∈ [0,1].
 */
export function evaluateCamera(base: CameraState, t: number): CameraState {
  const u = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  const move: CameraMove = base.move || "static";
  const pos = { ...base.position };
  let lookAt = { ...base.lookAt };

  switch (move) {
    case "dolly_in": {
      const target = lerpVec(base.position, base.lookAt, 0.45);
      return { ...base, position: lerpVec(base.position, target, u) };
    }
    case "dolly_out": {
      const away: Vec3 = {
        x: base.position.x + (base.position.x - base.lookAt.x) * 0.5,
        y: base.position.y + 0.15,
        z: base.position.z + (base.position.z - base.lookAt.z) * 0.5,
      };
      return { ...base, position: lerpVec(base.position, away, u) };
    }
    case "pan_left":
      return {
        ...base,
        position: rotateY(base.position, base.lookAt, -0.55 * u),
      };
    case "pan_right":
      return {
        ...base,
        position: rotateY(base.position, base.lookAt, 0.55 * u),
      };
    case "orbit":
      return {
        ...base,
        position: rotateY(base.position, base.lookAt, 1.1 * u),
      };
    case "crane_up":
      return {
        ...base,
        position: { ...pos, y: lerp(base.position.y, base.position.y + 1.1, u) },
        lookAt: { ...lookAt, y: lerp(base.lookAt.y, base.lookAt.y + 0.35, u) },
      };
    case "static":
    default:
      return { ...base, position: pos, lookAt };
  }
}

export function clampFovDeg(fovDeg: number, fallback = 45): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) ? fallback : 45;
  const raw = Number.isFinite(fovDeg) ? fovDeg : fb;
  const safe = Number.isFinite(raw) ? raw : 45;
  return Math.max(10, Math.min(120, safe));
}

export function fovToFocalLength(fovDeg: number, sensorHeight = 24): number {
  const sensor = Number.isFinite(sensorHeight) && sensorHeight > 0 ? sensorHeight : 24;
  const fov = (clampFovDeg(fovDeg) * Math.PI) / 180;
  return sensor / (2 * Math.tan(fov / 2));
}

/** Build look-at view basis (right, up, forward). */
export function viewBasis(cam: CameraState): { right: Vec3; up: Vec3; forward: Vec3 } {
  const f = normalize({
    x: cam.lookAt.x - cam.position.x,
    y: cam.lookAt.y - cam.position.y,
    z: cam.lookAt.z - cam.position.z,
  });
  const worldUp = { x: 0, y: 1, z: 0 };
  let right = normalize(cross(f, worldUp));
  if (length(right) < 1e-6) right = { x: 1, y: 0, z: 0 };
  const up = normalize(cross(right, f));
  return { right, up, forward: f };
}

export function normalize(v: Vec3): Vec3 {
  const L = length(v);
  const den = Number.isFinite(L) && L > 0 ? L : 1;
  const x = Number.isFinite(v.x) ? v.x / den : 0;
  const y = Number.isFinite(v.y) ? v.y / den : 0;
  const z = Number.isFinite(v.z) ? v.z / den : 0;
  return { x, y, z };
}

export function length(v: Vec3): number {
  const x = Number.isFinite(v.x) ? v.x : 0;
  const y = Number.isFinite(v.y) ? v.y : 0;
  const z = Number.isFinite(v.z) ? v.z : 0;
  return Math.sqrt(x * x + y * y + z * z);
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function dot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

/** Project world point to NDC-ish coords (−1..1) given camera. */
export function projectPoint(
  p: Vec3,
  cam: CameraState,
  aspect: number
): { x: number; y: number; z: number; visible: boolean } {
  const { right, up, forward } = viewBasis(cam);
  const rel = {
    x: p.x - cam.position.x,
    y: p.y - cam.position.y,
    z: p.z - cam.position.z,
  };
  const cx = dot(rel, right);
  const cy = dot(rel, up);
  const cz = dot(rel, forward);
  if (cz <= 0.05) return { x: 0, y: 0, z: cz, visible: false };
  const fov = (clampFovDeg(cam.fovDeg) * Math.PI) / 180;
  const aspectSafe = Number.isFinite(aspect) && aspect > 0 ? aspect : 9 / 16;
  const sy = 1 / Math.tan(fov / 2);
  const sx = sy / Math.max(0.1, aspectSafe);
  return { x: (cx * sx) / cz, y: (cy * sy) / cz, z: cz, visible: true };
}
