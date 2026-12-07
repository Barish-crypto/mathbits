/**
 * 64-bit difference hash (dHash) via FFmpeg — shared by asset dedup and final-MP4 QA.
 * Grey 9×8 downscale; bit = left pixel brighter than right neighbour.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import { getFFmpegCommand } from "../utils/platform.js";
import { currentProcessScope } from "../utils/trackedExec.js";
import { registerChild } from "../utils/childProcessRegistry.js";

/** 72 grey bytes (9 wide × 8 tall) → 16-char hex. */
export function dHashFromGray9x8(buf: Buffer | Uint8Array): string | null {
  if (!buf || buf.length < 72) return null;
  let hex = "";
  for (let row = 0; row < 8; row++) {
    let byte = 0;
    for (let col = 0; col < 8; col++) {
      const left = buf[row * 9 + col]!;
      const right = buf[row * 9 + col + 1]!;
      byte = (byte << 1) | (left > right ? 1 : 0);
    }
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

const POPCOUNT = Array.from({ length: 256 }, (_, i) => {
  let c = 0;
  for (let v = i; v; v >>= 1) c += v & 1;
  return c;
});

/** Bit distance between two equal-length hex hashes; 64 when either is invalid. */
export function hammingHex(a: string, b: string): number {
  if (!a || !b || a.length !== b.length || a.length % 2 !== 0) return 64;
  let d = 0;
  for (let i = 0; i < a.length; i += 2) {
    const x = parseInt(a.slice(i, i + 2), 16);
    const y = parseInt(b.slice(i, i + 2), 16);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 64;
    d += POPCOUNT[x ^ y]!;
  }
  return d;
}

/** Binary stdout (trackedExecFile decodes UTF-8, which corrupts raw pixels). */
function grayBytes(args: string[]): Promise<Buffer | null> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(getFFmpegCommand(), args, { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      resolve(null);
      return;
    }
    const scope = currentProcessScope();
    if (scope) registerChild(scope, child);
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
      resolve(null);
    }, 30_000);
    child.stdout?.on("data", (c: Buffer) => chunks.push(c));
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve(code === 0 ? Buffer.concat(chunks) : null);
    });
  });
}

const HASH_VF = "scale=9:8:flags=area,format=gray";

/** dHash of a still image file. */
export async function computeImageDHash(imagePath: string): Promise<string | null> {
  if (!imagePath || !fs.existsSync(imagePath)) return null;
  const buf = await grayBytes([
    "-v", "error", "-i", imagePath, "-frames:v", "1", "-vf", HASH_VF, "-f", "rawvideo", "-pix_fmt", "gray", "-",
  ]);
  return buf ? dHashFromGray9x8(buf) : null;
}

/** dHash of the video frame nearest to timeSec. */
export async function computeVideoFrameDHash(videoPath: string, timeSec: number): Promise<string | null> {
  if (!videoPath || !fs.existsSync(videoPath)) return null;
  const t = Number.isFinite(timeSec) && timeSec > 0 ? timeSec : 0;
  const buf = await grayBytes([
    "-v", "error", "-ss", t.toFixed(3), "-i", videoPath, "-frames:v", "1", "-vf", HASH_VF, "-f", "rawvideo", "-pix_fmt", "gray", "-",
  ]);
  return buf ? dHashFromGray9x8(buf) : null;
}
