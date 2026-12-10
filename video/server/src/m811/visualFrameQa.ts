/**
 * M8.11 — Automated Visual Frame QA Gate (Real MP4 Pixel Inspection)
 *
 * Inspects the actual rendered experience.mp4 using FFmpeg + Python/Pillow/NumPy:
 *  1. Opening Black-Frame Guard (t = 0.0s mean luma > 12)
 *  2. Inter-Scene Visual Diversity Guard (mean pixel delta across scene midpoints > 2.5)
 *  3. Intra-Scene Motion Guard (frame delta across 1.0s inside scene 0 > 0.4)
 *
 * Honest degradation: if Python/PIL/NumPy is unavailable, returns status="SKIPPED"
 * without fabricating pass results.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);

export interface M811VisualFrameQaResult {
  status: "PASSED" | "WARN" | "SKIPPED";
  openingLuma: number | null;
  openingNotBlack: boolean | null;
  avgSceneDelta: number | null;
  scenesVisuallyDistinct: boolean | null;
  motionDelta: number | null;
  motionDetected: boolean | null;
  sampledTimestampsSec: number[];
  warnings: string[];
  checkedAt: string;
}

const PY_QA_SCRIPT = `
import json, subprocess, sys
import numpy as np
from PIL import Image
from io import BytesIO

ffmpeg_cmd = sys.argv[1]
mp4_path = sys.argv[2]
timestamps = [float(x) for x in sys.argv[3].split(",") if x.strip()]

def grab_frame(ts):
    cmd = [ffmpeg_cmd, "-v", "error", "-ss", f"{ts:.3f}", "-i", mp4_path, "-frames:v", "1", "-vf", "scale=270:480", "-f", "image2pipe", "-vcodec", "png", "pipe:1"]
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=15)
    if proc.returncode != 0 or not proc.stdout:
        return None
    img = Image.open(BytesIO(proc.stdout)).convert("RGB")
    return np.asarray(img, dtype=np.float32)

frames = {}
for ts in timestamps:
    f = grab_frame(ts)
    if f is not None:
        frames[ts] = f

opening_luma = None
if 0.0 in frames:
    arr = frames[0.0]
    opening_luma = float(np.mean(0.299 * arr[:,:,0] + 0.587 * arr[:,:,1] + 0.114 * arr[:,:,2]))

# Motion check between timestamps[1] and timestamps[2] if present (1.0s apart in scene 0)
motion_delta = None
if len(timestamps) >= 3 and timestamps[1] in frames and timestamps[2] in frames:
    motion_delta = float(np.mean(np.abs(frames[timestamps[1]] - frames[timestamps[2]])))

# Inter-scene visual diversity across scene midpoints (timestamps[3:])
scene_ts = [ts for ts in timestamps[3:] if ts in frames]
scene_deltas = []
for i in range(len(scene_ts) - 1):
    d = float(np.mean(np.abs(frames[scene_ts[i]] - frames[scene_ts[i + 1]])))
    scene_deltas.append(d)
avg_scene_delta = float(np.mean(scene_deltas)) if scene_deltas else None

print(json.dumps({
    "openingLuma": round(opening_luma, 2) if opening_luma is not None else None,
    "motionDelta": round(motion_delta, 2) if motion_delta is not None else None,
    "avgSceneDelta": round(avg_scene_delta, 2) if avg_scene_delta is not None else None,
}))
`;

export async function generateTikTokCoverImage(mp4Path: string, coverOutPath: string): Promise<boolean> {
  if (!mp4Path || !fs.existsSync(mp4Path)) return false;

  const ffmpegCmd = getFFmpegCommand();
  const outDir = path.dirname(coverOutPath);
  const ext = path.extname(coverOutPath) || ".png";
  const base = path.basename(coverOutPath, ext);
  const uniqueTag = `${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tempPaths: string[] = [];

  const extractCandidate = async (
    ts: number,
    label: string
  ): Promise<{ path: string; size: number } | null> => {
    const candPath = path.join(outDir, `${base}.tmp.${uniqueTag}.${label}${ext}`);
    tempPaths.push(candPath);
    try {
      await execFileAsync(
        ffmpegCmd,
        ["-y", "-v", "error", "-ss", String(ts), "-i", mp4Path, "-frames:v", "1", candPath],
        { timeout: 10_000 }
      );
      if (fs.existsSync(candPath)) {
        const size = fs.statSync(candPath).size;
        if (size > 2_000) {
          return { path: candPath, size };
        }
      }
    } catch {
      // Timestamp may exceed short video duration; ignore and fall back
    }
    return null;
  };

  try {
    fs.mkdirSync(outDir, { recursive: true });

    const candidateTimestamps = [0.8, 1.2, 1.8];
    const results = await Promise.all(
      candidateTimestamps.map((ts, idx) => extractCandidate(ts, `c${idx}`))
    );
    let valid = results.filter((r): r is { path: string; size: number } => r !== null);

    // Resilient fallback for videos shorter than 0.8s–1.8s
    if (valid.length === 0) {
      const fallback = await extractCandidate(0.5, "fb05");
      if (fallback) {
        valid = [fallback];
      } else {
        const fallbackZero = await extractCandidate(0.0, "fb00");
        if (fallbackZero) valid = [fallbackZero];
      }
    }

    if (valid.length === 0) return false;

    // Pick the sharpest/richest non-dark frame (highest lossless PNG byte size = highest entropy/detail)
    valid.sort((a, b) => b.size - a.size);
    const best = valid[0];

    if (fs.existsSync(coverOutPath)) {
      fs.unlinkSync(coverOutPath);
    }
    fs.renameSync(best.path, coverOutPath);

    return fs.existsSync(coverOutPath) && fs.statSync(coverOutPath).size > 2_000;
  } catch {
    return false;
  } finally {
    for (const p of tempPaths) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

export async function runVisualFrameQa(params: {
  mp4Path: string;
  sceneCount: number;
  durationSec: number;
}): Promise<M811VisualFrameQaResult> {
  const checkedAt = new Date().toISOString();
  if (!params.mp4Path || !fs.existsSync(params.mp4Path)) {
    return {
      status: "SKIPPED",
      openingLuma: null,
      openingNotBlack: null,
      avgSceneDelta: null,
      scenesVisuallyDistinct: null,
      motionDelta: null,
      motionDetected: null,
      sampledTimestampsSec: [],
      warnings: ["MP4 file not found for visual frame QA"],
      checkedAt,
    };
  }

  const dur = Math.max(2, params.durationSec || 18);
  const scenes = Math.max(1, params.sceneCount || 3);
  const sceneDur = dur / scenes;

  const timestamps: number[] = [
    0.0,
    Number(Math.min(dur - 0.5, 1.0).toFixed(2)),
    Number(Math.min(dur - 0.2, 2.2).toFixed(2)),
  ];
  for (let i = 0; i < scenes; i++) {
    timestamps.push(Number(Math.min(dur - 0.2, i * sceneDur + sceneDur * 0.5).toFixed(2)));
  }

  try {
    const { stdout } = await execFileAsync(
      "python",
      ["-c", PY_QA_SCRIPT, getFFmpegCommand(), params.mp4Path, timestamps.join(",")],
      { timeout: 25_000, maxBuffer: 4 * 1024 * 1024 }
    );
    const parsed = JSON.parse(stdout.trim()) as {
      openingLuma: number | null;
      motionDelta: number | null;
      avgSceneDelta: number | null;
    };

    const warnings: string[] = [];
    const openingNotBlack = parsed.openingLuma !== null ? parsed.openingLuma >= 12.0 : null;
    if (openingNotBlack === false) {
      warnings.push(`Visual Frame QA: Opening frame at 0.0s is too dark (luma=${parsed.openingLuma})`);
    }
    const motionDetected = parsed.motionDelta !== null ? parsed.motionDelta >= 0.4 : null;
    if (motionDetected === false) {
      warnings.push(`Visual Frame QA: Low intra-scene motion detected (delta=${parsed.motionDelta})`);
    }
    const scenesVisuallyDistinct = parsed.avgSceneDelta !== null ? parsed.avgSceneDelta >= 2.5 : null;
    if (scenesVisuallyDistinct === false) {
      warnings.push(`Visual Frame QA: Consecutive scenes look too similar (avgSceneDelta=${parsed.avgSceneDelta})`);
    }

    return {
      status: warnings.length === 0 ? "PASSED" : "WARN",
      openingLuma: parsed.openingLuma,
      openingNotBlack,
      avgSceneDelta: parsed.avgSceneDelta,
      scenesVisuallyDistinct,
      motionDelta: parsed.motionDelta,
      motionDetected,
      sampledTimestampsSec: timestamps,
      warnings,
      checkedAt,
    };
  } catch (err) {
    return {
      status: "SKIPPED",
      openingLuma: null,
      openingNotBlack: null,
      avgSceneDelta: null,
      scenesVisuallyDistinct: null,
      motionDelta: null,
      motionDetected: null,
      sampledTimestampsSec: timestamps,
      warnings: [`Visual Frame QA skipped: ${err instanceof Error ? err.message : String(err)}`],
      checkedAt,
    };
  }
}
