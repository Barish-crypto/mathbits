export function parseFraction(str: string): number {
  if (!str) return 0;
  const parts = str.split("/");
  if (parts.length === 1) {
    return Number(parts[0]) || 0;
  }
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den === 0) return 0;
    return num / den;
  }
  return 0;
}
