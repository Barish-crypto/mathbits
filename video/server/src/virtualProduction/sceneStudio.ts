/**
 * M19 scene-driven studio — save/reopen + offline render from VirtualScene.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { VirtualRenderEngine, VirtualWorldEngine } from "./engines/index.js";
import { probeVpHardware } from "./hardwareCaps.js";
import { loadVirtualScene, saveVirtualScene, listVirtualScenes } from "./scene/store.js";
import type { VirtualScene } from "./scene/types.js";
import { VirtualStudioComposeError } from "./types.js";
import { defaultVirtualStudioOutRoot, defaultVirtualStudioWorkRoot } from "./studio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createAndSaveScene(opts: {
  topic?: string;
  mode?: VirtualScene["mode"];
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
  name?: string;
}): { scene: VirtualScene; path: string } {
  const world = new VirtualWorldEngine();
  const scene = world.createDefaultScene({
    topic: opts.topic,
    mode: opts.mode ?? "true3d",
    durationSec: opts.durationSec,
    width: opts.width,
    height: opts.height,
    fps: opts.fps,
    name: opts.name,
    source: "manual",
  });
  const p = saveVirtualScene(scene);
  return { scene, path: p };
}

export function getScene(id: string): VirtualScene {
  return loadVirtualScene(id);
}

export function putScene(scene: VirtualScene): { scene: VirtualScene; path: string } {
  const p = saveVirtualScene(scene);
  return { scene: loadVirtualScene(scene.id), path: p };
}

export function listScenes() {
  return listVirtualScenes();
}

export async function previewSceneFrame(opts: {
  sceneId?: string;
  scene?: VirtualScene;
  timeSec?: number;
  width?: number;
  height?: number;
}): Promise<{
  width: number;
  height: number;
  timeSec: number;
  mime: "image/ppm";
  /** base64 PPM for transport; UI may also use client projection */
  ppmBase64: string;
  meanLuminance: number;
  camera: VirtualScene["cameras"][0]["state"];
  honesty: VirtualScene["meta"]["honesty"];
}> {
  const scene = opts.scene || loadVirtualScene(String(opts.sceneId || ""));
  const eng = new VirtualRenderEngine();
  const hw = probeVpHardware();
  const width = Math.min(opts.width || hw.caps.maxPreviewWidth, hw.caps.maxPreviewWidth);
  const height = Math.min(opts.height || hw.caps.maxPreviewHeight, hw.caps.maxPreviewHeight);
  const timeSec = Number.isFinite(opts.timeSec) ? Number(opts.timeSec) : 0;
  const rgb = eng.renderFrameRgb(scene, timeSec, width, height);
  // Wrap as minimal PPM in memory
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`, "ascii");
  const ppm = Buffer.concat([header, rgb]);
  const { VirtualCameraEngine } = await import("./engines/cameraEngine.js");
  const cam = new VirtualCameraEngine().evaluateAt(scene, timeSec);
  return {
    width,
    height,
    timeSec,
    mime: "image/ppm",
    ppmBase64: ppm.toString("base64"),
    meanLuminance: eng.meanLuminance(rgb),
    camera: cam,
    honesty: scene.meta.honesty,
  };
}

export async function renderSceneJob(opts: {
  sceneId?: string;
  scene?: VirtualScene;
  jobId?: string;
}): Promise<{
  jobId: string;
  sceneId: string;
  outputPath: string;
  frameCount: number;
  gatePassed: boolean;
  gateFailReasons: string[];
  ffprobeDurationSec?: number;
  hardware: ReturnType<typeof probeVpHardware>;
  renderer: "cpu_software";
  gpuOffline: "unimplemented";
  spentCents: 0;
}> {
  const scene = opts.scene || loadVirtualScene(String(opts.sceneId || ""));
  const jobId = opts.jobId || `m19-${randomUUID().slice(0, 8)}`;
  const workDir = path.join(defaultVirtualStudioWorkRoot(), jobId);
  const outputPath = path.join(defaultVirtualStudioOutRoot(), `${jobId}.mp4`);
  fs.mkdirSync(workDir, { recursive: true });

  const eng = new VirtualRenderEngine();
  const result = await eng.renderOffline({ scene, workDir, outputPath });
  if (!result.gatePassed) {
    const meta = {
      jobId,
      sceneId: scene.id,
      outputPath,
      ...result,
      spentCents: 0 as const,
    };
    fs.writeFileSync(path.join(defaultVirtualStudioOutRoot(), `${jobId}.json`), JSON.stringify(meta, null, 2));
    throw new VirtualStudioComposeError(`vp_ffprobe_gate_failed:${result.gateFailReasons.join(",")}`, {
      jobId,
      outputPath,
      failReasons: result.gateFailReasons,
    });
  }

  const hardware = probeVpHardware({
    gpuName: process.env.VP_GPU_NAME || "NVIDIA GeForce GTX 1660",
    gpuVramMiB: Number(process.env.VP_GPU_VRAM_MIB) || 6144,
  });
  const meta = {
    jobId,
    sceneId: scene.id,
    outputPath: result.outputPath,
    frameCount: result.frameCount,
    gatePassed: true,
    gateFailReasons: [] as string[],
    ffprobeDurationSec: result.ffprobeDurationSec,
    hardware,
    renderer: "cpu_software" as const,
    gpuOffline: "unimplemented" as const,
    spentCents: 0 as const,
    scene,
  };
  fs.writeFileSync(path.join(defaultVirtualStudioOutRoot(), `${jobId}.json`), JSON.stringify(meta, null, 2));
  return {
    jobId,
    sceneId: scene.id,
    outputPath: result.outputPath,
    frameCount: result.frameCount,
    gatePassed: true,
    gateFailReasons: [],
    ffprobeDurationSec: result.ffprobeDurationSec,
    hardware,
    renderer: "cpu_software",
    gpuOffline: "unimplemented",
    spentCents: 0,
  };
}

export { __dirname };
