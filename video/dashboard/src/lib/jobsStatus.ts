/** Pure helpers for Jobs list / detail async / in-flight UX. */

/** Keep aligned with server VIDEO_JOB_IN_PROGRESS_STATUSES (drift smoke). */
export const JOB_IN_FLIGHT_STATUSES = [
  "queued",
  "processing",
  "running",
  "in_progress",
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
  "rendering",
] as const;

const IN_FLIGHT = new Set<string>(JOB_IN_FLIGHT_STATUSES);

const TERMINAL = new Set([
  "completed",
  "failed",
  "qa_failed",
  "cancelled",
  "canceled",
  "error",
  "done",
  "published",
]);

export function isJobInFlight(status: string): boolean {
  return IN_FLIGHT.has(String(status || "").toLowerCase());
}

export function isJobTerminal(status: string): boolean {
  return TERMINAL.has(String(status || "").toLowerCase());
}

export function countInFlightJobs(jobs: Array<{ status: string }>): number {
  return jobs.filter((j) => isJobInFlight(j.status)).length;
}

/** Poll faster while anything is still producing. */
export function jobsPollIntervalMs(inFlightCount: number): number {
  return inFlightCount > 0 ? 2500 : 8000;
}

/** Detail page: poll while not terminal (same cadence as list in-flight). */
export function jobDetailPollIntervalMs(status: string): number | null {
  if (isJobTerminal(status)) return null;
  return 2500;
}

export function jobStatusBadgeClass(status: string): string {
  const s = String(status || "").toLowerCase();
  if (s === "completed" || s === "published" || s === "done") return "bg-green-600";
  if (s === "failed" || s === "qa_failed" || s === "error" || s === "cancelled" || s === "canceled") {
    return "bg-red-600";
  }
  if (isJobInFlight(s)) return "bg-amber-700";
  return "bg-gray-600";
}

export function inFlightBannerText(count: number): string {
  if (count <= 0) return "";
  return `${count} job${count === 1 ? "" : "s"} đang chạy nền (async visualize/render) — auto-refresh nhanh hơn.`;
}

export type ProduceBannerTone = "pending" | "inflight" | "success" | "failed";

/** Honesty for ?produced=1 redirect banner (avoid green “xong” on fail/loading). */
export function produceBannerTone(opts: {
  jobStatus?: string | null;
  asyncProduce?: boolean;
}): ProduceBannerTone {
  const status = opts.jobStatus;
  if (!status) return "pending";
  if (isJobInFlight(status) || (opts.asyncProduce && !isJobTerminal(status))) return "inflight";
  const s = String(status).toLowerCase();
  if (s === "failed" || s === "qa_failed" || s === "error" || s === "cancelled" || s === "canceled") {
    return "failed";
  }
  if (s === "completed" || s === "published" || s === "done") return "success";
  return isJobTerminal(status) ? "failed" : "inflight";
}

export function produceBannerCopy(tone: ProduceBannerTone, status?: string | null): string {
  if (tone === "pending") return "Đang tải trạng thái job sau produce…";
  if (tone === "inflight") {
    return `Pipeline đang chạy nền (status: ${status || "…" }). Trang tự refresh mỗi 2.5s.`;
  }
  if (tone === "failed") {
    const s = String(status || "failed").toLowerCase();
    if (s === "qa_failed") {
      return "Produce kết thúc qa_failed — MP4 có thể inspect được, không đồng nghĩa quality pass.";
    }
    return `Produce kết thúc với status: ${status || "failed"} — xem log / video (nếu có) bên dưới.`;
  }
  return "Free 12-agent produce xong — xem video / agent log bên dưới.";
}

export function produceBannerClass(tone: ProduceBannerTone): string {
  if (tone === "inflight") return "bg-amber-900/30 border-amber-700 text-amber-100";
  if (tone === "failed") return "bg-red-900/30 border-red-700 text-red-100";
  if (tone === "pending") return "bg-slate-800/60 border-slate-600 text-slate-200";
  return "bg-green-900/30 border-green-700 text-green-100";
}
