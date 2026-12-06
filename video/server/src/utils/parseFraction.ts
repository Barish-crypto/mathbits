/** Parse ffprobe rate fractions; NaN/∞/÷0 → 0 (never leak non-finite fps). */
export function parseFraction(str: string): number {
  if (!str) return 0;
  const parts = str.split("/");
  if (parts.length === 1) {
    const n = Number(parts[0]);
    return Number.isFinite(n) ? n : 0;
  }
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return 0;
    const q = num / den;
    return Number.isFinite(q) ? q : 0;
  }
  return 0;
}
