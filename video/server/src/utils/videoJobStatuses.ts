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

export const VIDEO_JOB_COMPLETED_STATUSES = ["completed", "published", "done"] as const;

export const VIDEO_JOB_FAILED_STATUSES = [
  "failed",
  "error",
  "cancelled",
  "canceled",
  "qa_failed",
] as const;

function sqlList(statuses: readonly string[]): string {
  return statuses.map((s) => `'${s}'`).join(",");
}

export function videoJobInProgressSqlList(): string {
  return sqlList(VIDEO_JOB_IN_PROGRESS_STATUSES);
}

export function videoJobCompletedSqlList(): string {
  return sqlList(VIDEO_JOB_COMPLETED_STATUSES);
}

export function videoJobFailedSqlList(): string {
  return sqlList(VIDEO_JOB_FAILED_STATUSES);
}

export function isVideoJobInProgress(status: string): boolean {
  return (VIDEO_JOB_IN_PROGRESS_STATUSES as readonly string[]).includes(
    String(status || "").toLowerCase()
  );
}
