/** Pure helpers for Jobs list async / in-flight UX. */

const IN_FLIGHT = new Set([
  "processing",
  "researching",
  "scripting",
  "storyboarding",
  "generating_assets",
  "generating_video",
  "generating_voice",
  "editing",
  "qa",
  "metadata",
  "publishing",
]);

export function isJobInFlight(status: string): boolean {
  return IN_FLIGHT.has(String(status || "").toLowerCase());
}

export function countInFlightJobs(jobs: Array<{ status: string }>): number {
  return jobs.filter((j) => isJobInFlight(j.status)).length;
}

/** Poll faster while anything is still producing. */
export function jobsPollIntervalMs(inFlightCount: number): number {
  return inFlightCount > 0 ? 2500 : 8000;
}

export function inFlightBannerText(count: number): string {
  if (count <= 0) return "";
  return `${count} job${count === 1 ? "" : "s"} đang chạy nền (async FreeLLM) — auto-refresh nhanh hơn.`;
}
