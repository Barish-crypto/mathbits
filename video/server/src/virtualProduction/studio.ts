/**
 * Virtual Studio orchestrator — CameraPlan → frames → MP4.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planCameraPlanWithFreeLlm } from "./cameraPlanLlm.js";
import { assertCameraPlanValid, clampDuration, clampFps, normalizeCameraPlan } from "./cameraPlan.js";
import { encodeFramesToMp4 } from "./framesToMp4.js";
import {
  evaluateSharedFfprobeGate,
  virtualStudioFfprobeGateOpts,
} from "../rendering/sharedFfprobeGate.js";
import { render25dSequence } from "./render25d.js";
import { renderTrue3dSequence } from "./renderTrue3d.js";
import { buildTimeline } from "./timeline.js";
import { buildDefaultWorld } from "./world.js";
import type { CameraPlan, VirtualStudioJobRequest, VirtualStudioJobResult } from "./types.js";
import { VirtualStudioComposeError } from "./types.js";
import { finiteOr } from "../utils/finiteNumber.js";
import { logger } from "../utils/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(__dirname, "../..");

export function defaultVirtualStudioOutRoot(): string {
  return path.join(SERVER_ROOT, "outputs", "virtual_studio");
}

export function defaultVirtualStudioWorkRoot(): string {
  return path.join(SERVER_ROOT, "data", "virtual_studio");
}

export async function runVirtualStudioJob(
  req: VirtualStudioJobRequest,
  onProgress?: (pct: number, phase: string) => void
): Promise<VirtualStudioJobResult> {
  const jobId = req.jobId || `vp-${randomUUID().slice(0, 8)}`;
  const workDir = path.join(req.outDir || defaultVirtualStudioWorkRoot(), jobId);
  const framesDir = path.join(workDir, "frames");
  const outRoot = path.join(defaultVirtualStudioOutRoot());
  fs.mkdirSync(framesDir, { recursive: true });
  fs.mkdirSync(outRoot, { recursive: true });

  onProgress?.(5, "plan");
  const durationSec = clampDuration(finiteOr(req.durationSec, 8));
  const fps = clampFps(finiteOr(req.fps, 24));
  const width = Math.min(1080, Math.max(320, Math.round(finiteOr(req.width, 540))));
  const height = Math.min(1920, Math.max(480, Math.round(finiteOr(req.height, 960))));
  const plan = await planCameraPlanWithFreeLlm({
    topic: req.topic,
    durationSec,
    mode: req.mode,
    fps,
    width,
    height,
    script: req.script,
    useFreeLlm: req.useFreeLlm !== false,
    promptCraftHint: req.promptCraftHint,
  });
  assertCameraPlanValid(plan);

  const world = buildDefaultWorld({
    worldId: plan.worldId,
    topic: req.topic,
    mode: plan.mode,
  });

  onProgress?.(15, "timeline");
  const frames = buildTimeline(plan);
  const providerHints: string[] = [
    plan.source === "freellm" ? "freellm_camera_plan" : "fallback_camera_plan",
    plan.mode === "true3d" ? "true3d_raster" : "2.5d_parallax",
    "ffmpeg_frames",
  ];

  onProgress?.(20, "render");
  if (plan.mode === "true3d") {
    await renderTrue3dSequence(world, plan, frames, framesDir, (p) =>
      onProgress?.(20 + Math.round(p * 0.55), "render_true3d")
    );
  } else {
    await render25dSequence(world, plan, frames, framesDir, (p) =>
      onProgress?.(20 + Math.round(p * 0.55), "render_25d")
    );
  }

  const outputPath = path.join(outRoot, `${jobId}.mp4`);
  onProgress?.(80, "encode");
  try {
    await encodeFramesToMp4({ framesDir, outputPath, fps: plan.fps });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    throw new VirtualStudioComposeError(`compose_encode_failed:${msg.slice(0, 160)}`, {
      jobId,
      outputPath,
      failReasons: [`compose_encode_failed:${msg.slice(0, 80)}`],
    });
  }

  onProgress?.(92, "ffprobe_gate");
  const gate = await evaluateSharedFfprobeGate(
    virtualStudioFfprobeGateOpts(outputPath, plan.durationSec)
  );
  if (!gate.passed) {
    const metaFail: VirtualStudioJobResult = {
      jobId,
      plan,
      outputPath,
      frameCount: frames.length,
      mode: plan.mode,
      durationSec: plan.durationSec,
      ffprobeDurationSec: gate.durationSec,
      providerHints,
      workDir,
      gatePassed: false,
      gateFailReasons: gate.failReasons,
    };
    const metaPath = path.join(outRoot, `${jobId}.json`);
    fs.writeFileSync(metaPath, JSON.stringify(metaFail, null, 2), "utf8");
    throw new VirtualStudioComposeError(
      `vp_ffprobe_gate_failed:${gate.failReasons.join(",")}`,
      { jobId, outputPath, failReasons: gate.failReasons }
    );
  }

  const metaPath = path.join(outRoot, `${jobId}.json`);
  const result: VirtualStudioJobResult = {
    jobId,
    plan,
    outputPath,
    frameCount: frames.length,
    mode: plan.mode,
    durationSec: plan.durationSec,
    ffprobeDurationSec: gate.durationSec,
    providerHints,
    workDir,
    gatePassed: true,
    gateFailReasons: [],
  };
  fs.writeFileSync(metaPath, JSON.stringify(result, null, 2), "utf8");
  logger.info("Virtual studio job done", {
    jobId,
    mode: plan.mode,
    frames: frames.length,
    ffprobe: gate.durationSec,
    codec: gate.videoCodec,
  });
  onProgress?.(100, "done");
  return result;
}

/** Plan-only (no render) for UI preview. */
export async function previewCameraPlan(req: VirtualStudioJobRequest): Promise<CameraPlan> {
  const durationSec = clampDuration(finiteOr(req.durationSec, 8));
  const fps = clampFps(finiteOr(req.fps, 24));
  const width = Math.min(1080, Math.max(320, Math.round(finiteOr(req.width, 540))));
  const height = Math.min(1920, Math.max(480, Math.round(finiteOr(req.height, 960))));
  const plan = await planCameraPlanWithFreeLlm({
    topic: req.topic,
    durationSec,
    mode: req.mode,
    fps,
    width,
    height,
    script: req.script,
    useFreeLlm: req.useFreeLlm !== false,
    promptCraftHint: req.promptCraftHint,
  });
  return normalizeCameraPlan(plan);
}

export function listVirtualStudioOutputs(): Array<{
  jobId: string;
  outputPath: string;
  metaPath?: string;
  mtimeMs: number;
}> {
  const root = defaultVirtualStudioOutRoot();
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((f) => f.endsWith(".mp4"))
    .map((f) => {
      const outputPath = path.join(root, f);
      const jobId = f.replace(/\.mp4$/i, "");
      const metaPath = path.join(root, `${jobId}.json`);
      const st = fs.statSync(outputPath);
      return {
        jobId,
        outputPath,
        metaPath: fs.existsSync(metaPath) ? metaPath : undefined,
        mtimeMs: st.mtimeMs,
      };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
}

/**
 * Resolve a Virtual Studio MP4 by job id under outputs/virtual_studio only.
 * Rejects path traversal / empty ids.
 */
export function resolveVirtualStudioVideoPath(jobId: string): string | null {
  const id = String(jobId || "").trim();
  if (!id || id !== path.basename(id) || /[\\/]/.test(id) || id.includes("..")) {
    return null;
  }
  const root = path.resolve(defaultVirtualStudioOutRoot());
  const candidate = path.resolve(root, `${id}.mp4`);
  const rootPrefix = root.endsWith(path.sep) ? root : root + path.sep;
  if (!candidate.toLowerCase().startsWith(rootPrefix.toLowerCase())) return null;
  if (!candidate.toLowerCase().endsWith(".mp4")) return null;
  if (!fs.existsSync(candidate)) return null;
  return candidate;
}
