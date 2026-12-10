/**
 * M8.3 — Dual 2D SVG & 3D Raster Renderer + Geometry Cache + Video Pipeline Compatibility Adapter
 *
 * Reuses M4.4 Pure TypeScript 3D Engine (`engine3d.ts`) and `CanvasBuffer` (`engine2d.ts`)
 * with zero extra heavy npm dependencies, real Z-buffer + Blinn-Phong lighting + shadows,
 * real PNG binary encoding (`node:zlib`), responsive 2D SVG fallback, and explicit geometry disposal.
 */
import zlib from "node:zlib";
import { CanvasBuffer } from "../m44/engine2d.js";
import {
  createCubeMesh,
  createCylinderMesh,
  createMechanicalGearMesh,
  createPlaneMesh,
  createPlanetaryBodyMesh,
  createSphereMesh,
  createTubeBetween,
  createVectorArrow3D,
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  mat4Perspective,
  projectPoint,
  renderScene3DToBuffer,
  vec3,
} from "../m44/engine3d.js";
import type { M44Mesh3D, M44Object3D, M44Scene3D } from "../m44/types.js";
import type { M83SpatialObject, M83UniversalScene } from "./types.js";

// ── Geometry Cache with Explicit Disposal (Prevents Duplicate Meshes & Memory Leaks) ─────────

export class M83GeometryCache {
  private readonly cache = new Map<string, M44Mesh3D>();
  public hits = 0;
  public misses = 0;
  public disposedCount = 0;

  public getOrCreate(obj: M83SpatialObject): M44Mesh3D {
    const key = `${obj.geometryKind}:${JSON.stringify(obj.geometryParams)}:${obj.material.fill}`;
    const existing = this.cache.get(key);
    if (existing) {
      this.hits += 1;
      return existing;
    }
    this.misses += 1;
    let mesh: M44Mesh3D;
    const p = obj.geometryParams;
    switch (obj.geometryKind) {
      case "sphere":
        mesh = createSphereMesh(key, Number(p.radius ?? 0.8), 14, 10, obj.material.fill);
        break;
      case "cube":
        mesh = createCubeMesh(key, Number(p.size ?? 1.4), obj.material.fill);
        break;
      case "cylinder":
        mesh = createCylinderMesh(
          key,
          Number(p.radiusTop ?? 0.4),
          Number(p.radiusBottom ?? 0.4),
          Number(p.height ?? 1.2),
          12,
          obj.material.fill
        );
        break;
      case "plane":
        mesh = createPlaneMesh(key, Number(p.width ?? 4), Number(p.depth ?? 4), obj.material.fill);
        break;
      case "planet_ringed":
        mesh = createPlanetaryBodyMesh(key, Number(p.radius ?? 0.7), p.hasRing !== false);
        break;
      case "gear":
        mesh = createMechanicalGearMesh(key, Number(p.teeth ?? 8), Number(p.radius ?? 1));
        break;
      case "vector_arrow":
        mesh = createVectorArrow3D(key, vec3(0, 0, 0), vec3(0, 1.5, 0), 0.08, 0.22, obj.material.fill);
        break;
      default:
        mesh = createCubeMesh(key, 1.2, obj.material.fill);
        break;
    }
    this.cache.set(key, mesh);
    return mesh;
  }

  public size(): number {
    return this.cache.size;
  }

  public disposeAll(): number {
    const count = this.cache.size;
    this.cache.clear();
    this.disposedCount += count;
    return count;
  }
}

// ── Scene Graph Adapter: M8.3 Universal Scene -> M4.4 Scene3D (Video & Offline Compatible!) ──

export function resolveWorldPosition(
  obj: M83SpatialObject,
  byId: Map<string, M83SpatialObject>,
  explodedFactor: number
): { x: number; y: number; z: number } {
  let x = obj.transform.position.x;
  let y = obj.transform.position.y;
  let z = obj.transform.position.z;
  let curParent = obj.parentId ? byId.get(obj.parentId) : undefined;
  let depth = 0;
  while (curParent && depth < 8) {
    x += curParent.transform.position.x;
    y += curParent.transform.position.y;
    z += curParent.transform.position.z;
    curParent = curParent.parentId ? byId.get(curParent.parentId) : undefined;
    depth += 1;
  }
  if (explodedFactor > 0.001) {
    const mult = 1 + explodedFactor * 0.65;
    x *= mult;
    y *= mult;
    z *= mult;
  }
  return { x, y, z };
}

export function buildM44Scene3DFromUniversal(
  scene: M83UniversalScene,
  geomCache: M83GeometryCache
): M44Scene3D {
  const byId = new Map<string, M83SpatialObject>();
  for (const o of scene.objects) byId.set(o.id, o);

  const m44Objects: M44Object3D[] = [];
  const clipY = scene.camera.sectionClipY;
  const explode = scene.playback.explodedFactor;

  // 1. Add planetary orbit rings if solar system objects have orbitRadius
  for (const o of scene.objects) {
    const orbitR = Number(o.geometryParams.orbitRadius ?? 0);
    if (orbitR > 0.2) {
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = vec3(Math.cos(a0) * orbitR, -0.02, Math.sin(a0) * orbitR);
        const p1 = vec3(Math.cos(a1) * orbitR, -0.02, Math.sin(a1) * orbitR);
        const segMesh = createTubeBetween(`orbit-${o.id}-${i}`, p0, p1, 0.025, 4, "#334155");
        m44Objects.push({
          id: `orbit-ring-${o.id}-${i}`,
          name: `Orbit Ring ${o.id} #${i}`,
          parentId: null,
          mesh: segMesh,
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: `mat-orbit-${o.id}-${i}`, fill: "#475569", ambient: 0.7, diffuse: 0.5, specular: 0, shininess: 1, opacity: 0.65, doubleSided: true },
          visible: true,
          castShadow: false,
        });
      }
    }
  }

  // 2. Add semantic spatial objects (respecting sectionClipY & explodedFactor)
  const worldPositions = new Map<string, { x: number; y: number; z: number }>();
  for (const o of scene.objects) {
    const wp = resolveWorldPosition(o, byId, explode);
    worldPositions.set(o.id, wp);
    if (!o.visible) continue;
    if (clipY !== null && wp.y > clipY) continue;

    m44Objects.push({
      id: o.id,
      name: o.label || o.id,
      parentId: o.parentId ?? null,
      mesh: geomCache.getOrCreate(o),
      transform: {
        position: vec3(wp.x, wp.y, wp.z),
        rotationRad: vec3(o.transform.rotationRad.x, o.transform.rotationRad.y, o.transform.rotationRad.z),
        scale: vec3(o.transform.scale.x, o.transform.scale.y, o.transform.scale.z),
      },
      material: {
        id: `mat-${o.id}`,
        fill: o.material.fill,
        ambient: o.material.ambient,
        diffuse: o.material.diffuse,
        specular: o.material.specular,
        shininess: o.material.shininess,
        opacity: o.material.opacity,
        doubleSided: o.material.doubleSided ?? true,
      },
      visible: true,
      castShadow: o.castShadow,
    });
  }

  // 3. Add 3D connection tubes between linked semantic objects
  for (const c of scene.connections) {
    const pFrom = worldPositions.get(c.fromObjectId);
    const pTo = worldPositions.get(c.toObjectId);
    if (!pFrom || !pTo) continue;
    if (clipY !== null && (pFrom.y > clipY || pTo.y > clipY)) continue;

    const tubeMesh = createTubeBetween(c.id, vec3(pFrom.x, pFrom.y, pFrom.z), vec3(pTo.x, pTo.y, pTo.z), c.radius, 6, c.color);
    m44Objects.push({
      id: `conn-${c.id}`,
      name: `Connection ${c.id}`,
      parentId: null,
      mesh: tubeMesh,
      transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
      material: { id: `mat-conn-${c.id}`, fill: c.color, ambient: 0.45, diffuse: 0.75, specular: 0.25, shininess: 16, opacity: 0.92, doubleSided: true },
      visible: true,
      castShadow: false,
    });
  }

  return {
    id: scene.sceneId,
    viewport: { x: 0, y: 0, w: scene.width, h: scene.height },
    camera: {
      projection: scene.camera.projection,
      position: vec3(scene.camera.position.x, scene.camera.position.y, scene.camera.position.z),
      target: vec3(scene.camera.target.x, scene.camera.target.y, scene.camera.target.z),
      up: vec3(scene.camera.up.x, scene.camera.up.y, scene.camera.up.z),
      fovDeg: scene.camera.fovDeg,
      orthoScale: scene.camera.orthoScale,
      near: scene.camera.near,
      far: scene.camera.far,
    },
    lights: scene.lights.map((l) => ({
      id: l.id,
      kind: l.kind === "directional" ? "directional" : "ambient",
      color: l.color,
      intensity: l.intensity,
      direction: l.direction ? vec3(l.direction.x, l.direction.y, l.direction.z) : undefined,
    })),
    objects: m44Objects,
    enableShadows: scene.conceptId !== "solar_system_orbital" && scene.conceptId !== "dna_double_helix",
    groundPlaneY: -2.8,
  };
}

// ── Minimal Pure-Node PNG Encoder (Zero External Dependencies) ───────────────────────────────

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function encodeCanvasBufferToPng(buf: CanvasBuffer): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(buf.width, 0);
  ihdr.writeUInt32BE(buf.height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowStride = buf.width * 4;
  const raw = Buffer.alloc((rowStride + 1) * buf.height);
  for (let y = 0; y < buf.height; y++) {
    const outOff = y * (rowStride + 1);
    raw[outOff] = 0; // filter none
    const inOff = y * rowStride;
    for (let i = 0; i < rowStride; i++) {
      raw[outOff + 1 + i] = buf.data[inOff + i]!;
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", compressed), pngChunk("IEND", Buffer.alloc(0))]);
}

export function renderM83SceneTo3DPng(
  scene: M83UniversalScene,
  geomCache: M83GeometryCache
): { png: Buffer; trianglesRasterized: number; durationMs: number; timedOut: boolean } {
  const t0 = performance.now();
  const buf = new CanvasBuffer(scene.width, scene.height);
  buf.fillVerticalGradient(scene.backgroundTop, scene.backgroundBottom);
  const m44Scene = buildM44Scene3DFromUniversal(scene, geomCache);
  const res = renderScene3DToBuffer(buf, m44Scene, { timeoutMs: 2500 });
  const png = encodeCanvasBufferToPng(buf);
  return {
    png,
    trianglesRasterized: res.trianglesRasterized,
    durationMs: Number((performance.now() - t0).toFixed(3)),
    timedOut: res.timedOut,
  };
}

// ── Responsive 2D SVG Renderer (Used for 2D Mode AND Graceful WebGL Fallback!) ───────────────

function escXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function renderM83SceneTo2DSvg(scene: M83UniversalScene): { svg: string; durationMs: number } {
  const t0 = performance.now();
  const w = scene.width;
  const h = scene.height;
  const byId = new Map<string, M83SpatialObject>();
  for (const o of scene.objects) byId.set(o.id, o);

  // Project 3D coordinates through the exact camera matrix so 2D fallback preserves camera orbit/zoom!
  const aspect = w / h;
  const cam = scene.camera;
  const view = mat4LookAt(cam.position, cam.target, cam.up);
  const proj =
    cam.projection === "orthographic"
      ? mat4Ortho(cam.orthoScale, aspect, cam.near, cam.far)
      : mat4Perspective(cam.fovDeg, aspect, cam.near, cam.far);
  const vp = mat4Multiply(proj, view);

  const projected = new Map<string, { sx: number; sy: number; depth: number; obj: M83SpatialObject }>();
  for (const o of scene.objects) {
    if (!o.visible) continue;
    const wp = resolveWorldPosition(o, byId, scene.playback.explodedFactor);
    if (cam.sectionClipY !== null && wp.y > cam.sectionClipY) continue;
    const clip = projectPoint(vp, wp);
    if (clip.w <= 0.05) continue;
    const sx = Number((((clip.x / clip.w) * 0.5 + 0.5) * w).toFixed(1));
    const sy = Number(((0.5 - (clip.y / clip.w) * 0.5) * h).toFixed(1));
    projected.set(o.id, { sx, sy, depth: clip.z / clip.w, obj: o });
  }

  const lines: string[] = [];
  lines.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`);
  lines.push(`<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${scene.backgroundTop}"/><stop offset="100%" stop-color="${scene.backgroundBottom}"/></linearGradient></defs>`);
  lines.push(`<rect width="${w}" height="${h}" fill="url(#bg)"/>`);
  lines.push(`<text x="20" y="30" fill="#f8fafc" font-family="sans-serif" font-size="16" font-weight="700">${escXml(scene.topic)} · ${scene.activeRenderer.toUpperCase()}${scene.fallbackActive ? " (2D Fallback)" : ""}</text>`);

  if (scene.scaleDisclaimer) {
    lines.push(`<text x="20" y="50" fill="#fbbf24" font-family="sans-serif" font-size="11">${escXml(scene.scaleDisclaimer.slice(0, 120))}</text>`);
  }

  // Connections
  for (const c of scene.connections) {
    const a = projected.get(c.fromObjectId);
    const b = projected.get(c.toObjectId);
    if (!a || !b) continue;
    lines.push(`<line x1="${a.sx}" y1="${a.sy}" x2="${b.sx}" y2="${b.sy}" stroke="${c.color}" stroke-width="${Math.max(1.5, c.radius * 26).toFixed(1)}" stroke-opacity="0.85"/>`);
    if (scene.objects.length <= 10) {
      lines.push(`<text x="${((a.sx + b.sx) / 2).toFixed(1)}" y="${((a.sy + b.sy) / 2 - 6).toFixed(1)}" fill="#cbd5e1" font-family="sans-serif" font-size="10" text-anchor="middle">${escXml(c.label)}</text>`);
    }
  }

  // Painter's algorithm sort (back to front)
  const sortedNodes = Array.from(projected.values()).sort((a, b) => b.depth - a.depth);
  for (const item of sortedNodes) {
    const { sx, sy, obj } = item;
    if (obj.geometryKind === "sphere" || obj.geometryKind === "planet_ringed") {
      const r = Math.max(12, Math.min(34, Number(obj.geometryParams.radius ?? 0.6) * 28));
      lines.push(`<circle cx="${sx}" cy="${sy}" r="${r.toFixed(1)}" fill="${obj.material.fill}" stroke="${obj.highlighted ? "#38bdf8" : (obj.material.stroke ?? "#f8fafc")}" stroke-width="${obj.highlighted ? 3 : 1.5}"/>`);
      lines.push(`<text x="${sx}" y="${(sy + r + 13).toFixed(1)}" fill="#f8fafc" font-family="sans-serif" font-size="10" font-weight="600" text-anchor="middle">${escXml(obj.label)}</text>`);
    } else {
      const rw = 128;
      const rh = 54;
      lines.push(`<rect x="${(sx - rw / 2).toFixed(1)}" y="${(sy - rh / 2).toFixed(1)}" width="${rw}" height="${rh}" rx="10" fill="#0f172a" stroke="${obj.highlighted ? "#38bdf8" : obj.material.fill}" stroke-width="${obj.highlighted ? 3 : 2}"/>`);
      lines.push(`<text x="${sx}" y="${(sy - 3).toFixed(1)}" fill="#f8fafc" font-family="sans-serif" font-size="11" font-weight="700" text-anchor="middle">${escXml(obj.label)}</text>`);
      if (obj.subtitle) {
        lines.push(`<text x="${sx}" y="${(sy + 14).toFixed(1)}" fill="#94a3b8" font-family="sans-serif" font-size="9.5" text-anchor="middle">${escXml(obj.subtitle.slice(0, 24))}</text>`);
      }
    }
  }

  lines.push(`</svg>`);
  return { svg: lines.join("\n"), durationMs: Number((performance.now() - t0).toFixed(3)) };
}

// ── Video Pipeline Compatibility Adapter (Reuses Scene Without Duplicating Planning) ─────────

export function exportM83ForVideoPipeline(scene: M83UniversalScene, geomCache: M83GeometryCache) {
  const m44Scene3D = buildM44Scene3DFromUniversal(scene, geomCache);
  return {
    adapterVersion: "m8.3-to-m4.4-video.v1",
    sceneId: scene.sceneId,
    topic: scene.topic,
    conceptId: scene.conceptId,
    recommendedMode: scene.modeDecision.recommendedMode,
    videoSafePreservesM13M15: true,
    m44Scene3DObjectCount: m44Scene3D.objects.length,
    camera: m44Scene3D.camera,
    annotations: scene.annotations,
    scaleDisclaimer: scene.scaleDisclaimer,
  };
}
