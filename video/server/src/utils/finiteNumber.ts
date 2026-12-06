/** Coerce unknown JSON body numbers; NaN/empty → fallback (VS + API safety). */
export function finiteOr(raw: unknown, fallback: number): number {
  if (raw == null || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}
