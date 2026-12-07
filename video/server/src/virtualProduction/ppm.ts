/**
 * Tiny PPM P6 writer — no native deps; FFmpeg reads these as frames.
 */
import fs from "node:fs";

/** Positive integer geometry — NaN/≤0 → fallback (never emit "NaN" PPM headers). */
export function clampPpmDim(raw: unknown, fallback: number): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? Math.floor(fallback)
      : 1;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fb;
}

export function writePpmFile(
  filePath: string,
  width: number,
  height: number,
  rgb: Buffer
): void {
  const w = clampPpmDim(width, 1);
  const h = clampPpmDim(height, 1);
  const expected = w * h * 3;
  if (rgb.length < expected) {
    throw new Error(`PPM buffer short: ${rgb.length} < ${expected}`);
  }
  const header = Buffer.from(`P6\n${w} ${h}\n255\n`, "ascii");
  fs.writeFileSync(filePath, Buffer.concat([header, rgb.subarray(0, expected)]));
}

export function allocRgb(width: number, height: number): Buffer {
  const w = clampPpmDim(width, 1);
  const h = clampPpmDim(height, 1);
  return Buffer.alloc(w * h * 3);
}

export function fillRgb(buf: Buffer, r: number, g: number, b: number): void {
  const rr = typeof r === "number" && Number.isFinite(r) ? Math.max(0, Math.min(255, r)) : 0;
  const gg = typeof g === "number" && Number.isFinite(g) ? Math.max(0, Math.min(255, g)) : 0;
  const bb = typeof b === "number" && Number.isFinite(b) ? Math.max(0, Math.min(255, b)) : 0;
  for (let i = 0; i < buf.length; i += 3) {
    buf[i] = rr;
    buf[i + 1] = gg;
    buf[i + 2] = bb;
  }
}

export function setPixel(
  buf: Buffer,
  width: number,
  x: number,
  y: number,
  r: number,
  g: number,
  b: number
): void {
  const w = clampPpmDim(width, 0);
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= w) return;
  const i = (Math.floor(y) * w + Math.floor(x)) * 3;
  if (i + 2 >= buf.length) return;
  buf[i] = typeof r === "number" && Number.isFinite(r) ? Math.max(0, Math.min(255, r)) : 0;
  buf[i + 1] = typeof g === "number" && Number.isFinite(g) ? Math.max(0, Math.min(255, g)) : 0;
  buf[i + 2] = typeof b === "number" && Number.isFinite(b) ? Math.max(0, Math.min(255, b)) : 0;
}
