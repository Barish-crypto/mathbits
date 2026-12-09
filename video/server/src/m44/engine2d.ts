/**
 * M4.4 Phase C — 2D Motion Graphics Engine (RGBA Framebuffer Rasterizer + Deterministic SVG Exporter).
 *
 * Zero external npm dependencies, deterministic on CPU across Windows/Linux,
 * supports anti-aliased lines, thick curves with draw-on, cubic Beziers,
 * shaded areas under curves, grids/axes, arrows, circles/glows, rounded panels,
 * flowcharts, bar charts, timelines, progress bars, particles, camera pan/zoom,
 * and clean SVG 1.1 vector export.
 */
import { parseHexColor } from "./designSystem.js";
import type { M44EvaluatedNode, M44EvaluatedScene, M44Vec2 } from "./types.js";

export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export class CanvasBuffer {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    this.data = new Uint8ClampedArray(this.width * this.height * 4);
  }

  copyFrom(src: CanvasBuffer): void {
    if (src.data.length === this.data.length) {
      this.data.set(src.data);
    }
  }

  clone(): CanvasBuffer {
    const out = new CanvasBuffer(this.width, this.height);
    out.data.set(this.data);
    return out;
  }

  fillVerticalGradient(topHex: string, bottomHex: string): void {
    const top = parseHexColor(topHex);
    const bot = parseHexColor(bottomHex);
    const w = this.width;
    const h = this.height;
    const d = this.data;
    const denom = Math.max(1, h - 1);
    for (let y = 0; y < h; y++) {
      const t = y / denom;
      const r = Math.round(top.r + (bot.r - top.r) * t);
      const g = Math.round(top.g + (bot.g - top.g) * t);
      const b = Math.round(top.b + (bot.b - top.b) * t);
      const rowStart = y * w * 4;
      for (let x = 0; x < w; x++) {
        const idx = rowStart + x * 4;
        d[idx] = r;
        d[idx + 1] = g;
        d[idx + 2] = b;
        d[idx + 3] = 255;
      }
    }
  }

  blendPixel(x: number, y: number, r: number, g: number, b: number, alpha01: number): void {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return;
    if (alpha01 <= 0.002) return;
    const idx = (iy * this.width + ix) * 4;
    const d = this.data;
    if (alpha01 >= 0.998) {
      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = b;
      d[idx + 3] = 255;
      return;
    }
    const inv = 1 - alpha01;
    d[idx] = (r * alpha01 + d[idx]! * inv) | 0;
    d[idx + 1] = (g * alpha01 + d[idx + 1]! * inv) | 0;
    d[idx + 2] = (b * alpha01 + d[idx + 2]! * inv) | 0;
    d[idx + 3] = 255;
  }

  fillRect(x: number, y: number, w: number, h: number, hex: string, opacity = 1): void {
    const c = parseHexColor(hex);
    const alpha = (c.a / 255) * opacity;
    if (alpha <= 0.002) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.ceil(x + w));
    const y1 = Math.min(this.height, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        this.blendPixel(px, py, c.r, c.g, c.b, alpha);
      }
    }
  }

  fillRoundedRect(
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fillHex?: string,
    strokeHex?: string,
    strokeWidth = 2,
    opacity = 1
  ): void {
    const r = Math.min(radius, w / 2, h / 2);
    const x0 = Math.max(0, Math.floor(x - strokeWidth));
    const y0 = Math.max(0, Math.floor(y - strokeWidth));
    const x1 = Math.min(this.width - 1, Math.ceil(x + w + strokeWidth));
    const y1 = Math.min(this.height - 1, Math.ceil(y + h + strokeWidth));
    const fill = fillHex ? parseHexColor(fillHex) : null;
    const stroke = strokeHex ? parseHexColor(strokeHex) : null;
    const cx = x + w / 2;
    const cy = y + h / 2;
    const bx = w / 2 - r;
    const by = h / 2 - r;

    for (let py = y0; py <= y1; py++) {
      const dy = Math.abs(py - cy) - by;
      const qy = dy > 0 ? dy : 0;
      for (let px = x0; px <= x1; px++) {
        const dx = Math.abs(px - cx) - bx;
        const qx = dx > 0 ? dx : 0;
        const dist = Math.hypot(qx, qy) + Math.min(Math.max(dx, dy), 0) - r;
        if (fill && dist <= 0.5) {
          const cov = Math.max(0, Math.min(1, 0.5 - dist));
          this.blendPixel(px, py, fill.r, fill.g, fill.b, (fill.a / 255) * opacity * cov);
        }
        if (stroke && Math.abs(dist) <= strokeWidth * 0.5 + 0.75) {
          const edge = Math.max(0, Math.min(1, strokeWidth * 0.5 + 0.5 - Math.abs(dist)));
          this.blendPixel(px, py, stroke.r, stroke.g, stroke.b, (stroke.a / 255) * opacity * edge);
        }
      }
    }
  }

  fillCircle(cx: number, cy: number, radius: number, hex: string, opacity = 1, softGlow = false): void {
    const c = parseHexColor(hex);
    const baseAlpha = (c.a / 255) * opacity;
    if (baseAlpha <= 0.002 || radius <= 0.2) return;
    const x0 = Math.max(0, Math.floor(cx - radius - 1.5));
    const y0 = Math.max(0, Math.floor(cy - radius - 1.5));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius + 1.5));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius + 1.5));
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        const d = Math.hypot(dx, dy);
        if (softGlow) {
          if (d < radius) {
            const falloff = 1 - d / radius;
            this.blendPixel(px, py, c.r, c.g, c.b, baseAlpha * falloff * falloff);
          }
        } else if (d <= radius + 0.8) {
          const cov = Math.max(0, Math.min(1, radius + 0.5 - d));
          this.blendPixel(px, py, c.r, c.g, c.b, baseAlpha * cov);
        }
      }
    }
  }

  strokeCircle(cx: number, cy: number, radius: number, strokeWidth: number, hex: string, opacity = 1): void {
    const c = parseHexColor(hex);
    const baseAlpha = (c.a / 255) * opacity;
    if (baseAlpha <= 0.002 || radius <= 0.5) return;
    const half = Math.max(0.6, strokeWidth * 0.5);
    const x0 = Math.max(0, Math.floor(cx - radius - half - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - half - 1));
    const x1 = Math.min(this.width - 1, Math.ceil(cx + radius + half + 1));
    const y1 = Math.min(this.height - 1, Math.ceil(cy + radius + half + 1));
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        const diff = Math.abs(Math.hypot(dx, dy) - radius);
        if (diff <= half + 0.8) {
          const cov = Math.max(0, Math.min(1, half + 0.5 - diff));
          this.blendPixel(px, py, c.r, c.g, c.b, baseAlpha * cov);
        }
      }
    }
  }

  /** Anti-aliased SDF capsule segment — clean thick lines at any angle. */
  drawLine(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    thickness: number,
    hex: string,
    opacity = 1,
    dashed = false
  ): void {
    const c = parseHexColor(hex);
    const baseAlpha = (c.a / 255) * opacity;
    if (baseAlpha <= 0.002) return;
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) {
      this.fillCircle(x0, y0, thickness * 0.5, hex, opacity);
      return;
    }
    if (dashed) {
      const dashLen = Math.max(8, thickness * 3);
      const gapLen = dashLen * 0.7;
      const step = dashLen + gapLen;
      const ux = dx / len;
      const uy = dy / len;
      for (let d = 0; d < len; d += step) {
        const end = Math.min(len, d + dashLen);
        this.drawLine(x0 + ux * d, y0 + uy * d, x0 + ux * end, y0 + uy * end, thickness, hex, opacity, false);
      }
      return;
    }

    const r = Math.max(0.65, thickness * 0.5);
    const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r - 1));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(x0, x1) + r + 1));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r - 1));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(y0, y1) + r + 1));
    const invLenSq = 1 / (dx * dx + dy * dy);

    for (let py = minY; py <= maxY; py++) {
      const pay = py - y0;
      for (let px = minX; px <= maxX; px++) {
        const pax = px - x0;
        let h = (pax * dx + pay * dy) * invLenSq;
        if (h < 0) h = 0;
        else if (h > 1) h = 1;
        const dist = Math.hypot(pax - dx * h, pay - dy * h);
        if (dist <= r + 0.8) {
          const cov = Math.max(0, Math.min(1, r + 0.5 - dist));
          this.blendPixel(px, py, c.r, c.g, c.b, baseAlpha * cov);
        }
      }
    }
  }

  drawArrow(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    thickness: number,
    hex: string,
    opacity = 1,
    headSize = 14
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const hs = Math.min(headSize, len * 0.45);
    const baseX = x1 - ux * hs;
    const baseY = y1 - uy * hs;
    this.drawLine(x0, y0, baseX, baseY, thickness, hex, opacity, false);
    const perpX = -uy * hs * 0.55;
    const perpY = ux * hs * 0.55;
    this.fillTriangle(
      { x: x1, y: y1 },
      { x: baseX + perpX, y: baseY + perpY },
      { x: baseX - perpX, y: baseY - perpY },
      hex,
      opacity
    );
  }

  fillTriangle(a: M44Vec2, b: M44Vec2, c: M44Vec2, hex: string, opacity = 1): void {
    const col = parseHexColor(hex);
    const alpha = (col.a / 255) * opacity;
    if (alpha <= 0.002) return;
    const minX = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const maxX = Math.min(this.width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const minY = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const maxY = Math.min(this.height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(area) < 1e-4) return;
    const sign = area > 0 ? 1 : -1;
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const w0 = ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x)) * sign;
        const w1 = ((c.x - b.x) * (py - b.y) - (c.y - b.y) * (px - b.x)) * sign;
        const w2 = ((a.x - c.x) * (py - c.y) - (a.y - c.y) * (px - c.x)) * sign;
        if (w0 >= -0.5 && w1 >= -0.5 && w2 >= -0.5) {
          this.blendPixel(px, py, col.r, col.g, col.b, alpha);
        }
      }
    }
  }

  drawPolyline(
    points: M44Vec2[],
    thickness: number,
    hex: string,
    opacity = 1,
    drawProgress = 1,
    dashed = false
  ): void {
    if (points.length < 2 || drawProgress <= 0.001) return;
    const clamped = Math.max(0, Math.min(1, drawProgress));
    const segCount = points.length - 1;
    const totalF = segCount * clamped;
    const fullSegs = Math.floor(totalF);
    const frac = totalF - fullSegs;

    for (let i = 0; i < Math.min(fullSegs, segCount); i++) {
      const p0 = points[i]!;
      const p1 = points[i + 1]!;
      this.drawLine(p0.x, p0.y, p1.x, p1.y, thickness, hex, opacity, dashed);
    }
    if (fullSegs < segCount && frac > 0.001) {
      const p0 = points[fullSegs]!;
      const p1 = points[fullSegs + 1]!;
      this.drawLine(
        p0.x,
        p0.y,
        p0.x + (p1.x - p0.x) * frac,
        p0.y + (p1.y - p0.y) * frac,
        thickness,
        hex,
        opacity,
        dashed
      );
    }
  }

  applyVignette(intensity = 0.25): void {
    const w = this.width;
    const h = this.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);
    const d = this.data;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / maxR;
      const dy2 = dy * dy;
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / maxR;
        const dist2 = dx * dx + dy2;
        const factor = Math.max(0.4, 1 - intensity * dist2);
        const idx = row + x * 4;
        d[idx] = (d[idx]! * factor) | 0;
        d[idx + 1] = (d[idx + 1]! * factor) | 0;
        d[idx + 2] = (d[idx + 2]! * factor) | 0;
      }
    }
  }

  applyFadeMultiplier(alpha01: number): void {
    if (alpha01 >= 0.999) return;
    const a = Math.max(0, Math.min(1, alpha01));
    const d = this.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = (d[i]! * a) | 0;
      d[i + 1] = (d[i + 1]! * a) | 0;
      d[i + 2] = (d[i + 2]! * a) | 0;
    }
  }
}

export function sampleCubicBezier(
  p0: M44Vec2,
  c1: M44Vec2,
  c2: M44Vec2,
  p3: M44Vec2,
  steps = 28
): M44Vec2[] {
  const pts: M44Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p3.x;
    const y = u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p3.y;
    pts.push({ x, y });
  }
  return pts;
}

/** Map scene logical coordinates (width x height) through camera2D & renderScale into buffer pixels. */
function mapPoint(
  pt: M44Vec2,
  evaluated: M44EvaluatedScene,
  scale: number,
  applyCam: boolean
): M44Vec2 {
  if (!applyCam) {
    return { x: pt.x * scale, y: pt.y * scale };
  }
  const cx = evaluated.width * 0.5;
  const cy = evaluated.height * 0.42;
  const cam = evaluated.camera2D;
  const x = (pt.x - cx + cam.x) * cam.zoom + cx;
  const y = (pt.y - cy + cam.y) * cam.zoom + cy;
  return { x: x * scale, y: y * scale };
}

/** Deterministic pseudo-random helper for reproducible particles. */
function seededRand(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Render all 2D primitives of an evaluated M4.4 Scene onto a CanvasBuffer.
 * Nodes on layer >= 80 are treated as HUD/screen-space (unaffected by stage camera zoom).
 */
export function render2DNodesToBuffer(
  buf: CanvasBuffer,
  evaluated: M44EvaluatedScene,
  renderScale = 1
): void {
  const s = renderScale;
  const drawNode = (ev: M44EvaluatedNode): void => {
    if (!ev.effectiveVisible || ev.node.kind !== "primitive2d" || !ev.node.primitive) return;
    const p = ev.node.primitive;
    const mat = ev.material;
    const op = ev.effectiveOpacity;
    const applyCam = ev.node.layer < 80;
    const zoomScale = applyCam ? evaluated.camera2D.zoom * s : s;
    const pos = mapPoint({ x: ev.worldX, y: ev.worldY }, evaluated, s, applyCam);
    const fill = mat?.fill;
    const stroke = mat?.stroke ?? "#38bdf8";
    const sw = Math.max(1, (mat?.strokeWidth ?? 3) * zoomScale);

    switch (p.kind) {
      case "rect": {
        const w = (p.w ?? 100) * ev.worldScaleX * zoomScale;
        const h = (p.h ?? 60) * ev.worldScaleY * zoomScale;
        if (fill) buf.fillRect(pos.x, pos.y, w, h, fill, op);
        break;
      }
      case "rounded_rect":
      case "panel":
      case "flowchart_node": {
        const w = (p.w ?? 200) * ev.worldScaleX * zoomScale;
        const h = (p.h ?? 80) * ev.worldScaleY * zoomScale;
        const cr = (p.cornerRadius ?? 14) * zoomScale;
        buf.fillRoundedRect(
          pos.x,
          pos.y,
          w,
          h,
          cr,
          fill ?? "#0f172a",
          ev.highlight > 0.2 ? "#facc15" : mat?.stroke ?? "#38bdf8",
          sw,
          op
        );
        break;
      }
      case "circle": {
        const r = (p.radius ?? 16) * ev.worldScaleX * zoomScale;
        if (mat?.glowColor) {
          buf.fillCircle(pos.x, pos.y, r * (1.8 + ev.highlight * 0.7), mat.glowColor, op * 0.42, true);
        }
        if (fill) buf.fillCircle(pos.x, pos.y, r, fill, op, false);
        if (mat?.stroke) buf.strokeCircle(pos.x, pos.y, r, sw, mat.stroke, op);
        break;
      }
      case "ellipse": {
        const rx = (p.rx ?? 40) * ev.worldScaleX * zoomScale;
        const ry = (p.ry ?? 24) * ev.worldScaleY * zoomScale;
        const pts: M44Vec2[] = [];
        for (let i = 0; i <= 36; i++) {
          const a = (i / 36) * Math.PI * 2;
          pts.push({ x: pos.x + Math.cos(a) * rx, y: pos.y + Math.sin(a) * ry });
        }
        buf.drawPolyline(pts, sw, stroke, op, ev.drawProgress, Boolean(p.dashed));
        break;
      }
      case "line": {
        const p2 = mapPoint({ x: p.x2 ?? ev.worldX + 80, y: p.y2 ?? ev.worldY }, evaluated, s, applyCam);
        buf.drawLine(pos.x, pos.y, p2.x, p2.y, sw, stroke, op, Boolean(p.dashed));
        break;
      }
      case "arrow": {
        const p2 = mapPoint({ x: p.x2 ?? ev.worldX + 80, y: p.y2 ?? ev.worldY }, evaluated, s, applyCam);
        const ex = pos.x + (p2.x - pos.x) * ev.drawProgress;
        const ey = pos.y + (p2.y - pos.y) * ev.drawProgress;
        buf.drawArrow(pos.x, pos.y, ex, ey, sw, stroke, op, (p.arrowHeadSize ?? 16) * zoomScale);
        break;
      }
      case "polyline":
      case "curve": {
        const pts = (p.points ?? []).map((pt) => mapPoint(pt, evaluated, s, applyCam));
        if (mat?.glowColor && pts.length >= 2) {
          buf.drawPolyline(pts, sw * 2.4, mat.glowColor, op * 0.25, ev.drawProgress, false);
        }
        buf.drawPolyline(pts, sw, stroke, op, ev.drawProgress, Boolean(p.dashed));
        break;
      }
      case "bezier": {
        if (p.bezierPoints) {
          const [b0, b1, b2, b3] = p.bezierPoints;
          const pts = sampleCubicBezier(b0, b1, b2, b3, 32).map((pt) => mapPoint(pt, evaluated, s, applyCam));
          buf.drawPolyline(pts, sw, stroke, op, ev.drawProgress, Boolean(p.dashed));
        }
        break;
      }
      case "area_fill": {
        const pts = (p.points ?? []).map((pt) => mapPoint(pt, evaluated, s, applyCam));
        const baseY = mapPoint({ x: 0, y: p.baselineY ?? evaluated.height * 0.5 }, evaluated, s, applyCam).y;
        const maxIdx = Math.max(1, Math.floor((pts.length - 1) * ev.drawProgress));
        for (let i = 0; i < maxIdx; i++) {
          const a = pts[i]!;
          const b = pts[i + 1]!;
          buf.fillTriangle(a, b, { x: b.x, y: baseY }, fill ?? "#38bdf8", op * 0.28);
          buf.fillTriangle(a, { x: b.x, y: baseY }, { x: a.x, y: baseY }, fill ?? "#38bdf8", op * 0.28);
        }
        break;
      }
      case "grid":
      case "axes": {
        const gb = p.gridBounds;
        if (!gb) break;
        const left = gb.originPx.x + gb.xMin * gb.scaleX;
        const right = gb.originPx.x + gb.xMax * gb.scaleX;
        const top = gb.originPx.y - gb.yMax * gb.scaleY;
        const bottom = gb.originPx.y - gb.yMin * gb.scaleY;

        if (p.kind === "grid") {
          for (let gx = Math.ceil(gb.xMin / gb.stepX) * gb.stepX; gx <= gb.xMax; gx += gb.stepX) {
            const sx = gb.originPx.x + gx * gb.scaleX;
            const a = mapPoint({ x: sx, y: top }, evaluated, s, applyCam);
            const b = mapPoint({ x: sx, y: bottom }, evaluated, s, applyCam);
            buf.drawLine(a.x, a.y, b.x, b.y, Math.max(1, 1.2 * zoomScale), stroke, op * 0.65);
          }
          for (let gy = Math.ceil(gb.yMin / gb.stepY) * gb.stepY; gy <= gb.yMax; gy += gb.stepY) {
            const sy = gb.originPx.y - gy * gb.scaleY;
            const a = mapPoint({ x: left, y: sy }, evaluated, s, applyCam);
            const b = mapPoint({ x: right, y: sy }, evaluated, s, applyCam);
            buf.drawLine(a.x, a.y, b.x, b.y, Math.max(1, 1.2 * zoomScale), stroke, op * 0.65);
          }
        } else {
          // X and Y axes with arrows & tick marks
          const ax0 = mapPoint({ x: left, y: gb.originPx.y }, evaluated, s, applyCam);
          const ax1 = mapPoint({ x: right, y: gb.originPx.y }, evaluated, s, applyCam);
          const ay0 = mapPoint({ x: gb.originPx.x, y: bottom }, evaluated, s, applyCam);
          const ay1 = mapPoint({ x: gb.originPx.x, y: top }, evaluated, s, applyCam);
          buf.drawArrow(ax0.x, ax0.y, ax1.x, ax1.y, Math.max(1.5, 2.5 * zoomScale), stroke, op, 14 * zoomScale);
          buf.drawArrow(ay0.x, ay0.y, ay1.x, ay1.y, Math.max(1.5, 2.5 * zoomScale), stroke, op, 14 * zoomScale);
          for (let gx = Math.ceil(gb.xMin); gx <= gb.xMax; gx += gb.stepX) {
            if (Math.abs(gx) < 1e-6) continue;
            const t0 = mapPoint({ x: gb.originPx.x + gx * gb.scaleX, y: gb.originPx.y - 6 }, evaluated, s, applyCam);
            const t1 = mapPoint({ x: gb.originPx.x + gx * gb.scaleX, y: gb.originPx.y + 6 }, evaluated, s, applyCam);
            buf.drawLine(t0.x, t0.y, t1.x, t1.y, Math.max(1, 2 * zoomScale), stroke, op);
          }
          for (let gy = Math.ceil(gb.yMin); gy <= gb.yMax; gy += gb.stepY) {
            if (Math.abs(gy) < 1e-6) continue;
            const t0 = mapPoint({ x: gb.originPx.x - 6, y: gb.originPx.y - gy * gb.scaleY }, evaluated, s, applyCam);
            const t1 = mapPoint({ x: gb.originPx.x + 6, y: gb.originPx.y - gy * gb.scaleY }, evaluated, s, applyCam);
            buf.drawLine(t0.x, t0.y, t1.x, t1.y, Math.max(1, 2 * zoomScale), stroke, op);
          }
        }
        break;
      }
      case "progress_bar":
      case "timeline_bar": {
        const w = (p.w ?? 800) * zoomScale;
        const h = (p.h ?? 10) * zoomScale;
        const prog = Math.max(0, Math.min(1, p.progress ?? ev.drawProgress));
        buf.fillRoundedRect(pos.x, pos.y, w, h, h * 0.5, "#1e293b", undefined, 0, op * 0.9);
        if (prog > 0.005) {
          buf.fillRoundedRect(pos.x, pos.y, Math.max(h, w * prog), h, h * 0.5, fill ?? "#38bdf8", undefined, 0, op);
        }
        break;
      }
      case "bar_chart": {
        const bars = p.bars ?? [];
        const totalW = (p.w ?? 600) * zoomScale;
        const totalH = (p.h ?? 180) * zoomScale;
        if (!bars.length) break;
        const gap = 14 * zoomScale;
        const bw = (totalW - gap * (bars.length - 1)) / bars.length;
        for (let i = 0; i < bars.length; i++) {
          const bar = bars[i]!;
          const frac = Math.max(0, Math.min(1, bar.value / Math.max(1e-6, bar.maxValue))) * ev.drawProgress;
          const bh = totalH * frac;
          const bx = pos.x + i * (bw + gap);
          const by = pos.y + totalH - bh;
          buf.fillRoundedRect(bx, by, bw, Math.max(4, bh), 8 * zoomScale, bar.color, "#f8fafc", 1.2 * zoomScale, op);
        }
        break;
      }
      case "particle_emitter": {
        const count = Math.min(48, p.particleCount ?? 18);
        const seed = p.particleSeed ?? 1;
        const spread = (p.particleSpread ?? 180) * zoomScale;
        const t = evaluated.tSec;
        for (let i = 0; i < count; i++) {
          const rx = seededRand(seed + i * 3.1) - 0.5;
          const ry = seededRand(seed + i * 7.3) - 0.5;
          const speed = 0.4 + seededRand(seed + i * 11.7) * 0.8;
          const px = pos.x + rx * spread + Math.sin(t * speed + i) * 18 * zoomScale;
          const py = pos.y + ry * spread + Math.cos(t * speed * 0.8 + i) * 14 * zoomScale;
          const rad = (2 + seededRand(seed + i * 5.9) * 3.5) * zoomScale;
          buf.fillCircle(px, py, rad * 2.2, mat?.glowColor ?? stroke, op * 0.2, true);
          buf.fillCircle(px, py, rad, fill ?? stroke, op * 0.75, false);
        }
        break;
      }
      case "icon": {
        const r = (p.radius ?? 20) * zoomScale;
        buf.strokeCircle(pos.x, pos.y, r, 2.5 * zoomScale, stroke, op);
        buf.fillCircle(pos.x, pos.y, r * 0.35, fill ?? stroke, op, false);
        break;
      }
      case "label":
      case "equation":
        // Drawn crisply via SVG export & TrueType FFmpeg drawtext overlay; optional subtle pill backdrop if fill specified
        if (fill && p.w && p.h) {
          buf.fillRoundedRect(
            pos.x,
            pos.y,
            p.w * zoomScale,
            p.h * zoomScale,
            (p.cornerRadius ?? 10) * zoomScale,
            fill,
            mat?.stroke,
            1.5 * zoomScale,
            op * 0.9
          );
        }
        break;
    }
  };

  for (const ev of evaluated.nodes) {
    drawNode(ev);
  }
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Deterministic SVG 1.1 vector export for any evaluated M4.4 scene frame.
 */
export function renderSceneToSvg(evaluated: M44EvaluatedScene): string {
  const { width, height, backgroundTop, backgroundBottom, camera2D } = evaluated;
  const cx = width * 0.5;
  const cy = height * 0.42;
  const camTransform = `translate(${cx.toFixed(2)},${cy.toFixed(2)}) scale(${camera2D.zoom.toFixed(4)}) translate(${(camera2D.x - cx).toFixed(2)},${(camera2D.y - cy).toFixed(2)})`;

  const stageElems: string[] = [];
  const hudElems: string[] = [];

  for (const ev of evaluated.nodes) {
    if (!ev.effectiveVisible || ev.node.kind !== "primitive2d" || !ev.node.primitive) continue;
    const p = ev.node.primitive;
    const mat = ev.material;
    const fill = mat?.fill ?? "none";
    const stroke = mat?.stroke ?? "none";
    const sw = mat?.strokeWidth ?? 2;
    const op = ev.effectiveOpacity.toFixed(3);
    const target = ev.node.layer >= 80 ? hudElems : stageElems;

    switch (p.kind) {
      case "rect":
      case "rounded_rect":
      case "panel":
      case "flowchart_node":
        target.push(
          `<rect id="${escapeXml(ev.node.id)}" x="${ev.worldX.toFixed(1)}" y="${ev.worldY.toFixed(1)}" width="${(p.w ?? 100).toFixed(1)}" height="${(p.h ?? 60).toFixed(1)}" rx="${(p.cornerRadius ?? 0).toFixed(1)}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${op}"/>`
        );
        break;
      case "circle":
        target.push(
          `<circle id="${escapeXml(ev.node.id)}" cx="${ev.worldX.toFixed(1)}" cy="${ev.worldY.toFixed(1)}" r="${(p.radius ?? 12).toFixed(1)}" fill="${escapeXml(fill)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${op}"/>`
        );
        break;
      case "line":
      case "arrow":
        target.push(
          `<line id="${escapeXml(ev.node.id)}" x1="${ev.worldX.toFixed(1)}" y1="${ev.worldY.toFixed(1)}" x2="${(p.x2 ?? ev.worldX).toFixed(1)}" y2="${(p.y2 ?? ev.worldY).toFixed(1)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}"${p.dashed ? ' stroke-dasharray="10 6"' : ""}${p.kind === "arrow" ? ' marker-end="url(#m44-arrow)"' : ""} opacity="${op}"/>`
        );
        break;
      case "polyline":
      case "curve":
      case "area_fill": {
        const pts = (p.points ?? []).slice(0, Math.max(2, Math.ceil((p.points?.length ?? 0) * ev.drawProgress)));
        if (pts.length >= 2) {
          const d = pts.map((pt, idx) => `${idx === 0 ? "M" : "L"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ");
          target.push(
            `<path id="${escapeXml(ev.node.id)}" d="${d}" fill="${p.kind === "area_fill" ? escapeXml(fill) : "none"}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`
          );
        }
        break;
      }
      case "bezier": {
        if (p.bezierPoints) {
          const [b0, b1, b2, b3] = p.bezierPoints;
          target.push(
            `<path id="${escapeXml(ev.node.id)}" d="M${b0.x.toFixed(1)},${b0.y.toFixed(1)} C${b1.x.toFixed(1)},${b1.y.toFixed(1)} ${b2.x.toFixed(1)},${b2.y.toFixed(1)} ${b3.x.toFixed(1)},${b3.y.toFixed(1)}" fill="none" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${op}"/>`
          );
        }
        break;
      }
      case "grid":
      case "axes": {
        const gb = p.gridBounds;
        if (gb) {
          const left = gb.originPx.x + gb.xMin * gb.scaleX;
          const right = gb.originPx.x + gb.xMax * gb.scaleX;
          const top = gb.originPx.y - gb.yMax * gb.scaleY;
          const bottom = gb.originPx.y - gb.yMin * gb.scaleY;
          if (p.kind === "axes") {
            target.push(
              `<g id="${escapeXml(ev.node.id)}" stroke="${escapeXml(stroke)}" stroke-width="${sw}" opacity="${op}"><line x1="${left.toFixed(1)}" y1="${gb.originPx.y.toFixed(1)}" x2="${right.toFixed(1)}" y2="${gb.originPx.y.toFixed(1)}"/><line x1="${gb.originPx.x.toFixed(1)}" y1="${bottom.toFixed(1)}" x2="${gb.originPx.x.toFixed(1)}" y2="${top.toFixed(1)}"/></g>`
            );
          } else {
            const lines: string[] = [];
            for (let gx = Math.ceil(gb.xMin / gb.stepX) * gb.stepX; gx <= gb.xMax; gx += gb.stepX) {
              const sx = gb.originPx.x + gx * gb.scaleX;
              lines.push(`<line x1="${sx.toFixed(1)}" y1="${top.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${bottom.toFixed(1)}"/>`);
            }
            for (let gy = Math.ceil(gb.yMin / gb.stepY) * gb.stepY; gy <= gb.yMax; gy += gb.stepY) {
              const sy = gb.originPx.y - gy * gb.scaleY;
              lines.push(`<line x1="${left.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${right.toFixed(1)}" y2="${sy.toFixed(1)}"/>`);
            }
            target.push(`<g id="${escapeXml(ev.node.id)}" stroke="${escapeXml(stroke)}" stroke-width="1" opacity="${op}">${lines.join("")}</g>`);
          }
        }
        break;
      }
      case "label":
      case "equation":
        if (p.text) {
          const anchor = p.align === "center" ? "middle" : p.align === "right" ? "end" : "start";
          target.push(
            `<text id="${escapeXml(ev.node.id)}" x="${ev.worldX.toFixed(1)}" y="${ev.worldY.toFixed(1)}" fill="${escapeXml(mat?.stroke ?? "#f8fafc")}" font-family="Segoe UI, Arial, sans-serif" font-size="${p.fontSize ?? 28}" font-weight="${p.fontWeight === "bold" ? "700" : "500"}" text-anchor="${anchor}" opacity="${op}">${escapeXml(p.text)}</text>`
          );
        }
        break;
      case "progress_bar":
      case "timeline_bar": {
        const w = p.w ?? 800;
        const h = p.h ?? 10;
        const prog = Math.max(0, Math.min(1, p.progress ?? ev.drawProgress));
        target.push(
          `<g id="${escapeXml(ev.node.id)}" opacity="${op}"><rect x="${ev.worldX.toFixed(1)}" y="${ev.worldY.toFixed(1)}" width="${w}" height="${h}" rx="${(h / 2).toFixed(1)}" fill="#1e293b"/><rect x="${ev.worldX.toFixed(1)}" y="${ev.worldY.toFixed(1)}" width="${(w * prog).toFixed(1)}" height="${h}" rx="${(h / 2).toFixed(1)}" fill="${escapeXml(fill === "none" ? "#38bdf8" : fill)}"/></g>`
        );
        break;
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs>`,
    `<linearGradient id="m44-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${escapeXml(backgroundTop)}"/><stop offset="100%" stop-color="${escapeXml(backgroundBottom)}"/></linearGradient>`,
    `<marker id="m44-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke"/></marker>`,
    `</defs>`,
    `<rect width="${width}" height="${height}" fill="url(#m44-bg)"/>`,
    `<g id="m44-stage" transform="${camTransform}">`,
    ...stageElems,
    `</g>`,
    `<g id="m44-hud">`,
    ...hudElems,
    `</g>`,
    `</svg>`,
  ].join("\n");
}
