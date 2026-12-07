/**
 * VirtualRenderEngine — offline CPU software raster + single-frame preview.
 * Interactive viewport is separate (client Canvas); both share scene + camera math.
 * GPU offline: explicitly unimplemented unless proven.
 */
import fs from "node:fs";
import path from "node:path";
import { cross, normalize, projectPoint } from "../cinemaCamera.js";
import {
  applyHardwareCapsToGeometry,
  probeVpHardware,
  type VpHardwareProfile,
} from "../hardwareCaps.js";
import { allocRgb, setPixel, writePpmFile } from "../ppm.js";
import { render25dFrame } from "../render25d.js";
import { encodeFramesToMp4 } from "../framesToMp4.js";
import {
  evaluateSharedFfprobeGate,
  virtualStudioFfprobeGateOpts,
} from "../../rendering/sharedFfprobeGate.js";
import type { CameraState, TimelineFrame, Vec3, VirtualWorld } from "../types.js";
import { sceneObjectToMesh, type VirtualScene } from "../scene/types.js";
import { VirtualAnimationEngine } from "./animationEngine.js";
import { VirtualCameraEngine } from "./cameraEngine.js";
import { VirtualLightingEngine } from "./lightingEngine.js";
import { VirtualWorldEngine } from "./worldEngine.js";

type Tri = { a: Vec3; b: Vec3; c: Vec3; color: [number, number, number] };

function boxTriangles(center: Vec3, size: Vec3, color: [number, number, number]): Tri[] {
  const hx = size.x / 2;
  const hy = size.y / 2;
  const hz = size.z / 2;
  const v = (x: number, y: number, z: number): Vec3 => ({
    x: center.x + x,
    y: center.y + y,
    z: center.z + z,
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
    tris.push({ a: p[f[0]], b: p[f[1]], c: p[f[2]], color });
    tris.push({ a: p[f[0]], b: p[f[2]], c: p[f[3]], color });
  }
  return tris;
}

function planeTriangles(center: Vec3, size: Vec3, color: [number, number, number]): Tri[] {
  const hx = size.x / 2;
  const hz = size.z / 2;
  const hy = size.y / 2;
  if (size.z < size.y * 0.2) {
    const p0 = { x: center.x - hx, y: center.y - hy, z: center.z };
    const p1 = { x: center.x + hx, y: center.y - hy, z: center.z };
    const p2 = { x: center.x + hx, y: center.y + hy, z: center.z };
    const p3 = { x: center.x - hx, y: center.y + hy, z: center.z };
    return [
      { a: p0, b: p1, c: p2, color },
      { a: p0, b: p2, c: p3, color },
    ];
  }
  const p0 = { x: center.x - hx, y: center.y, z: center.z - hz };
  const p1 = { x: center.x + hx, y: center.y, z: center.z - hz };
  const p2 = { x: center.x + hx, y: center.y, z: center.z + hz };
  const p3 = { x: center.x - hx, y: center.y, z: center.z + hz };
  return [
    { a: p0, b: p1, c: p2, color },
    { a: p0, b: p2, c: p3, color },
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

function drawSkyFloor(
  buf: Buffer,
  width: number,
  height: number,
  cam: CameraState,
  ambient: [number, number, number]
): void {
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
        setPixel(buf, width, x, y, Math.round(35 + 25 * t), Math.round(38 + 20 * t), Math.round(45 + 15 * t));
      }
    }
  }
}

export class VirtualRenderEngine {
  readonly hardware = probeVpHardware({
    gpuName: process.env.VP_GPU_NAME || "NVIDIA GeForce GTX 1660",
    gpuVramMiB: Number(process.env.VP_GPU_VRAM_MIB) || 6144,
  });

  renderFrameRgb(scene: VirtualScene, timeSec: number, width?: number, height?: number): Buffer {
    const w = width ?? Math.min(scene.width, this.hardware.caps.maxPreviewWidth);
    const h = height ?? Math.min(scene.height, this.hardware.caps.maxPreviewHeight);
    const anim = new VirtualAnimationEngine();
    const posed = anim.evaluateScene(scene, timeSec);
    const camEng = new VirtualCameraEngine();
    const cam = camEng.evaluateAt(posed, timeSec);
    const lightEng = new VirtualLightingEngine();

    if (posed.mode === "2.5d") {
      const worldEng = new VirtualWorldEngine();
      const world = worldEng.toVirtualWorld(posed, timeSec);
      const frame: TimelineFrame = {
        index: 0,
        timeSec,
        shotId: "preview",
        shotLocalT: 0,
        camera: cam,
      };
      return render25dFrame(world, frame, w, h);
    }

    const buf = allocRgb(w, h);
    const zbuf = new Float32Array(w * h);
    zbuf.fill(1e9);
    drawSkyFloor(buf, w, h, cam, posed.ambient);
    const aspect = w / h;
    const tris: Tri[] = [];
    for (const o of posed.objects) {
      if (!o.visible || o.kind === "empty") continue;
      const mesh = sceneObjectToMesh(o);
      if (mesh.kind === "box") tris.push(...boxTriangles(mesh.center, mesh.size, mesh.color));
      else tris.push(...planeTriangles(mesh.center, mesh.size, mesh.color));
    }
    for (const tri of tris) {
      const n = normalize(
        cross(
          { x: tri.b.x - tri.a.x, y: tri.b.y - tri.a.y, z: tri.b.z - tri.a.z },
          { x: tri.c.x - tri.a.x, y: tri.c.y - tri.a.y, z: tri.c.z - tri.a.z }
        )
      );
      const col = lightEng.shadeColor(posed, tri.color, n);
      const pa = projectPoint(tri.a, cam, aspect);
      const pb = projectPoint(tri.b, cam, aspect);
      const pc = projectPoint(tri.c, cam, aspect);
      if (!pa.visible && !pb.visible && !pc.visible) continue;
      if (pa.z <= 0.05 || pb.z <= 0.05 || pc.z <= 0.05) continue;
      fillTriangle(buf, zbuf, w, h, pa, pb, pc, col);
    }
    return buf;
  }

  /** Mean luminance — for lighting affect tests. */
  meanLuminance(buf: Buffer): number {
    let s = 0;
    const n = Math.floor(buf.length / 3);
    for (let i = 0; i < buf.length; i += 3) s += (buf[i] + buf[i + 1] + buf[i + 2]) / 3;
    return s / Math.max(1, n);
  }

  async renderOffline(opts: {
    scene: VirtualScene;
    workDir: string;
    outputPath: string;
    onProgress?: (pct: number, phase: string) => void;
  }): Promise<{
    frameCount: number;
    outputPath: string;
    gatePassed: boolean;
    gateFailReasons: string[];
    ffprobeDurationSec?: number;
    hardwareCaps: VpHardwareProfile["caps"];
    renderer: "cpu_software";
    gpuOffline: "unimplemented";
  }> {
    const geom = applyHardwareCapsToGeometry({
      width: opts.scene.width,
      height: opts.scene.height,
      durationSec: opts.scene.durationSec,
      fps: opts.scene.fps,
    });
    const scene: VirtualScene = {
      ...opts.scene,
      width: geom.width,
      height: geom.height,
      durationSec: geom.durationSec,
      fps: geom.fps,
    };
    const framesDir = path.join(opts.workDir, "frames");
    fs.mkdirSync(framesDir, { recursive: true });
    fs.mkdirSync(path.dirname(opts.outputPath), { recursive: true });

    const frameCount = Math.max(1, Math.round(scene.durationSec * scene.fps));
    opts.onProgress?.(5, "render_frames");
    for (let i = 0; i < frameCount; i++) {
      const t = i / scene.fps;
      const rgb = this.renderFrameRgb(scene, t, scene.width, scene.height);
      const fp = path.join(framesDir, `frame_${String(i).padStart(6, "0")}.ppm`);
      writePpmFile(fp, scene.width, scene.height, rgb);
      if (i % 4 === 0 || i === frameCount - 1) {
        opts.onProgress?.(5 + Math.round(((i + 1) / frameCount) * 70), "render_frames");
      }
    }

    opts.onProgress?.(80, "encode");
    await encodeFramesToMp4({ framesDir, outputPath: opts.outputPath, fps: scene.fps });
    opts.onProgress?.(92, "ffprobe_gate");
    const gate = await evaluateSharedFfprobeGate(
      virtualStudioFfprobeGateOpts(opts.outputPath, scene.durationSec)
    );
    opts.onProgress?.(100, "done");
    return {
      frameCount,
      outputPath: opts.outputPath,
      gatePassed: gate.passed,
      gateFailReasons: gate.failReasons,
      ffprobeDurationSec: gate.durationSec,
      hardwareCaps: this.hardware.caps,
      renderer: "cpu_software",
      gpuOffline: "unimplemented",
    };
  }

  /** Explicit honesty for GPU path. */
  gpuOfflineStatus(): { status: "unimplemented"; reason: string } {
    return {
      status: "unimplemented",
      reason:
        "GTX-class GPU may exist on host but no in-repo CUDA/Blender/Unreal offline path is proven; final frames use CPU software raster.",
    };
  }
}
