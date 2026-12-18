/** Probe duration for mid-window math — Infinity/`|| 1` must not survive. */
export function finiteProbeDurationSec(raw: unknown, fallback = 1): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 1;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : fb;
}
