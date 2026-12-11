/** Pure copy helpers for Create free-produce timeout / async UX. */

export const FREE_PRODUCE_ACCEPT_TIMEOUT_MS = 45_000;

/** Match server free-path window (`durationIntegrity` FREE_DURATION_*). */
export const CREATE_DURATION_MIN_SEC = 15;
export const CREATE_DURATION_MAX_SEC = 120;
export const CREATE_DURATION_DEFAULT_SEC = 22;

/** NaN/empty/non-positive duration input → fallback (never 0 / Infinity). */
export function parseDurationTargetInput(raw: string, fallback = CREATE_DURATION_DEFAULT_SEC): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? fallback
      : CREATE_DURATION_DEFAULT_SEC;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fb;
}

/** Clamp Create duration to free-produce window (15–120s). */
export function clampCreateDurationSec(raw: unknown, fallback = CREATE_DURATION_DEFAULT_SEC): number {
  const n = typeof raw === "number" ? raw : Number(raw);
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? fallback
      : CREATE_DURATION_DEFAULT_SEC;
  if (!Number.isFinite(n) || n <= 0) {
    return Math.min(CREATE_DURATION_MAX_SEC, Math.max(CREATE_DURATION_MIN_SEC, Math.round(fb)));
  }
  return Math.min(CREATE_DURATION_MAX_SEC, Math.max(CREATE_DURATION_MIN_SEC, Math.round(n)));
}

export function freeProduceProgressHint(elapsedSec: number): string {
  const elapsed =
    typeof elapsedSec === "number" && Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  if (elapsed < 15) {
    return "Đang gửi job async — stock/Pollinations + render có thể chậm; pipeline chạy nền 3–5 phút.";
  }
  if (elapsed < 40) {
    return "Vẫn chờ BE accept… nếu quá lâu, mở /jobs — job có thể đã tạo.";
  }
  return "Timeout sắp tới — kiểm tra /jobs và Settings → health (BE/render có thể chậm).";
}

export function freeProduceNetworkError(msg: string): string {
  const base = msg.trim() || "Network error";
  return `${base} — BE/proxy có thể timeout. Job async thường vẫn chạy: mở /jobs (scripting/generating_*). Không spam Produce lại.`;
}

export function isProduceNetworkFailure(msg: string): boolean {
  return /failed to fetch|networkerror|fetch failed|aborted|timeout|econnrefused|econnreset|enotfound|socket|AbortError/i.test(
    msg
  );
}
