/** Shared 2D plane mapping for educational boards (1080×1920 default). */

export interface PlaneSpec {
  originX: number;
  originY: number;
  scaleX: number; // px per unit
  scaleY: number; // px per unit (positive up in math → subtract in screen)
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export function defaultMathPlane(w = 1080, h = 1920): PlaneSpec {
  const marginX = Math.floor(w * 0.1);
  const marginTop = Math.floor(h * 0.18);
  const marginBottom = Math.floor(h * 0.42);
  const plotW = w - marginX * 2;
  const plotH = h - marginTop - marginBottom;
  const xMin = -4;
  const xMax = 4;
  const yMin = -6;
  const yMax = 6;
  return {
    originX: marginX + plotW * ((0 - xMin) / (xMax - xMin)),
    originY: marginTop + plotH * (1 - (0 - yMin) / (yMax - yMin)),
    scaleX: plotW / (xMax - xMin),
    scaleY: plotH / (yMax - yMin),
    xMin,
    xMax,
    yMin,
    yMax,
  };
}

export function toScreen(plane: PlaneSpec, x: number, y: number): { x: number; y: number } {
  return {
    x: plane.originX + x * plane.scaleX,
    y: plane.originY - y * plane.scaleY,
  };
}

export function sampleFunction(
  fn: (x: number) => number,
  x0: number,
  x1: number,
  n: number,
  plane: PlaneSpec
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const y = fn(x);
    if (!Number.isFinite(y)) continue;
    if (y < plane.yMin - 1 || y > plane.yMax + 1) continue;
    pts.push(toScreen(plane, x, y));
  }
  return pts;
}
