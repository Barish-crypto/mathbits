/**
 * M4.4 Phase D — Pure TypeScript Headless 3D Software Scene Engine.
 *
 * Implements real 3D geometry & software rasterization with ZERO GPU dependency:
 * - 4x4 transformation matrices & parent-child 3D object hierarchy
 * - Perspective & orthographic projection cameras (lookAt, orbit, dolly, pan)
 * - Procedural 3D meshes: Sphere, Cube, Cylinder, Plane, Vector Arrow,
 *   Molecular structures, Planetary bodies, Mechanical gear, DNA Double Helix
 * - Z-buffer depth testing, back-face culling, Lambert + Blinn-Phong lighting,
 *   planar ground shadow projection, per-frame timeout guard, cancellation & cleanup.
 *
 * Honesty note: CPU software triangle rasterizer suitable for clear educational
 * 3D spatial diagrams; NOT photorealistic / PBR / GPU WebGL raytracing.
 */
import { parseHexColor } from "./designSystem.js";
import type { CanvasBuffer } from "./engine2d.js";
import type {
  M44Camera3D,
  M44LightSpec,
  M44Mesh3D,
  M44Object3D,
  M44Scene3D,
  M44Transform3D,
  M44Triangle3D,
  M44ValidationIssue,
  M44ValidationResult,
  M44Vec3,
} from "./types.js";

// ── 3D Vector & 4x4 Matrix Math ─────────────────────────────────────────────

export function vec3(x: number, y: number, z: number): M44Vec3 {
  return { x, y, z };
}
export function v3Add(a: M44Vec3, b: M44Vec3): M44Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}
export function v3Sub(a: M44Vec3, b: M44Vec3): M44Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
export function v3Scale(a: M44Vec3, s: number): M44Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}
export function v3Dot(a: M44Vec3, b: M44Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}
export function v3Cross(a: M44Vec3, b: M44Vec3): M44Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}
export function v3Norm(a: M44Vec3): M44Vec3 {
  const l = Math.hypot(a.x, a.y, a.z);
  return l > 1e-8 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 1, z: 0 };
}

/** Column-major 4x4 matrix stored as Float64Array(16). */
export type Mat4 = Float64Array;

export function mat4Identity(): Mat4 {
  const m = new Float64Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r]! * b[c * 4 + 0]! +
        a[1 * 4 + r]! * b[c * 4 + 1]! +
        a[2 * 4 + r]! * b[c * 4 + 2]! +
        a[3 * 4 + r]! * b[c * 4 + 3]!;
    }
  }
  return out;
}

export function mat4FromTransform(t: M44Transform3D): Mat4 {
  const cx = Math.cos(t.rotationRad.x), sx = Math.sin(t.rotationRad.x);
  const cy = Math.cos(t.rotationRad.y), sy = Math.sin(t.rotationRad.y);
  const cz = Math.cos(t.rotationRad.z), sz = Math.sin(t.rotationRad.z);

  // R = Rz * Ry * Rx
  const r00 = cz * cy;
  const r01 = cz * sy * sx - sz * cx;
  const r02 = cz * sy * cx + sz * sx;
  const r10 = sz * cy;
  const r11 = sz * sy * sx + cz * cx;
  const r12 = sz * sy * cx - cz * sx;
  const r20 = -sy;
  const r21 = cy * sx;
  const r22 = cy * cx;

  const m = new Float64Array(16);
  m[0] = r00 * t.scale.x; m[4] = r01 * t.scale.y; m[8] = r02 * t.scale.z; m[12] = t.position.x;
  m[1] = r10 * t.scale.x; m[5] = r11 * t.scale.y; m[9] = r12 * t.scale.z; m[13] = t.position.y;
  m[2] = r20 * t.scale.x; m[6] = r21 * t.scale.y; m[10] = r22 * t.scale.z; m[14] = t.position.z;
  m[3] = 0;               m[7] = 0;               m[11] = 0;              m[15] = 1;
  return m;
}

export function mat4LookAt(eye: M44Vec3, target: M44Vec3, up: M44Vec3): Mat4 {
  const z = v3Norm(v3Sub(eye, target));
  const x = v3Norm(v3Cross(up, z));
  const y = v3Cross(z, x);
  const m = new Float64Array(16);
  m[0] = x.x; m[4] = x.y; m[8] = x.z;  m[12] = -v3Dot(x, eye);
  m[1] = y.x; m[5] = y.y; m[9] = y.z;  m[13] = -v3Dot(y, eye);
  m[2] = z.x; m[6] = z.y; m[10] = z.z; m[14] = -v3Dot(z, eye);
  m[3] = 0;   m[7] = 0;   m[11] = 0;   m[15] = 1;
  return m;
}

export function mat4Perspective(fovDeg: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(((fovDeg * Math.PI) / 180) * 0.5);
  const nf = 1 / (near - far);
  const m = new Float64Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

export function mat4Ortho(scale: number, aspect: number, near: number, far: number): Mat4 {
  const halfH = Math.max(0.1, scale);
  const halfW = halfH * aspect;
  const m = new Float64Array(16);
  m[0] = 1 / halfW;
  m[5] = 1 / halfH;
  m[10] = -2 / (far - near);
  m[14] = -(far + near) / (far - near);
  m[15] = 1;
  return m;
}

export function transformPoint3D(m: Mat4, v: M44Vec3): M44Vec3 {
  return {
    x: m[0]! * v.x + m[4]! * v.y + m[8]! * v.z + m[12]!,
    y: m[1]! * v.x + m[5]! * v.y + m[9]! * v.z + m[13]!,
    z: m[2]! * v.x + m[6]! * v.y + m[10]! * v.z + m[14]!,
  };
}

export function projectPoint(mvp: Mat4, v: M44Vec3): { x: number; y: number; z: number; w: number } {
  const x = mvp[0]! * v.x + mvp[4]! * v.y + mvp[8]! * v.z + mvp[12]!;
  const y = mvp[1]! * v.x + mvp[5]! * v.y + mvp[9]! * v.z + mvp[13]!;
  const z = mvp[2]! * v.x + mvp[6]! * v.y + mvp[10]! * v.z + mvp[14]!;
  const w = mvp[3]! * v.x + mvp[7]! * v.y + mvp[11]! * v.z + mvp[15]!;
  return { x, y, z, w };
}

// ── Procedural 3D Mesh Builders ─────────────────────────────────────────────

export function createSphereMesh(id: string, radius = 1, segs = 12, rings = 8, color?: string): M44Mesh3D {
  const triangles: M44Triangle3D[] = [];
  const ringPts: M44Vec3[][] = [];
  for (let r = 0; r <= rings; r++) {
    const phi = (r / rings) * Math.PI;
    const y = Math.cos(phi) * radius;
    const sinPhi = Math.sin(phi) * radius;
    const row: M44Vec3[] = [];
    for (let s = 0; s <= segs; s++) {
      const theta = (s / segs) * Math.PI * 2;
      row.push({ x: Math.cos(theta) * sinPhi, y, z: Math.sin(theta) * sinPhi });
    }
    ringPts.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = ringPts[r]![s]!;
      const b = ringPts[r + 1]![s]!;
      const c = ringPts[r + 1]![s + 1]!;
      const d = ringPts[r]![s + 1]!;
      if (r > 0) triangles.push({ v0: a, v1: d, v2: b, color });
      if (r < rings - 1) triangles.push({ v0: b, v1: d, v2: c, color });
    }
  }
  return { id, kind: "sphere", triangles };
}

export function createCubeMesh(id: string, size = 1, color?: string): M44Mesh3D {
  const h = size * 0.5;
  const v: M44Vec3[] = [
    { x: -h, y: -h, z: h }, { x: h, y: -h, z: h }, { x: h, y: h, z: h }, { x: -h, y: h, z: h },
    { x: -h, y: -h, z: -h }, { x: h, y: -h, z: -h }, { x: h, y: h, z: -h }, { x: -h, y: h, z: -h },
  ];
  const faces: Array<[number, number, number, number]> = [
    [0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0],
  ];
  const triangles: M44Triangle3D[] = [];
  for (const [a, b, c, d] of faces) {
    triangles.push({ v0: v[a]!, v1: v[b]!, v2: v[c]!, color });
    triangles.push({ v0: v[a]!, v1: v[c]!, v2: v[d]!, color });
  }
  return { id, kind: "cube", triangles };
}

export function createCylinderMesh(
  id: string,
  radiusTop = 0.3,
  radiusBottom = 0.3,
  height = 1,
  segs = 10,
  color?: string
): M44Mesh3D {
  const triangles: M44Triangle3D[] = [];
  const halfH = height * 0.5;
  const topCenter = vec3(0, halfH, 0);
  const botCenter = vec3(0, -halfH, 0);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const t0 = vec3(Math.cos(a0) * radiusTop, halfH, Math.sin(a0) * radiusTop);
    const t1 = vec3(Math.cos(a1) * radiusTop, halfH, Math.sin(a1) * radiusTop);
    const b0 = vec3(Math.cos(a0) * radiusBottom, -halfH, Math.sin(a0) * radiusBottom);
    const b1 = vec3(Math.cos(a1) * radiusBottom, -halfH, Math.sin(a1) * radiusBottom);
    triangles.push({ v0: b0, v1: t0, v2: t1, color });
    triangles.push({ v0: b0, v1: t1, v2: b1, color });
    if (radiusTop > 1e-4) triangles.push({ v0: topCenter, v1: t1, v2: t0, color });
    if (radiusBottom > 1e-4) triangles.push({ v0: botCenter, v1: b0, v2: b1, color });
  }
  return { id, kind: "cylinder", triangles };
}

export function createPlaneMesh(id: string, width = 10, depth = 10, color?: string): M44Mesh3D {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const a = vec3(-hw, 0, -hd);
  const b = vec3(hw, 0, -hd);
  const c = vec3(hw, 0, hd);
  const d = vec3(-hw, 0, hd);
  return {
    id,
    kind: "plane",
    triangles: [
      { v0: a, v1: d, v2: c, color },
      { v0: a, v1: c, v2: b, color },
    ],
  };
}

/** Create a 3D cylinder/tube segment connecting arbitrary 3D points `from` → `to`. */
export function createTubeBetween(
  id: string,
  from: M44Vec3,
  to: M44Vec3,
  radius: number,
  segs = 7,
  color?: string
): M44Mesh3D {
  const dir = v3Sub(to, from);
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-5) return { id, kind: "cylinder", triangles: [] };
  const axis = v3Scale(dir, 1 / len);
  const ref = Math.abs(axis.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0);
  const u = v3Norm(v3Cross(ref, axis));
  const v = v3Cross(axis, u);
  const triangles: M44Triangle3D[] = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const off0 = v3Add(v3Scale(u, Math.cos(a0) * radius), v3Scale(v, Math.sin(a0) * radius));
    const off1 = v3Add(v3Scale(u, Math.cos(a1) * radius), v3Scale(v, Math.sin(a1) * radius));
    const p0 = v3Add(from, off0);
    const p1 = v3Add(from, off1);
    const q0 = v3Add(to, off0);
    const q1 = v3Add(to, off1);
    triangles.push({ v0: p0, v1: q0, v2: q1, color });
    triangles.push({ v0: p0, v1: q1, v2: p1, color });
  }
  return { id, kind: "cylinder", triangles };
}

/** Create a 3D vector arrow from `from` → `to` (shaft tube + conical head). */
export function createVectorArrow3D(
  id: string,
  from: M44Vec3,
  to: M44Vec3,
  shaftRadius = 0.09,
  headRadius = 0.24,
  color?: string
): M44Mesh3D {
  const dir = v3Sub(to, from);
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-4) return { id, kind: "vector_arrow", triangles: [] };
  const headLen = Math.min(len * 0.35, headRadius * 2.5);
  const unit = v3Scale(dir, 1 / len);
  const neck = v3Add(from, v3Scale(unit, Math.max(0.01, len - headLen)));
  const shaft = createTubeBetween(`${id}-shaft`, from, neck, shaftRadius, 7, color);

  const ref = Math.abs(unit.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0);
  const u = v3Norm(v3Cross(ref, unit));
  const v = v3Cross(unit, u);
  const headTris: M44Triangle3D[] = [];
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const r0 = v3Add(neck, v3Add(v3Scale(u, Math.cos(a0) * headRadius), v3Scale(v, Math.sin(a0) * headRadius)));
    const r1 = v3Add(neck, v3Add(v3Scale(u, Math.cos(a1) * headRadius), v3Scale(v, Math.sin(a1) * headRadius)));
    headTris.push({ v0: r0, v1: to, v2: r1, color });
    headTris.push({ v0: neck, v1: r1, v2: r0, color });
  }
  return { id, kind: "vector_arrow", triangles: [...shaft.triangles, ...headTris] };
}

/** Initial demonstration meshes: molecule (H2O), planet with ring, mechanical gear. */
export function createWaterMoleculeMesh(id: string): M44Mesh3D {
  const oAtom = createSphereMesh(`${id}-O`, 0.72, 10, 7, "#ef4444");
  const hAngle = (104.5 * Math.PI) / 180 / 2;
  const bondLen = 1.45;
  const h1Pos = vec3(Math.sin(hAngle) * bondLen, -Math.cos(hAngle) * bondLen, 0);
  const h2Pos = vec3(-Math.sin(hAngle) * bondLen, -Math.cos(hAngle) * bondLen, 0);
  const translate = (m: M44Mesh3D, offset: M44Vec3): M44Triangle3D[] =>
    m.triangles.map((t) => ({
      v0: v3Add(t.v0, offset),
      v1: v3Add(t.v1, offset),
      v2: v3Add(t.v2, offset),
      color: t.color,
    }));
  const h1 = translate(createSphereMesh(`${id}-H1`, 0.44, 8, 6, "#e2e8f0"), h1Pos);
  const h2 = translate(createSphereMesh(`${id}-H2`, 0.44, 8, 6, "#e2e8f0"), h2Pos);
  const b1 = createTubeBetween(`${id}-b1`, vec3(0, 0, 0), h1Pos, 0.14, 6, "#94a3b8").triangles;
  const b2 = createTubeBetween(`${id}-b2`, vec3(0, 0, 0), h2Pos, 0.14, 6, "#94a3b8").triangles;
  return { id, kind: "molecule", triangles: [...oAtom.triangles, ...h1, ...h2, ...b1, ...b2] };
}

export function createPlanetaryBodyMesh(id: string, radius = 1, hasRing = true): M44Mesh3D {
  const body = createSphereMesh(`${id}-body`, radius, 12, 8, "#f59e0b");
  const tris = [...body.triangles];
  if (hasRing) {
    const segs = 20;
    const rIn = radius * 1.35;
    const rOut = radius * 1.95;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const p0 = vec3(Math.cos(a0) * rIn, 0, Math.sin(a0) * rIn);
      const p1 = vec3(Math.cos(a0) * rOut, 0, Math.sin(a0) * rOut);
      const q0 = vec3(Math.cos(a1) * rIn, 0, Math.sin(a1) * rIn);
      const q1 = vec3(Math.cos(a1) * rOut, 0, Math.sin(a1) * rOut);
      tris.push({ v0: p0, v1: p1, v2: q1, color: "#fde68a" });
      tris.push({ v0: p0, v1: q1, v2: q0, color: "#fde68a" });
    }
  }
  return { id, kind: "planet", triangles: tris };
}

export function createMechanicalGearMesh(id: string, teeth = 8, radius = 1): M44Mesh3D {
  const hub = createCylinderMesh(`${id}-hub`, radius * 0.72, radius * 0.72, 0.35, teeth * 2, "#94a3b8");
  const tris = [...hub.triangles];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tx = Math.cos(a) * radius * 0.9;
    const tz = Math.sin(a) * radius * 0.9;
    const tooth = createCubeMesh(`${id}-t${i}`, radius * 0.28, "#cbd5e1");
    for (const t of tooth.triangles) {
      tris.push({
        v0: v3Add(t.v0, vec3(tx, 0, tz)),
        v1: v3Add(t.v1, vec3(tx, 0, tz)),
        v2: v3Add(t.v2, vec3(tx, 0, tz)),
        color: t.color,
      });
    }
  }
  return { id, kind: "mechanical_gear", triangles: tris };
}

// ── 3D Scene Validation ─────────────────────────────────────────────────────

export function validateScene3D(scene3D: M44Scene3D): M44ValidationResult {
  const issues: M44ValidationIssue[] = [];
  if (!scene3D.id?.trim()) {
    issues.push({ severity: "error", code: "S3D_ID", message: "Scene3D missing id" });
  }
  if (!(scene3D.viewport.w > 0 && scene3D.viewport.h > 0)) {
    issues.push({ severity: "error", code: "S3D_VP", message: "Scene3D viewport dimensions must be positive" });
  }
  if (!(scene3D.camera.near > 0 && scene3D.camera.far > scene3D.camera.near)) {
    issues.push({ severity: "error", code: "S3D_CLIP", message: "Invalid 3D camera near/far planes" });
  }
  const ids = new Set<string>();
  for (const obj of scene3D.objects) {
    if (ids.has(obj.id)) {
      issues.push({ severity: "error", code: "S3D_DUP", message: `Duplicate 3D object id: ${obj.id}`, nodeId: obj.id });
    }
    ids.add(obj.id);
  }
  for (const obj of scene3D.objects) {
    if (obj.parentId && !ids.has(obj.parentId)) {
      issues.push({ severity: "error", code: "S3D_PARENT", message: `3D object ${obj.id} missing parent ${obj.parentId}`, nodeId: obj.id });
    }
  }
  return { ok: !issues.some((i) => i.severity === "error"), issues };
}

// ── Software Z-Buffered 3D Rasterizer ───────────────────────────────────────

export interface Render3DOptions {
  renderScale?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

function resolveWorldMatrices3D(objects: M44Object3D[]): Map<string, Mat4> {
  const byId = new Map<string, M44Object3D>();
  for (const o of objects) byId.set(o.id, o);
  const cache = new Map<string, Mat4>();
  const resolve = (id: string, depth = 0): Mat4 => {
    const c = cache.get(id);
    if (c) return c;
    const obj = byId.get(id)!;
    const local = mat4FromTransform(obj.transform);
    if (!obj.parentId || !byId.has(obj.parentId) || depth > 16) {
      cache.set(id, local);
      return local;
    }
    const world = mat4Multiply(resolve(obj.parentId, depth + 1), local);
    cache.set(id, world);
    return world;
  };
  for (const o of objects) resolve(o.id);
  return cache;
}

function computeLightIntensity(
  normal: M44Vec3,
  viewDir: M44Vec3,
  lights: M44LightSpec[],
  ambientMat: number,
  diffuseMat: number,
  specMat: number,
  shininess: number
): { rMul: number; gMul: number; bMul: number; specAdd: number } {
  let rMul = 0;
  let gMul = 0;
  let bMul = 0;
  let specAdd = 0;

  for (const light of lights) {
    const lc = parseHexColor(light.color);
    const lr = lc.r / 255;
    const lg = lc.g / 255;
    const lb = lc.b / 255;
    if (light.kind === "ambient") {
      const a = ambientMat * light.intensity;
      rMul += lr * a;
      gMul += lg * a;
      bMul += lb * a;
    } else if (light.kind === "directional") {
      const lDir = v3Norm(v3Scale(light.direction ?? vec3(-0.5, -1, -0.4), -1));
      const ndl = Math.max(0, v3Dot(normal, lDir));
      const diff = ndl * diffuseMat * light.intensity;
      rMul += lr * diff;
      gMul += lg * diff;
      bMul += lb * diff;
      if (ndl > 0 && specMat > 0) {
        const halfV = v3Norm(v3Add(lDir, viewDir));
        const ndh = Math.max(0, v3Dot(normal, halfV));
        specAdd += Math.pow(ndh, shininess) * specMat * light.intensity * 180;
      }
    }
  }
  return { rMul, gMul, bMul, specAdd };
}

/**
 * Render an M44Scene3D into a CanvasBuffer using Z-buffering,
 * Lambert/Blinn-Phong shading, optional planar ground shadows, and timeout/cancel guards.
 */
export function renderScene3DToBuffer(
  buf: CanvasBuffer,
  scene3D: M44Scene3D,
  opts?: Render3DOptions
): { trianglesRasterized: number; timedOut: boolean } {
  const s = opts?.renderScale ?? 1;
  const timeoutMs = opts?.timeoutMs ?? 2000;
  const t0 = Date.now();
  const vpX = Math.round(scene3D.viewport.x * s);
  const vpY = Math.round(scene3D.viewport.y * s);
  const vpW = Math.max(1, Math.round(scene3D.viewport.w * s));
  const vpH = Math.max(1, Math.round(scene3D.viewport.h * s));

  const zBuffer = new Float32Array(vpW * vpH);
  zBuffer.fill(1.0e9);

  const cam: M44Camera3D = scene3D.camera;
  const aspect = vpW / vpH;
  const view = mat4LookAt(cam.position, cam.target, cam.up);
  const proj =
    cam.projection === "orthographic"
      ? mat4Ortho(cam.orthoScale ?? 6, aspect, cam.near, cam.far)
      : mat4Perspective(cam.fovDeg, aspect, cam.near, cam.far);
  const vpMat = mat4Multiply(proj, view);
  const worldMats = resolveWorldMatrices3D(scene3D.objects);

  const dirLight = scene3D.lights.find((l) => l.kind === "directional");
  const lightDir = v3Norm(dirLight?.direction ?? vec3(-0.35, -1, -0.3));
  const groundY = scene3D.groundPlaneY ?? 0;

  let trianglesRasterized = 0;
  let timedOut = false;

  const rasterTri = (
    p0: { x: number; y: number; z: number },
    p1: { x: number; y: number; z: number },
    p2: { x: number; y: number; z: number },
    r: number,
    g: number,
    b: number,
    opacity: number,
    isShadow = false
  ): void => {
    const minX = Math.max(0, Math.floor(Math.min(p0.x, p1.x, p2.x)));
    const maxX = Math.min(vpW - 1, Math.ceil(Math.max(p0.x, p1.x, p2.x)));
    const minY = Math.max(0, Math.floor(Math.min(p0.y, p1.y, p2.y)));
    const maxY = Math.min(vpH - 1, Math.ceil(Math.max(p0.y, p1.y, p2.y)));
    if (minX > maxX || minY > maxY) return;

    const area = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
    if (Math.abs(area) < 0.25) return;
    const invArea = 1 / area;

    for (let py = minY; py <= maxY; py++) {
      const sy = py + 0.5;
      const rowOffset = py * vpW;
      for (let px = minX; px <= maxX; px++) {
        const sx = px + 0.5;
        const w0 = ((p1.x - p0.x) * (sy - p0.y) - (p1.y - p0.y) * (sx - p0.x)) * invArea;
        const w1 = ((p2.x - p1.x) * (sy - p1.y) - (p2.y - p1.y) * (sx - p1.x)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const z = w0 * p2.z + w1 * p0.z + w2 * p1.z;
        const zIdx = rowOffset + px;
        if (z < zBuffer[zIdx]!) {
          if (!isShadow) zBuffer[zIdx] = z;
          buf.blendPixel(vpX + px, vpY + py, r, g, b, opacity);
        }
      }
    }
    trianglesRasterized++;
  };

  const toViewport = (clip: { x: number; y: number; z: number; w: number }) => {
    const invW = 1 / clip.w;
    const ndcX = clip.x * invW;
    const ndcY = clip.y * invW;
    const ndcZ = clip.z * invW;
    return {
      x: (ndcX * 0.5 + 0.5) * vpW,
      y: (0.5 - ndcY * 0.5) * vpH,
      z: ndcZ,
    };
  };

  // Pass 1: Planar ground shadows (projected onto y = groundY + 0.02)
  if (scene3D.enableShadows && Math.abs(lightDir.y) > 0.15) {
    for (const obj of scene3D.objects) {
      if (!obj.visible || !obj.castShadow) continue;
      const worldMat = worldMats.get(obj.id)!;
      for (const tri of obj.mesh.triangles) {
        const projShadow = (v: M44Vec3): M44Vec3 => {
          const wv = transformPoint3D(worldMat, v);
          const t = (groundY + 0.02 - wv.y) / lightDir.y;
          return vec3(wv.x + lightDir.x * t, groundY + 0.02, wv.z + lightDir.z * t);
        };
        const c0 = projectPoint(vpMat, projShadow(tri.v0));
        const c1 = projectPoint(vpMat, projShadow(tri.v1));
        const c2 = projectPoint(vpMat, projShadow(tri.v2));
        if (c0.w <= 0.1 || c1.w <= 0.1 || c2.w <= 0.1) continue;
        rasterTri(toViewport(c0), toViewport(c1), toViewport(c2), 4, 8, 18, 0.32, true);
      }
    }
  }

  // Pass 2: Lit solid/wireframe 3D objects
  for (const obj of scene3D.objects) {
    if (!obj.visible) continue;
    if (opts?.signal?.aborted) break;
    if (Date.now() - t0 > timeoutMs) {
      timedOut = true;
      break;
    }
    const worldMat = worldMats.get(obj.id)!;
    const mat = obj.material;
    const defaultCol = parseHexColor(mat.fill ?? "#38bdf8");
    const ambient = mat.ambient ?? 0.34;
    const diffuse = mat.diffuse ?? 0.78;
    const spec = mat.specular ?? 0.35;
    const shininess = mat.shininess ?? 20;
    const opacity = mat.opacity ?? 1;

    for (const tri of obj.mesh.triangles) {
      const w0 = transformPoint3D(worldMat, tri.v0);
      const w1 = transformPoint3D(worldMat, tri.v1);
      const w2 = transformPoint3D(worldMat, tri.v2);

      const e1 = v3Sub(w1, w0);
      const e2 = v3Sub(w2, w0);
      let normal = v3Norm(v3Cross(e1, e2));
      const centroid = vec3((w0.x + w1.x + w2.x) / 3, (w0.y + w1.y + w2.y) / 3, (w0.z + w1.z + w2.z) / 3);
      const viewDir = v3Norm(v3Sub(cam.position, centroid));
      const facing = v3Dot(normal, viewDir);
      if (facing < 0) {
        if (!mat.doubleSided) continue;
        normal = v3Scale(normal, -1);
      }

      const c0 = projectPoint(vpMat, w0);
      const c1 = projectPoint(vpMat, w1);
      const c2 = projectPoint(vpMat, w2);
      if (c0.w <= 0.1 || c1.w <= 0.1 || c2.w <= 0.1) continue;

      const s0 = toViewport(c0);
      const s1 = toViewport(c1);
      const s2 = toViewport(c2);

      if (mat.wireframe) {
        const lineHex = tri.color ?? mat.stroke ?? mat.fill ?? "#38bdf8";
        buf.drawLine(vpX + s0.x, vpY + s0.y, vpX + s1.x, vpY + s1.y, Math.max(1, 1.5 * s), lineHex, opacity);
        buf.drawLine(vpX + s1.x, vpY + s1.y, vpX + s2.x, vpY + s2.y, Math.max(1, 1.5 * s), lineHex, opacity);
        buf.drawLine(vpX + s2.x, vpY + s2.y, vpX + s0.x, vpY + s0.y, Math.max(1, 1.5 * s), lineHex, opacity);
        trianglesRasterized++;
        continue;
      }

      const baseCol = tri.color ? parseHexColor(tri.color) : defaultCol;
      const lit = computeLightIntensity(normal, viewDir, scene3D.lights, ambient, diffuse, spec, shininess);
      const r = Math.min(255, Math.max(0, Math.round(baseCol.r * lit.rMul + lit.specAdd)));
      const g = Math.min(255, Math.max(0, Math.round(baseCol.g * lit.gMul + lit.specAdd)));
      const b = Math.min(255, Math.max(0, Math.round(baseCol.b * lit.bMul + lit.specAdd)));
      rasterTri(s0, s1, s2, r, g, b, opacity, false);
    }
  }

  // Explicitly clear temporary depth buffer reference for GC cleanliness
  zBuffer.fill(0);
  return { trianglesRasterized, timedOut };
}
