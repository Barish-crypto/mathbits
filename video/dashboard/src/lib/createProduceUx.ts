/** Pure copy helpers for Create free-produce timeout / FreeLLM UX. */

export const FREE_PRODUCE_ACCEPT_TIMEOUT_MS = 45_000;

export function freeProduceProgressHint(elapsedSec: number): string {
  if (elapsedSec < 15) {
    return "Đang gửi job async — FreeLLM / ảnh có thể chậm; pipeline chạy nền 3–5 phút.";
  }
  if (elapsedSec < 40) {
    return "Vẫn chờ BE accept… nếu quá lâu, mở /jobs — job có thể đã tạo.";
  }
  return "Timeout sắp tới — kiểm tra /jobs và Settings → health (BE có thể treo FreeLLM).";
}

export function freeProduceNetworkError(msg: string): string {
  const base = msg.trim() || "Network error";
  return `${base} — FreeLLM/proxy có thể timeout. Job async thường vẫn chạy: mở /jobs (scripting/generating_*). Không spam Produce lại.`;
}

export function isProduceNetworkFailure(msg: string): boolean {
  return /failed to fetch|networkerror|fetch failed|aborted|timeout|econnreset|socket|AbortError/i.test(
    msg
  );
}
