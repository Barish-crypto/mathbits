/** Shared TTS circuit alert copy for Dashboard / Audio / Settings. */

export type TtsCircuitSnap = {
  open?: boolean;
  openUntil?: string | null;
  remainingMs?: number;
  reason?: string | null;
};

export function ttsCircuitIsOpen(c: TtsCircuitSnap | null | undefined): boolean {
  return Boolean(c?.open);
}

export function ttsCircuitAlertLines(c: TtsCircuitSnap | null | undefined): {
  title: string;
  detail: string;
} | null {
  if (!ttsCircuitIsOpen(c) || !c) return null;
  const untilMs = c.openUntil ? Date.parse(c.openUntil) : Number.NaN;
  const until = Number.isFinite(untilMs) ? new Date(untilMs).toLocaleString("vi-VN") : "—";
  const rem = typeof c.remainingMs === "number" && Number.isFinite(c.remainingMs) ? c.remainingMs : 0;
  const left = Math.max(0, Math.ceil(rem / 1000));
  return {
    title: "Edge TTS circuit open — prefer SAPI",
    detail: `reason=${c.reason || "unknown"} · until ${until} · ~${left}s left`,
  };
}
