/** Coerce unknown JSON body numbers; NaN/empty → fallback (VS + API safety). */
export function finiteOr(raw: unknown, fallback: number): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) ? fallback : 0;
  if (raw == null || raw === "") return fb;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fb;
}

/** Positive integer env/body coerce — NaN/≤0 → fallback (fail-closed caps & budgets). */
export function positiveIntOr(raw: unknown, fallback: number): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? Math.floor(fallback)
      : 1;
  const n = finiteOr(raw, fb);
  if (!Number.isFinite(n) || n <= 0) return fb;
  return Math.floor(n);
}

/** Non-negative integer — NaN or negative → fallback (thresholds that allow 0). */
export function nonNegativeIntOr(raw: unknown, fallback: number): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback >= 0
      ? Math.floor(fallback)
      : 0;
  const n = finiteOr(raw, fb);
  if (!Number.isFinite(n) || n < 0) return fb;
  return Math.floor(n);
}

/** ffprobe-style duration — NaN/≤0 → 0 (never treat as present). */
export function parsePositiveDurationSec(raw: unknown): number {
  const n = typeof raw === "number" ? raw : parseFloat(String(raw ?? ""));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
