/** SRT timestamp — non-finite/negative → 00:00:00,000 (never emit NaN:NaN:NaN). */
export function formatSrtTimestamp(sec: number): string {
  const t = typeof sec === "number" && Number.isFinite(sec) && sec >= 0 ? sec : 0;
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}
