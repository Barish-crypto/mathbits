/** Shared video_jobs status sets for stats / reconcile / UX alignment. */

/** Statuses that count toward Dashboard "In Progress". */
export const VIDEO_JOB_IN_PROGRESS_STATUSES = [
  "queued",
  "processing",
  "running",
  "in_progress",
  "researching",
  "scripting",
  "generating_assets",
  "generating_video",
  "generating_voice",
  "storyboarding",
  "editing",
  "qa",
  "metadata",
  "publishing",
  "rendering",
] as const;

export function videoJobInProgressSqlList(): string {
  return VIDEO_JOB_IN_PROGRESS_STATUSES.map((s) => `'${s}'`).join(",");
}

export function isVideoJobInProgress(status: string): boolean {
  return (VIDEO_JOB_IN_PROGRESS_STATUSES as readonly string[]).includes(
    String(status || "").toLowerCase()
  );
}
