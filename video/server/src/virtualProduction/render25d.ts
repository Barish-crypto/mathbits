/**
 * Module E — 2.5D parallax layer renderer → RGB frames.
 */
import fs from "node:fs";
import path from "node:path";
import type { CameraPlan, TimelineFrame, VirtualWorld } from "./types.js";
import { allocRgb, fillRgb, setPixel, writePpmFile } from "./ppm.js";

function drawRoundedRect(
  buf: Buffer,
  w: number,
  h: number,
  cx: number,
  cy: number,
  rw: number,
  rh: number,
  color: [number, number, number],
  alpha = 1
): void {
  const x0 = Math.floor(cx - rw / 2);
  const x1 = Math.ceil(cx + rw / 2);
  const y0 = Math.floor(cy - rh / 2);
  const y1 = Math.ceil(cy + rh / 2);
  for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
    for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
      const nx = (x - cx) / (rw / 2);
      const ny = (y - cy) / (rh / 2);
      if (nx * nx + ny * ny * 0.65 > 1.15) continue;
      const i = (y * w + x) * 3;
      const a = alpha;
      buf[i] = Math.round(buf[i] * (1 - a) + color[0] * a);
      buf[i + 1] = Math.round(buf[i + 1] * (1 - a) + color[1] * a);
      buf[i + 2] = Math.round(buf[i + 2] * (1 - a) + color[2] * a);
    }
  }
}

function drawVignette(buf: Buffer, w: number, h: number): void {
  const cx = w / 2;
  const cy = h / 2;
  const maxR = Math.sqrt(cx * cx + cy * cy);
  if (!(Number.isFinite(maxR) && maxR > 0)) return;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxR;
      if (d < 0.55) continue;
      const dark = Math.min(0.55, (d - 0.55) * 1.2);
      const i = (y * w + x) * 3;
      buf[i] = Math.round(buf[i] * (1 - dark));
      buf[i + 1] = Math.round(buf[i + 1] * (1 - dark));
      buf[i + 2] = Math.round(buf[i + 2] * (1 - dark));
    }
  }
}

export function render25dFrame(
  world: VirtualWorld,
  frame: TimelineFrame,
  width: number,
  height: number
): Buffer {
  const buf = allocRgb(width, height);
  fillRgb(buf, world.ambient[0], world.ambient[1], world.ambient[2]);

  const cam = frame.camera;
  const sorted = [...world.layers].sort((a, b) => b.z - a.z);

  for (const layer of sorted) {
    const parallax = 1 / Math.max(0.4, layer.z);
    const ox = cam.position.x * 40 * parallax;
    const oy = -cam.position.y * 18 * parallax + (4 - layer.z) * 12;
    const scale = 1 + (4.5 - cam.position.z) * 0.08 * parallax;
    const cx = width / 2 + ox;
    const cy = height / 2 + oy;

    if (layer.role === "bg") {
      drawRoundedRect(buf, width, height, cx, cy, width * 1.2 * scale, height * 1.1 * scale, layer.color, 1);
      // horizon band
      const hy = Math.floor(cy + height * 0.08);
      for (let y = Math.max(0, hy); y < Math.min(height, hy + 8); y++) {
        for (let x = 0; x < width; x++) {
          setPixel(buf, width, x, y, Math.min(255, layer.color[0] + 30), layer.color[1] + 20, layer.color[2] + 10);
        }
      }
    } else if (layer.role === "mid") {
      drawRoundedRect(
        buf,
        width,
        height,
        cx - width * 0.15,
        cy + height * 0.05,
        width * 0.55 * scale,
        height * 0.35 * scale,
        layer.color,
        0.85
      );
      drawRoundedRect(
        buf,
        width,
        height,
        cx + width * 0.2,
        cy + height * 0.1,
        width * 0.4 * scale,
        height * 0.28 * scale,
        [layer.color[0] - 15, layer.color[1] - 10, layer.color[2] - 5] as [number, number, number],
        0.7
      );
    } else if (layer.role === "fg") {
      drawRoundedRect(
        buf,
        width,
        height,
        cx,
        cy + height * 0.28,
        width * 0.95 * scale,
        height * 0.22 * scale,
        layer.color,
        0.55
      );
    } else if (layer.role === "subject") {
      drawRoundedRect(
        buf,
        width,
        height,
        cx,
        cy - height * 0.02,
        width * 0.28 * scale,
        height * 0.38 * scale,
        layer.color,
        0.95
      );
      // highlight
      drawRoundedRect(
        buf,
        width,
        height,
        cx - width * 0.04,
        cy - height * 0.08,
        width * 0.08 * scale,
        height * 0.12 * scale,
        [255, 240, 200],
        0.35
      );
    }
  }

  drawVignette(buf, width, height);
  // shot id watermark pixels (tiny corner mark — not text overlay dependency)
  const mark = (frame.index * 17) % 40;
  for (let i = 0; i < 6; i++) {
    setPixel(buf, width, 8 + i, 8, 200, 200, 220);
    setPixel(buf, width, 8, 8 + i, 200, 200, 220 + mark);
  }
  return buf;
}

export async function render25dSequence(
  world: VirtualWorld,
  plan: CameraPlan,
  frames: TimelineFrame[],
  framesDir: string,
  onProgress?: (pct: number) => void
): Promise<string[]> {
  fs.mkdirSync(framesDir, { recursive: true });
  const paths: string[] = [];
  for (let i = 0; i < frames.length; i++) {
    const rgb = render25dFrame(world, frames[i], plan.width, plan.height);
    const fp = path.join(framesDir, `frame_${String(i).padStart(6, "0")}.ppm`);
    writePpmFile(fp, plan.width, plan.height, rgb);
    paths.push(fp);
    if (i % 8 === 0 || i === frames.length - 1) {
      const denom = frames.length > 0 ? frames.length : 1;
      const pct = Math.round(((i + 1) / denom) * 100);
      onProgress?.(Number.isFinite(pct) ? pct : 0);
    }
  }
  return paths;
}
