/** Pure copy helpers for Create free-produce timeout / async UX. */

export const FREE_PRODUCE_ACCEPT_TIMEOUT_MS = 45_000;

/** NaN/empty/non-positive duration input → fallback (never 0 / Infinity). */
export function parseDurationTargetInput(raw: string, fallback = 30): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 30;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fb;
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
