/**
 * Voice-synced burn-in captions: short cues timed by text weight across TTS duration.
 * VP-42: VN phrase-safe wraps + loanword caption localization.
 */
import { wrapCaption } from "./sceneTiming.js";
import { localizeCaptionLoanwords, splitViCaptionChunks, wrapViCaption } from "./viCaption.js";

export interface SubtitleCue {
  text: string;
  startSec: number;
  endSec: number;
}

/**
 * Clamp cue start/end into [0, mediaCapSec], dropping non-finite / empty cues.
 * Prevents NaN/Infinity from surviving Math.min/max into SRT burn-in.
 */
export function clampSubtitleCuesToMediaCap(
  cues: Array<{ text: string; startSec: number; endSec: number }>,
  mediaCapSec: number
): SubtitleCue[] {
  const cap =
    typeof mediaCapSec === "number" && Number.isFinite(mediaCapSec) && mediaCapSec > 0
      ? mediaCapSec
      : 0;
  if (!(cap > 0)) return [];
  return cues
    .map((c) => {
      const rawStart = typeof c.startSec === "number" && Number.isFinite(c.startSec) ? c.startSec : 0;
      const rawEnd = typeof c.endSec === "number" && Number.isFinite(c.endSec) ? c.endSec : rawStart;
      return {
        text: c.text,
        startSec: Math.max(0, Math.min(rawStart, cap)),
        endSec: Math.max(0, Math.min(rawEnd, cap)),
      };
    })
    .filter((c) => c.endSec > c.startSec + 0.05 && c.startSec < cap - 0.02);
}

/** Strip LLM meta / markdown so captions match spoken voiceover only. */
export function sanitizeSpokenScript(script: string): string {
  let s = (script || "")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/`+/g, "")
    .replace(/\r/g, "\n");
  // Drop preamble / label lines
  s = s
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^(dưới đây|here is|kịch bản|script|voiceover)\b/i.test(l)) return false;
      if (/^(-{2,}|#{1,3})\s*/.test(l)) return false;
      return true;
    })
    .join(" ");
  s = s
    .replace(/\b(HOOK|BODY|CTA|VISUAL)\s*[:：\-]?\s*/gi, " ")
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // M15.1: collapse duplicated sentence tails (repeated CTA)
  const sentences = s
    .split(/(?<=[.!?…])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const uniq: string[] = [];
  const seen = new Set<string>();
  for (const sent of sentences) {
    const key = sent.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, "");
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    uniq.push(sent);
  }
  s = uniq.join(" ").replace(/\s+/g, " ").trim();
  // Only collapse tiny whole-script doubles (short CTA echoes). Do NOT half-cut
  // long duration-budget / re-TTS expansions — that silently undershot 60–90s.
  const half = Math.floor(s.length / 2);
  if (
    s.length <= 400 &&
    half >= 24 &&
    s.slice(0, half).trim() === s.slice(half).trim()
  ) {
    s = s.slice(0, half).trim();
  }
  return s;
}

function clampCueMaxChars(maxChars: number, fallback = 28): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback >= 8
      ? Math.floor(fallback)
      : 28;
  return typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 8
    ? Math.floor(maxChars)
    : fb;
}

/** Pack spoken script into short on-screen chunks (1–2 short lines). */
export function splitIntoCaptionChunks(script: string, maxChars = 28): string[] {
  const cleaned = localizeCaptionLoanwords(sanitizeSpokenScript(script));
  if (!cleaned) return [];
  const cap = clampCueMaxChars(maxChars);
  // Prefer VN phrase-aware packing (keeps "thay vì", "quy tắc", … intact)
  const vi = splitViCaptionChunks(cleaned, cap);
  if (vi.length) return vi;
  return [cleaned.slice(0, cap * 2)];
}

/** Format one cue/phrase for burn-in: loanwords + VN wrap. */
export function formatBurnInCaption(text: string, maxChars = 28): string {
  const cleaned = localizeCaptionLoanwords((text || "").replace(/\s+/g, " ").trim());
  if (!cleaned) return "";
  const cap = clampCueMaxChars(maxChars);
  return wrapViCaption(cleaned, cap) || wrapCaption(cleaned, cap);
}

/**
 * Build subtitle cues whose timeline sums to voiceDurationSec (TTS length).
 * Longer phrases get more screen time — closer sync than one block per scene.
 */
export function buildVoiceSyncedSubtitles(
  script: string,
  voiceDurationSec: number,
  opts?: { maxChars?: number; minCueSec?: number; maxCueSec?: number }
): SubtitleCue[] {
  const maxCharsRaw = opts?.maxChars ?? 28;
  const maxChars =
    typeof maxCharsRaw === "number" && Number.isFinite(maxCharsRaw) && maxCharsRaw >= 8
      ? Math.floor(maxCharsRaw)
      : 28;
  const minCueRaw = opts?.minCueSec ?? 0.7;
  const maxCueRaw = opts?.maxCueSec ?? 3.2;
  const minCue =
    typeof minCueRaw === "number" && Number.isFinite(minCueRaw) && minCueRaw > 0 ? minCueRaw : 0.7;
  const maxCue =
    typeof maxCueRaw === "number" && Number.isFinite(maxCueRaw) && maxCueRaw >= minCue
      ? maxCueRaw
      : Math.max(3.2, minCue);
  const total = Number.isFinite(voiceDurationSec) && voiceDurationSec > 0 ? voiceDurationSec : 15;

  const rawChunks = splitIntoCaptionChunks(sanitizeSpokenScript(script), maxChars);
  if (rawChunks.length === 0) return [];

  const texts = rawChunks.map((c) => formatBurnInCaption(c, maxChars));
  const weights = texts.map((t) => Math.max(1, t.replace(/\s+/g, " ").length));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  // Proportional share then clamp
  let durations = weights.map((w) => (w / weightSum) * total);
  durations = durations.map((d) => Math.min(maxCue, Math.max(minCue, d)));

  // Renormalize to exact total
  let sum = durations.reduce((a, b) => a + b, 0);
  if (sum > 0 && Math.abs(sum - total) > 0.01) {
    const scale = total / sum;
    durations = durations.map((d) => d * scale);
    // fix drift on last
    const drift = total - durations.reduce((a, b) => a + b, 0);
    durations[durations.length - 1] += drift;
  }

  const cues: SubtitleCue[] = [];
  let t = 0;
  for (let i = 0; i < texts.length; i++) {
    const start = Math.round(t * 1000) / 1000;
    const end = Math.round((t + durations[i]) * 1000) / 1000;
    cues.push({ text: texts[i], startSec: start, endSec: Math.max(start + 0.05, end) });
    t = end;
  }
  // Ensure last cue ends at voice end
  if (cues.length) cues[cues.length - 1].endSec = Math.round(total * 1000) / 1000;
  return cues;
}
