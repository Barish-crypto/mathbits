/** Pure helpers — Virtual Studio produce honesty (ok / status / failReasons). */

export type VirtualStudioLifecycle = "completed" | "failed" | "unknown";

export type VirtualStudioHonestyLabel =
  | "COMPLETED"
  | "FAILED"
  | "PARTIAL"
  | "UNKNOWN";

export type VirtualStudioProducePayload = {
  ok?: boolean;
  status?: string;
  error?: string;
  failReasons?: unknown;
  jobId?: string;
  outputPath?: string;
  spentCents?: number;
  [key: string]: unknown;
};

export type VirtualStudioHonestyView = {
  lifecycle: VirtualStudioLifecycle;
  label: VirtualStudioHonestyLabel;
  ok: boolean;
  failReasons: string[];
  error: string | null;
  tone: "success" | "danger" | "warn" | "muted";
  summary: string;
};

function asStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => (typeof x === "string" ? x.trim() : String(x ?? "").trim()))
    .filter(Boolean);
}

/** Normalize produce JSON whether HTTP 201 success or 422/500 fail body. */
export function parseProduceHonesty(
  data: VirtualStudioProducePayload | null | undefined,
  httpOk = true
): VirtualStudioHonestyView {
  const failReasons = asStringList(data?.failReasons);
  const explicitFail =
    data?.ok === false ||
    String(data?.status || "").toLowerCase() === "failed" ||
    failReasons.length > 0;
  const explicitOk =
    data?.ok === true || String(data?.status || "").toLowerCase() === "completed";

  let lifecycle: VirtualStudioLifecycle = "unknown";
  if (explicitFail || (!httpOk && !explicitOk)) lifecycle = "failed";
  else if (explicitOk && httpOk) lifecycle = "completed";
  else if (
    httpOk &&
    data?.ok !== false &&
    typeof data?.outputPath === "string" &&
    data.outputPath.trim()
  ) {
    // outputPath present without ok:false — treat as completed; jobId alone is not enough
    lifecycle = "completed";
  } else if (!httpOk) lifecycle = "failed";

  const error =
    typeof data?.error === "string" && data.error.trim()
      ? data.error.trim()
      : failReasons[0] || null;

  let label: VirtualStudioHonestyLabel = "UNKNOWN";
  let tone: VirtualStudioHonestyView["tone"] = "muted";
  let summary = "Virtual Studio response incomplete";

  if (lifecycle === "completed") {
    label = "COMPLETED";
    tone = "success";
    summary = "Compose + ffprobe gate passed";
  } else if (lifecycle === "failed") {
    // PARTIAL = multiple fail reasons (still lifecycle=failed, never success)
    label = failReasons.length > 1 ? "PARTIAL" : "FAILED";
    tone = "danger";
    summary = error || "Compose/gate failed — not a success";
  }

  return {
    lifecycle,
    label,
    ok: lifecycle === "completed",
    failReasons,
    error,
    tone,
    summary,
  };
}

export function honestyBadgeClass(tone: VirtualStudioHonestyView["tone"]): string {
  switch (tone) {
    case "success":
      return "bg-teal-800 text-teal-100";
    case "danger":
      return "bg-red-800 text-red-100";
    case "warn":
      return "bg-orange-800 text-orange-100";
    default:
      return "bg-gray-700 text-gray-200";
  }
}

/** Never render `$NaN` from missing/corrupt spentCents. */
export function formatSpendUsd(spentCents: unknown): string {
  if (typeof spentCents !== "number" || !Number.isFinite(spentCents)) return "—";
  return `$${(spentCents / 100).toFixed(2)}`;
}

/** Never call toFixed on non-finite ffprobe duration. */
export function formatFfprobeDuration(sec: unknown): string {
  if (typeof sec !== "number" || !Number.isFinite(sec)) return "n/a";
  return `${sec.toFixed(3)}s`;
}

/** Shot time range for plan table — skip NaN start/end. */
export function formatShotTimeRange(startSec: unknown, endSec: unknown): string {
  const a = typeof startSec === "number" && Number.isFinite(startSec) ? startSec.toFixed(1) : "?";
  const b = typeof endSec === "number" && Number.isFinite(endSec) ? endSec.toFixed(1) : "?";
  return `${a}–${b}s`;
}

/** FOV cell — never render `NaN°`. */
export function formatFovDeg(fovDeg: unknown): string {
  if (typeof fovDeg !== "number" || !Number.isFinite(fovDeg)) return "—";
  return `${fovDeg}°`;
}
