/** Pure Analytics number formatting — never invent NaN/Infinity labels. */

export function formatAnalyticsCount(num: number): string {
  if (typeof num !== "number" || !Number.isFinite(num)) return "—";
  const n = Math.max(0, num);
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1) + "K";
  return String(Math.round(n));
}
