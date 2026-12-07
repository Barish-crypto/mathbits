/**
 * M28 PlatformAdaptationEngine — real FFmpeg MP4 variants (verified by ffprobe).
 */
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import { ASPECT_PROFILES } from "./platformCapabilityRegistry.js";
import { variantsMediaDir } from "./store.js";
import type {
  AdaptedVariant,
  AspectProfileId,
  DistributionPlatformId,
} from "./types.js";

const execFileAsync = promisify(execFile);

export interface AdaptRequest {
  sourcePath: string;
  packageId: string;
  platform: DistributionPlatformId;
  profileId: AspectProfileId;
  /** Soft max duration; trim when finite and > 0. */
  maxDurationSec?: number;
}

export interface ProbeSummary {
  width: number;
  height: number;
  durationSec: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

export async function probeMp4(filePath: string): Promise<ProbeSummary> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Source MP4 not found: ${filePath}`);
  }
  const { stdout } = await execFileAsync(getFFprobeCommand(), [
    "-v",
    "error",
    "-show_entries",
    "stream=codec_type,width,height",
    "-show_entries",
    "format=duration",
    "-of",
    "json",
    filePath,
  ]);
  const data = JSON.parse(stdout) as {
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    format?: { duration?: string };
  };
  const v = data.streams?.find((s) => s.codec_type === "video");
  const a = data.streams?.find((s) => s.codec_type === "audio");
  const width =
    typeof v?.width === "number" && Number.isFinite(v.width) ? Math.floor(v.width) : 0;
  const height =
    typeof v?.height === "number" && Number.isFinite(v.height) ? Math.floor(v.height) : 0;
  return {
    width,
    height,
    durationSec: parsePositiveDurationSec(data.format?.duration),
    hasVideo: Boolean(v),
    hasAudio: Boolean(a),
  };
}

export class PlatformAdaptationEngine {
  async adapt(req: AdaptRequest): Promise<AdaptedVariant> {
    const sourcePath = path.resolve(req.sourcePath);
    if (!fs.existsSync(sourcePath)) {
      throw new Error(`Source MP4 not found: ${sourcePath}`);
    }
    const profile = ASPECT_PROFILES[req.profileId];
    if (!profile) throw new Error(`Unknown profile ${req.profileId}`);

    const id = randomUUID();
    const outDir = variantsMediaDir(req.packageId);
    const outputPath = path.join(
      outDir,
      `${req.platform}_${profile.id}_${id.slice(0, 8)}.mp4`
    );

    const maxDur =
      typeof req.maxDurationSec === "number" &&
      Number.isFinite(req.maxDurationSec) &&
      req.maxDurationSec > 0
        ? req.maxDurationSec
        : profile.softMaxDurationSec;

    const vf = `scale=${profile.width}:${profile.height}:force_original_aspect_ratio=increase,crop=${profile.width}:${profile.height},setsar=1,format=yuv420p`;
    const args = [
      "-y",
      "-i",
      sourcePath,
      "-t",
      String(maxDur),
      "-vf",
      vf,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "23",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputPath,
    ];

    await execFileAsync(getFFmpegCommand(), args, {
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024,
    });

    if (!fs.existsSync(outputPath)) {
      throw new Error("Adaptation failed — output MP4 missing");
    }

    const probe = await probeMp4(outputPath);
    if (!probe.hasVideo) {
      throw new Error("Adapted MP4 has no video stream");
    }
    if (probe.width !== profile.width || probe.height !== profile.height) {
      throw new Error(
        `ffprobe size mismatch: expected ${profile.width}x${profile.height}, got ${probe.width}x${probe.height}`
      );
    }

    const st = fs.statSync(outputPath);
    return {
      id,
      packageId: req.packageId,
      platform: req.platform,
      profileId: profile.id,
      sourcePath,
      outputPath,
      width: probe.width,
      height: probe.height,
      durationSec: probe.durationSec,
      fileBytes: st.size,
      createdAt: new Date().toISOString(),
      verifiedByFfprobe: true,
      spendCents: 0,
      fabricatedMetrics: false,
    };
  }
}

export const platformAdaptationEngine = new PlatformAdaptationEngine();
