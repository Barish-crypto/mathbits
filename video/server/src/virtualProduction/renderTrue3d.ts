/**
 * Module F — True3D software raster (boxes/planes) → RGB frames.
 */
import fs from "node:fs";
import path from "node:path";
import { cross, dot, normalize, projectPoint } from "./cinemaCamera.js";
import type { CameraPlan, CameraState, MeshPrim, TimelineFrame, Vec3, VirtualWorld } from "./types.js";
import { allocRgb, setPixel, writePpmFile } from "./ppm.js";

type Tri = { a: Vec3; b: Vec3; c: Vec3; color: [number, number, number] };

function boxTriangles(m: MeshPrim): Tri[] {
  const hx = m.size.x / 2;
  const hy = m.size.y / 2;
  const hz = m.size.z / 2;
  const c = m.center;
  const v = (x: number, y: number, z: number): Vec3 => ({
    x: c.x + x,
    y: c.y + y,
    z: c.z + z,
  });
  const p = [
    v(-hx, -hy, -hz),
    v(hx, -hy, -hz),
    v(hx, hy, -hz),
    v(-hx, hy, -hz),
    v(-hx, -hy, hz),
    v(hx, -hy, hz),
    v(hx, hy, hz),
    v(-hx, hy, hz),
  ];
  const faces: [number, number, number, number][] = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [2, 6, 7, 3],
    [0, 3, 7, 4],
    [1, 5, 6, 2],
  ];
  const tris: Tri[] = [];
  for (const f of faces) {
    const shade = 0.75 + ((f[0] + f[2]) % 5) * 0.05;
    const col: [number, number, number] = [
      Math.min(255, Math.round(m.color[0] * shade)),
      Math.min(255, Math.round(m.color[1] * shade)),
      Math.min(255, Math.round(m.color[2] * shade)),
    ];
    tris.push({ a: p[f[0]], b: p[f[1]], c: p[f[2]], color: col });
    tris.push({ a: p[f[0]], b: p[f[2]], c: p[f[3]], color: col });
  }
  return tris;
}

function planeTriangles(m: MeshPrim): Tri[] {
  const hx = m.size.x / 2;
  const hz = m.size.z / 2;
  const hy = m.size.y / 2;
  const c = m.center;
  // Treat thin Y size as upright backdrop when z-size tiny
  if (m.size.z < m.size.y * 0.2) {
    const p0 = { x: c.x - hx, y: c.y - hy, z: c.z };
    const p1 = { x: c.x + hx, y: c.y - hy, z: c.z };
    const p2 = { x: c.x + hx, y: c.y + hy, z: c.z };
    const p3 = { x: c.x - hx, y: c.y + hy, z: c.z };
    return [
      { a: p0, b: p1, c: p2, color: m.color },
      { a: p0, b: p2, c: p3, color: m.color },
    ];
  }
  const p0 = { x: c.x - hx, y: c.y, z: c.z - hz };
  const p1 = { x: c.x + hx, y: c.y, z: c.z - hz };
  const p2 = { x: c.x + hx, y: c.y, z: c.z + hz };
  const p3 = { x: c.x - hx, y: c.y, z: c.z + hz };
  return [
    { a: p0, b: p1, c: p2, color: m.color },
    { a: p0, b: p2, c: p3, color: m.color },
  ];
}

function shade(color: [number, number, number], n: Vec3, light: Vec3): [number, number, number] {
  const L = normalize(light);
  const ndl = Math.max(0.15, Math.min(1, Math.abs(dot(n, L))));
  return [
    Math.min(255, Math.round(color[0] * ndl)),
    Math.min(255, Math.round(color[1] * ndl)),
    Math.min(255, Math.round(color[2] * ndl)),
  ];
}

function fillTriangle(
  buf: Buffer,
  zbuf: Float32Array,
  width: number,
  height: number,
  p0: { x: number; y: number; z: number },
  p1: { x: number; y: number; z: number },
  p2: { x: number; y: number; z: number },
  color: [number, number, number]
): void {
  const toScreen = (p: { x: number; y: number; z: number }) => ({
    x: (p.x * 0.5 + 0.5) * width,
    y: (1 - (p.y * 0.5 + 0.5)) * height,
    z: p.z,
  });
  const a = toScreen(p0);
  const b = toScreen(p1);
  const c = toScreen(p2);
  const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
  const maxX = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
  const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
  const maxY = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
  const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(area) < 1e-6) return;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / area;
      const w1 = ((c.x - b.x) * (y - b.y) - (c.y - b.y) * (x - b.x)) / area;
      const w2 = 1 - w0 - w1;
      if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w2 * a.z + w0 * b.z + w1 * c.z;
      const zi = y * width + x;
      if (z >= zbuf[zi]) continue;
      zbuf[zi] = z;
      setPixel(buf, width, x, y, color[0], color[1], color[2]);
    }
  }
}

function drawSkyFloor(buf: Buffer, width: number, height: number, cam: CameraState, ambient: [number, number, number]): void {
  const horizon = 0.48 + (cam.lookAt.y - cam.position.y) * 0.05;
  const hy = Math.floor(height * Math.min(0.75, Math.max(0.3, horizon)));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (y < hy) {
        const t = y / hy;
        setPixel(
          buf,
          width,
          x,
          y,
          Math.round(ambient[0] + 40 * (1 - t)),
          Math.round(ambient[1] + 50 * (1 - t)),
          Math.round(ambient[2] + 70 * (1 - t))
        );
      } else {
        const t = (y - hy) / Math.max(1, height - hy);
        setPixel(
          buf,
          width,
          x,
          y,
          Math.round(35 + 25 * t),
          Math.round(38 + 20 * t),
          Math.round(45 + 15 * t)
        );
      }
    }
  }
}

export function renderTrue3dFrame(
  world: VirtualWorld,
  frame: TimelineFrame,
  width: number,
  height: number
): Buffer {
  const buf = allocRgb(width, height);
  const zbuf = new Float32Array(width * height);
  zbuf.fill(1e9);
  drawSkyFloor(buf, width, height, frame.camera, world.ambient);

  const aspect = width / height;
  const tris: Tri[] = [];
  for (const m of world.meshes) {
    if (m.kind === "box") tris.push(...boxTriangles(m));
    else tris.push(...planeTriangles(m));
  }

  for (const tri of tris) {
    const n = normalize(
      cross(
        { x: tri.b.x - tri.a.x, y: tri.b.y - tri.a.y, z: tri.b.z - tri.a.z },
        { x: tri.c.x - tri.a.x, y: tri.c.y - tri.a.y, z: tri.c.z - tri.a.z }
      )
    );
    const col = shade(tri.color, n, world.lightDir);
    const pa = projectPoint(tri.a, frame.camera, aspect);
    const pb = projectPoint(tri.b, frame.camera, aspect);
    const pc = projectPoint(tri.c, frame.camera, aspect);
    if (!pa.visible && !pb.visible && !pc.visible) continue;
    if (pa.z <= 0.05 || pb.z <= 0.05 || pc.z <= 0.05) continue;
    fillTriangle(buf, zbuf, width, height, pa, pb, pc, col);
  }
  return buf;
}

export async function renderTrue3dSequence(
  world: VirtualWorld,
  plan: CameraPlan,
  frames: TimelineFrame[],
  framesDir: string,
  onProgress?: (pct: number) => void
): Promise<string[]> {
  fs.mkdirSync(framesDir, { recursive: true });
  const paths: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    const rgb = renderTrue3dFrame(world, frames[i], plan.width, plan.height);
    const fp = path.join(framesDir, `frame_${String(i).padStart(6, "0")}.ppm`);
    writePpmFile(fp, plan.width, plan.height, rgb);
    paths.push(fp);
    if (i % 4 === 0 || i === frames.length - 1) {
      const denom = frames.length > 0 ? frames.length : 1;
      const pct = Math.round(((i + 1) / denom) * 100);
      onProgress?.(Number.isFinite(pct) ? pct : 0);
    }
  }
  return paths;
}
