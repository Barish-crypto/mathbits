/**
 * Voice-synced burn-in captions: short cues timed by text weight across TTS duration.
 * VP-42 / VP-90: VN phrase-safe wraps + readable dwell (not flash-card pacing).
 */
import { wrapCaption } from "./sceneTiming.js";
import { localizeCaptionLoanwords, splitViCaptionChunks, wrapViCaption } from "./viCaption.js";

export interface SubtitleCue {
  text: string;
  startSec: number;
  endSec: number;
}

/** Readable burn-in defaults — short-form VN needs dwell > flash-card pacing. */
export const SUBTITLE_DEFAULT_MAX_CHARS = 36;
export const SUBTITLE_DEFAULT_MIN_CUE_SEC = 1.45;
export const SUBTITLE_DEFAULT_MAX_CUE_SEC = 4.5;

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
const RUN_ON_MIN_WORDS = 18;
const RUN_ON_MIN_PART_WORDS = 6;
/** Words that take an object — a Title-case word after them is a name, not a new sentence. */
const RUN_ON_BINDING_WORDS = new Set([
  "quan", "về", "của", "cho", "dùng", "dụng", "là", "với", "và", "các", "những", "một", "như", "từ", "tại", "trong",
  "trên", "vào", "qua", "ở", "bằng", "đến", "lên", "sang", "theo", "mở", "cài",
  "the", "of", "to", "for", "with", "and", "a", "an", "use", "using", "like", "from", "in", "on", "at",
]);

/** Title-case token (e.g. Việt, Facebook, Sử) — multi-word names must not trigger run-on splits. */
function isTitleCaseWord(w: string): boolean {
  return /^\p{Lu}\p{Ll}*$/u.test(w);
}

/**
 * Sentence split that also breaks run-ons where an LLM dropped the full stop
 * ("…khe tản nhiệt Sử dụng laptop…"): inside a sentence of 18+ words, a
 * lowercase-ending word followed by a Title-case word starts a new sentence when both
 * sides keep 6+ words. Multi-word proper names and binding prepositions stay intact.
 */
export function splitSpokenSentences(text: string): string[] {
  const out: string[] = [];
  for (const raw of (text || "").replace(/\s+/g, " ").split(/(?<=[.!?…])\s+/)) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const words = sentence.split(" ");
    if (words.length < RUN_ON_MIN_WORDS) {
      out.push(sentence);
      continue;
    }
    let start = 0;
    for (let i = RUN_ON_MIN_PART_WORDS; i <= words.length - RUN_ON_MIN_PART_WORDS; i++) {
      if (i - start < RUN_ON_MIN_PART_WORDS) continue;
      const prev = words[i - 1]!;
      const cur = words[i]!;
      const next = words[i + 1] ?? "";
      // Previous must end in lowercase/digit and must NOT itself be Title-case (avoids "Việt|Nam").
      if (!/[\p{Ll}\p{N}]$/u.test(prev) || isTitleCaseWord(prev)) continue;
      if (RUN_ON_BINDING_WORDS.has(prev.toLowerCase())) continue;
      // Current Title-case starts a sentence only when the following word is lowercase
      // (not another name token like "Nam" / "Musk").
      if (!isTitleCaseWord(cur) || !/^\p{Ll}/u.test(next)) continue;
      if (isTitleCaseWord(next)) continue;
      out.push(`${words.slice(start, i).join(" ")}.`);
      start = i;
    }
    out.push(words.slice(start).join(" "));
  }
  return out;
}

export function sanitizeSpokenScript(script: string): string {
  let s = (script || "")
    .replace(/\*\*/g, "")
    .replace(/__/g, "")
    .replace(/`+/g, "")
    .replace(/\r/g, "\n");
  // Drop preamble / label lines BEFORE appending periods (avoids "HOOK." → stray ".")
  s = s
    .split("\n")
    .map((l) => l.trim())
    .map((l) => l.replace(/^(HOOK|BODY|CTA|VISUAL)\s*[:：\-]?\s*/i, "").trim())
    .filter((l) => {
      if (!l) return false;
      if (/^(HOOK|BODY|CTA|VISUAL)$/i.test(l)) return false;
      if (/^(dưới đây|here is|kịch bản|script|voiceover)\b/i.test(l)) return false;
      if (/^(-{2,}|#{1,3})\s*/.test(l)) return false;
      return true;
    })
    .map((l, i, all) => (i < all.length - 1 && /[\p{L}\p{N}]$/u.test(l) ? `${l}.` : l))
    .join(" ");
  s = s
    .replace(/\b(HOOK|BODY|CTA|VISUAL)\s*[:：\-]?\s*/gi, " ")
    .replace(/["“”']/g, "")
    .replace(/^\s*\.\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
  // M15.1: collapse duplicated sentence tails (repeated CTA)
  const sentences = splitSpokenSentences(s);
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

function clampCueMaxChars(maxChars: number, fallback = SUBTITLE_DEFAULT_MAX_CHARS): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback >= 8
      ? Math.floor(fallback)
      : SUBTITLE_DEFAULT_MAX_CHARS;
  return typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 8
    ? Math.floor(maxChars)
    : fb;
}

/** Pack spoken script into short on-screen chunks (1–2 short lines). */
export function splitIntoCaptionChunks(
  script: string,
  maxChars = SUBTITLE_DEFAULT_MAX_CHARS
): string[] {
  const cleaned = localizeCaptionLoanwords(sanitizeSpokenScript(script));
  if (!cleaned) return [];
  const cap = clampCueMaxChars(maxChars);
  // Prefer VN phrase-aware packing (keeps "thay vì", "quy tắc", … intact)
  const vi = splitViCaptionChunks(cleaned, cap);
  if (vi.length) return vi;
  return [cleaned.slice(0, cap * 2)];
}

/** Format one cue/phrase for burn-in: loanwords + VN wrap. */
export function formatBurnInCaption(
  text: string,
  maxChars = SUBTITLE_DEFAULT_MAX_CHARS
): string {
  const cleaned = localizeCaptionLoanwords((text || "").replace(/\s+/g, " ").trim());
  if (!cleaned) return "";
  const cap = clampCueMaxChars(maxChars);
  return wrapViCaption(cleaned, cap) || wrapCaption(cleaned, cap);
}

/**
 * Merge cues that are too short to read into neighbors, preserving order and
 * total span. Prefer merging forward; last orphan merges backward.
 */
export function enforceMinCueDwell(
  cues: SubtitleCue[],
  minCueSec = SUBTITLE_DEFAULT_MIN_CUE_SEC,
  maxChars = SUBTITLE_DEFAULT_MAX_CHARS
): SubtitleCue[] {
  const min =
    typeof minCueSec === "number" && Number.isFinite(minCueSec) && minCueSec > 0
      ? minCueSec
      : SUBTITLE_DEFAULT_MIN_CUE_SEC;
  const cap = clampCueMaxChars(maxChars);
  if (!cues.length) return [];
  const out: SubtitleCue[] = cues.map((c) => ({
    text: c.text,
    startSec: c.startSec,
    endSec: c.endSec,
  }));

  for (let i = 0; i < out.length; ) {
    const dur = out[i].endSec - out[i].startSec;
    if (dur + 1e-6 >= min || out.length === 1) {
      i++;
      continue;
    }
    if (i < out.length - 1) {
      const a = out[i];
      const b = out[i + 1];
      const mergedText = formatBurnInCaption(`${a.text} ${b.text}`, cap);
      out.splice(i, 2, {
        text: mergedText || `${a.text} ${b.text}`.trim(),
        startSec: a.startSec,
        endSec: b.endSec,
      });
      continue;
    }
    // Last cue too short — merge into previous
    if (i > 0) {
      const prev = out[i - 1];
      const cur = out[i];
      out.splice(i - 1, 2, {
        text:
          formatBurnInCaption(`${prev.text} ${cur.text}`, cap) ||
          `${prev.text} ${cur.text}`.trim(),
        startSec: prev.startSec,
        endSec: cur.endSec,
      });
      i = Math.max(0, i - 1);
      continue;
    }
    i++;
  }
  return out.filter((c) => c.endSec > c.startSec + 0.05);
}

/** Burn-in line width that fits burnInSubtitleStyle() on 9:16 without libass re-wrapping. */
export const SUBTITLE_BURN_IN_LINE_CHARS = 26;
/** A split-off piece of one spoken phrase may dwell a little under the cue minimum. */
const SPLIT_CUE_DWELL_FACTOR = 0.75;

/** Group lines into ceil(n/2) cues of ≤2 lines with character counts as even as possible. */
function balancedPairs(lines: string[]): string[][] {
  const n = Math.ceil(lines.length / 2);
  let best: string[][] = [];
  let bestScore = Number.POSITIVE_INFINITY;
  const walk = (i: number, groups: string[][]): void => {
    if (groups.length > n) return;
    if (i === lines.length) {
      if (groups.length !== n) return;
      const shortest = Math.min(...groups.map((g) => g.join(" ").length));
      if (-shortest < bestScore) {
        bestScore = -shortest;
        best = groups;
      }
      return;
    }
    walk(i + 1, [...groups, [lines[i]!]]);
    if (i + 1 < lines.length) walk(i + 2, [...groups, [lines[i]!, lines[i + 1]!]]);
  };
  walk(0, []);
  return best;
}

/**
 * Pack clause-sized chunks from splitViCaptionChunks into display lines ≤ cap.
 * Prevents "A, B, C" becoming 3 burn-in lines when it fits on 1–2 wrapped lines.
 */
function packCueDisplayLines(flat: string, cap: number): string[] {
  if (!flat) return [];
  // Short enough for ≤2 wrapped lines — wrap instead of treating each comma clause as a line.
  if (flat.length <= 2 * cap) {
    return wrapViCaption(flat, cap)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  }
  const chunks = splitViCaptionChunks(flat, cap);
  if (chunks.length <= 2) return chunks;
  const packed: string[] = [];
  let cur = "";
  for (const chunk of chunks) {
    const next = cur ? `${cur} ${chunk}` : chunk;
    if (next.length <= cap) {
      cur = next;
      continue;
    }
    if (cur) packed.push(cur);
    if (chunk.length <= cap) {
      cur = chunk;
    } else {
      const wrapped = wrapViCaption(chunk, cap)
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      packed.push(...wrapped.slice(0, -1));
      cur = wrapped[wrapped.length - 1] || "";
    }
  }
  if (cur) packed.push(cur);
  return packed.length ? packed : [flat];
}

/**
 * Re-wrap cues to ≤2 lines of `lineChars`; a cue needing more lines is split into
 * consecutive cues timed by character share (a 60-char cue burned in as 4 lines over
 * the middle of the frame). Pieces shorter than `minCueSec` keep the cue whole.
 */
export function limitCueLines(
  cues: SubtitleCue[],
  lineChars = SUBTITLE_BURN_IN_LINE_CHARS,
  minCueSec = SUBTITLE_DEFAULT_MIN_CUE_SEC
): SubtitleCue[] {
  const cap = clampCueMaxChars(lineChars);
  const out: SubtitleCue[] = [];
  for (const cue of cues) {
    const flat = cue.text.replace(/\s+/g, " ").trim();
    const lines = packCueDisplayLines(flat, cap);
    if (lines.length <= 2) {
      out.push({ ...cue, text: lines.join("\n") || flat });
      continue;
    }
    const pieces = balancedPairs(lines);
    const span = cue.endSec - cue.startSec;
    const weights = pieces.map((p) => p.join(" ").length);
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    if (weights.some((w) => (w / total) * span < minCueSec * SPLIT_CUE_DWELL_FACTOR)) {
      // Prefer ≤2 wrapped lines over a 3+ line join when dwell forbids splitting.
      const wrapped = wrapViCaption(flat, cap);
      out.push({ ...cue, text: wrapped.split("\n").length <= 2 ? wrapped : lines.slice(0, 2).join("\n") });
      continue;
    }
    let t = cue.startSec;
    pieces.forEach((p, k) => {
      const end = k === pieces.length - 1 ? cue.endSec : t + (weights[k]! / total) * span;
      out.push({ text: p.join("\n"), startSec: t, endSec: end });
      t = end;
    });
  }
  return out;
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
  const maxCharsRaw = opts?.maxChars ?? SUBTITLE_DEFAULT_MAX_CHARS;
  const maxChars =
    typeof maxCharsRaw === "number" && Number.isFinite(maxCharsRaw) && maxCharsRaw >= 8
      ? Math.floor(maxCharsRaw)
      : SUBTITLE_DEFAULT_MAX_CHARS;
  const minCueRaw = opts?.minCueSec ?? SUBTITLE_DEFAULT_MIN_CUE_SEC;
  const maxCueRaw = opts?.maxCueSec ?? SUBTITLE_DEFAULT_MAX_CUE_SEC;
  const minCue =
    typeof minCueRaw === "number" && Number.isFinite(minCueRaw) && minCueRaw > 0
      ? minCueRaw
      : SUBTITLE_DEFAULT_MIN_CUE_SEC;
  const maxCue =
    typeof maxCueRaw === "number" && Number.isFinite(maxCueRaw) && maxCueRaw >= minCue
      ? maxCueRaw
      : Math.max(SUBTITLE_DEFAULT_MAX_CUE_SEC, minCue);
  const total = Number.isFinite(voiceDurationSec) && voiceDurationSec > 0 ? voiceDurationSec : 15;

  const rawChunks = splitIntoCaptionChunks(sanitizeSpokenScript(script), maxChars);
  if (rawChunks.length === 0) return [];

  // Cap cue count so average dwell stays readable on short reels
  const maxCues = Math.max(2, Math.floor(total / minCue));
  let chunkList = rawChunks;
  if (chunkList.length > maxCues) {
    const merged: string[] = [];
    const group = Math.ceil(chunkList.length / maxCues);
    for (let i = 0; i < chunkList.length; i += group) {
      merged.push(chunkList.slice(i, i + group).join(" "));
    }
    chunkList = merged;
  }

  const texts = chunkList.map((c) => formatBurnInCaption(c, maxChars));
  const weights = texts.map((t) => Math.max(1, t.replace(/\s+/g, " ").length));
  const weightSum = weights.reduce((a, b) => a + b, 0);

  // Proportional share then clamp — never shrink below minCue via blind scale
  let durations = weights.map((w) => (w / weightSum) * total);
  durations = durations.map((d) => Math.min(maxCue, Math.max(minCue, d)));

  let sum = durations.reduce((a, b) => a + b, 0);
  if (sum > total + 0.01) {
    let excess = sum - total;
    const order = durations
      .map((d, i) => ({ i, d }))
      .sort((a, b) => b.d - a.d);
    for (const { i } of order) {
      if (excess <= 0.001) break;
      const canCut = durations[i] - minCue;
      if (canCut <= 0) continue;
      const cut = Math.min(canCut, excess);
      durations[i] -= cut;
      excess -= cut;
    }
  } else if (sum < total - 0.01) {
    let need = total - sum;
    const order = weights
      .map((w, i) => ({ i, w }))
      .sort((a, b) => b.w - a.w);
    for (const { i } of order) {
      if (need <= 0.001) break;
      const room = Math.max(0, maxCue - durations[i]);
      const add = Math.min(room, need);
      durations[i] += add;
      need -= add;
    }
    if (need > 0.01) durations[durations.length - 1] += need;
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
  return enforceMinCueDwell(cues, minCue, maxChars);
}
