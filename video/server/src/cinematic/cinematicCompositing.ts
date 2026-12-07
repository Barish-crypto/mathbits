/**
 * CinematicCompositing / hybrid — blend 2D plate under/over VP raster (CPU).
 */
import fs from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);

export type HybridBlendMode = "underlay" | "overlay" | "vp_only" | "plate_only";

export class CinematicCompositingEngine {
  /**
   * Alpha-less RGB blend: underlay uses plate where VP is near-black sky;
   * overlay mixes plate at strength.
   */
  blendRgb(
    vp: Buffer,
    plate: Buffer,
    width: number,
    height: number,
    mode: HybridBlendMode,
    strength = 0.35
  ): Buffer {
    const n = width * height * 3;
    if (vp.length < n) return Buffer.from(vp);
    if (!plate || plate.length < n || mode === "vp_only") return Buffer.from(vp);
    if (mode === "plate_only") return Buffer.from(plate.subarray(0, n));

    const out = Buffer.alloc(n);
    const s = Math.max(0, Math.min(1, strength));
    for (let i = 0; i < n; i += 3) {
      const vr = vp[i];
      const vg = vp[i + 1];
      const vb = vp[i + 2];
      const pr = plate[i];
      const pg = plate[i + 1];
      const pb = plate[i + 2];
      const lum = (vr + vg + vb) / 3;
      if (mode === "underlay") {
        // Near-black / sky → show plate; otherwise VP
        const t = lum < 40 ? 1 : lum < 80 ? (80 - lum) / 40 : 0;
        const u = t * s;
        out[i] = Math.round(vr * (1 - u) + pr * u);
        out[i + 1] = Math.round(vg * (1 - u) + pg * u);
        out[i + 2] = Math.round(vb * (1 - u) + pb * u);
      } else {
        // overlay
        out[i] = Math.round(vr * (1 - s) + pr * s);
        out[i + 1] = Math.round(vg * (1 - s) + pg * s);
        out[i + 2] = Math.round(vb * (1 - s) + pb * s);
      }
    }
    return out;
  }

  /** Decode an image to raw RGB24 matching width×height via FFmpeg. */
  async loadPlateRgb(
    platePath: string,
    width: number,
    height: number
  ): Promise<Buffer | null> {
    if (!platePath || !fs.existsSync(platePath)) return null;
    const ffmpeg = getFFmpegCommand();
    const tmp = `${platePath}.m24_${width}x${height}.rgb`;
    try {
      await execFileAsync(
        ffmpeg,
        [
          "-y",
          "-i",
          platePath,
          "-vf",
          `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
          "-pix_fmt",
          "rgb24",
          "-f",
          "rawvideo",
          tmp,
        ],
        { windowsHide: true, maxBuffer: 32 * 1024 * 1024 }
      );
      const buf = fs.readFileSync(tmp);
      return buf;
    } catch {
      return null;
    } finally {
      try {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    }
  }
}
