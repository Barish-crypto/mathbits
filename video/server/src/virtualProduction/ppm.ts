/**
 * Tiny PPM P6 writer — no native deps; FFmpeg reads these as frames.
 */
import fs from "node:fs";

export function writePpmFile(
  filePath: string,
  width: number,
  height: number,
  rgb: Buffer
): void {
  const expected = width * height * 3;
  if (rgb.length < expected) {
    throw new Error(`PPM buffer short: ${rgb.length} < ${expected}`);
  }
  const header = Buffer.from(`P6\n${width} ${height}\n255\n`, "ascii");
  fs.writeFileSync(filePath, Buffer.concat([header, rgb.subarray(0, expected)]));
}

export function allocRgb(width: number, height: number): Buffer {
  return Buffer.alloc(width * height * 3);
}

export function fillRgb(buf: Buffer, r: number, g: number, b: number): void {
  for (let i = 0; i < buf.length; i += 3) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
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
  if (x < 0 || y < 0 || x >= width) return;
  const i = (y * width + x) * 3;
  if (i + 2 >= buf.length) return;
  buf[i] = r;
  buf[i + 1] = g;
  buf[i + 2] = b;
}
