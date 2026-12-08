/**
 * M30.1 — narration → semantic segments that tile [0, totalSec] exactly.
 * Uses TTS phrases (or word timings) when given, splitting/merging at sentence and
 * clause boundaries toward 1.6–4.5 s; otherwise estimates time from word counts.
 */
import type { NarrationSegment, NarrativePurpose, SegmentNarration } from "./types.js";
import { conceptsForText, foldVietnamese } from "./visualConcepts.js";

export const TARGET_MIN_SEGMENT_SEC = 1.6;
export const TARGET_MAX_SEGMENT_SEC = 4.5;
const DEFAULT_MIN_SEGMENT_SEC = 1.2;
const MAX_DEFAULT_SEGMENTS = 12;
const SEC_PER_WORD_FALLBACK = 0.4;

/** Boundary strength after a unit: 2 sentence, 1 clause/phrase, 0 mid-clause split. */
type Strength = 0 | 1 | 2;

interface Unit {
  words: string[];
  start: number;
  end: number;
  strength: Strength;
}

const CONNECTORS = new Set(["nhưng", "nhung", "vì", "nên", "rồi", "mà", "but", "because", "so", "then"]);
const DASHES = /^[—–-]+$/;

function finite(n: unknown): n is number {
  return typeof n === "number" && Number.isFinite(n);
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function bare(word: string): string {
  return word.normalize("NFC").toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/** Split text into clauses with the strength of the boundary that ends each one. */
export function splitClauses(text: string): Array<{ words: string[]; strength: Strength }> {
  const raw = String(text ?? "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const out: Array<{ words: string[]; strength: Strength }> = [];
  let cur: string[] = [];
  const close = (strength: Strength) => {
    if (cur.length) out.push({ words: cur, strength });
    else if (out.length && strength > out[out.length - 1].strength) out[out.length - 1].strength = strength;
    cur = [];
  };
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i];
    if (DASHES.test(w)) {
      close(1);
      continue;
    }
    const next = raw[i + 1];
    const nextBare = next ? bare(next) : "";
    if (next && CONNECTORS.has(nextBare) && cur.length >= 2 && !(bare(w) === "thay" && nextBare === "vì")) {
      cur.push(w);
      close(1);
      continue;
    }
    cur.push(w);
    if (/[.!?…]+["'”’)\]]*$/.test(w)) close(2);
    else if (/[;:—–]["'”’)\]]*$/.test(w)) close(1);
  }
  close(2);
  return out;
}

function durOf(u: Unit): number {
  return u.end - u.start;
}

/** Map a fractional word position inside a unit to a time. */
function timeAt(u: Unit, k: number): number {
  const n = Math.max(1, u.words.length);
  return u.start + (durOf(u) * k) / n;
}

function splitLong(units: Unit[], minSec: number): Unit[] {
  const out: Unit[] = [];
  const stack = units.slice().reverse();
  while (stack.length) {
    const u = stack.pop()!;
    if (durOf(u) <= TARGET_MAX_SEGMENT_SEC || u.words.length < 4) {
      out.push(u);
      continue;
    }
    const n = u.words.length;
    const mid = n / 2;
    let cut = Math.round(mid);
    // Prefer a comma near the middle.
    for (let d = 0; d <= Math.ceil(n * 0.3); d++) {
      const a = Math.floor(mid) - d;
      const b = Math.ceil(mid) + d;
      if (a >= 1 && /,$/.test(u.words[a - 1])) { cut = a; break; }
      if (b >= 1 && b < n && /,$/.test(u.words[b - 1])) { cut = b; break; }
    }
    cut = Math.max(1, Math.min(n - 1, cut));
    const t = timeAt(u, cut);
    if (t - u.start < minSec || u.end - t < minSec) {
      out.push(u);
      continue;
    }
    const left: Unit = { words: u.words.slice(0, cut), start: u.start, end: t, strength: /,$/.test(u.words[cut - 1]) ? 1 : 0 };
    const right: Unit = { words: u.words.slice(cut), start: t, end: u.end, strength: u.strength };
    stack.push(right, left);
  }
  return out;
}

function mergeAt(units: Unit[], i: number): void {
  const a = units[i];
  const b = units[i + 1];
  units.splice(i, 2, { words: [...a.words, ...b.words], start: a.start, end: b.end, strength: b.strength });
}

function mergeCost(units: Unit[], i: number): number {
  return durOf(units[i]) + durOf(units[i + 1]) + units[i].strength * 1.5;
}

function mergeShort(units: Unit[], minSec: number): void {
  for (let guard = 0; guard < 1000 && units.length > 1; guard++) {
    let target = -1;
    for (let i = 0; i < units.length; i++) {
      const d = durOf(units[i]);
      if (d >= TARGET_MIN_SEGMENT_SEC) continue;
      const fits = [i - 1, i].some((p) => p >= 0 && p + 1 < units.length && durOf(units[p]) + durOf(units[p + 1]) <= TARGET_MAX_SEGMENT_SEC);
      if (d >= minSec && !fits) continue;
      if (target < 0 || d < durOf(units[target])) target = i;
    }
    if (target < 0) return;
    const short = durOf(units[target]) < minSec;
    let best = -1;
    for (const p of [target - 1, target]) {
      if (p < 0 || p + 1 >= units.length) continue;
      if (!short && durOf(units[p]) + durOf(units[p + 1]) > TARGET_MAX_SEGMENT_SEC) continue;
      if (best < 0 || mergeCost(units, p) < mergeCost(units, best)) best = p;
    }
    if (best < 0) return;
    mergeAt(units, best);
  }
}

function capCount(units: Unit[], max: number): void {
  while (units.length > max && units.length > 1) {
    let best = 0;
    for (let p = 1; p + 1 < units.length; p++) if (mergeCost(units, p) < mergeCost(units, best)) best = p;
    mergeAt(units, best);
  }
}

function hasCue(folded: string, cues: string[]): boolean {
  const padded = ` ${folded.replace(/[^\p{L}\p{N}%$]+/gu, " ")} `;
  return cues.some((c) => padded.includes(` ${c} `));
}

const CTA_CUES = ["follow", "save", "theo doi", "luu lai", "binh luan", "comment", "share", "chia se", "subscribe"];
const EXAMPLE_CUES = ["vi du", "chang han", "for example", "for instance"];

function isStep(text: string): boolean {
  const t = text.normalize("NFC").toLowerCase();
  return /(^|[\s.,;])(bước\s*\d+|buoc\s*\d+|step\s*\d+|một:|hai:|ba:|bốn:|mot:|thứ nhất|thứ hai|thứ ba|first|second|third|firstly)/u.test(t) || /^\s*\d+[.)]\s/.test(t);
}

const AMOUNT_CUES = ["vnd", "nghin", "trieu", "percent", "phan tram", "dollar", "usd"];

function isEvidence(text: string): boolean {
  return /\d|[%$₫]/u.test(text) || hasCue(foldVietnamese(text), AMOUNT_CUES);
}

const NEGATIVE_CUES_VI = ["đắt", "mất", "quên", "sai", "stress", "lỗ", "waste", "lãng phí", "tốn", "hối", "expensive", "forget", "wasted"];
/** Folded cues, only trusted when the text itself is unaccented. */
const NEGATIVE_CUES_FOLDED = ["dat", "quen", "sai", "stress", "waste", "lang phi", "ton", "expensive", "forget"];

function isNegative(text: string): boolean {
  const raw = ` ${text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  if (NEGATIVE_CUES_VI.some((c) => raw.includes(` ${c} `))) return true;
  const folded = foldVietnamese(text);
  return folded === text.normalize("NFC").toLowerCase() && hasCue(folded, NEGATIVE_CUES_FOLDED);
}

/** Purpose by position and lexical cues (see M30.1 spec order). */
export function purposeFor(text: string, index: number, total: number, ctaIndex: number): NarrativePurpose {
  const folded = foldVietnamese(text);
  if (index === 0) return "hook";
  if (ctaIndex >= 0 && index >= ctaIndex) return "cta";
  if (isStep(text)) return "explanation";
  if (hasCue(folded, EXAMPLE_CUES)) return "example";
  if (isEvidence(text)) return "evidence";
  if (index === 1) return isNegative(text) ? "problem" : "context";
  if (ctaIndex >= 0 && index === ctaIndex - 1) return "payoff";
  return "explanation";
}

function cleanWords(input: Parameters<SegmentNarration>[0]["words"]): Array<{ startSec: number; endSec: number }> {
  return (input ?? [])
    .filter((w) => w && finite(w.startSec) && finite(w.endSec) && w.endSec >= w.startSec && String(w.text ?? w.word ?? "").trim())
    .map((w) => ({ startSec: w.startSec, endSec: w.endSec }))
    .sort((a, b) => a.startSec - b.startSec);
}

/** Segment narration; output tiles [0, totalSec] with no gaps. */
export const segmentNarration: SegmentNarration = (input) => {
  const language = input?.language || "vi";
  const phrases = (input?.phrases ?? [])
    .filter((p) => p && finite(p.startSec) && finite(p.endSec) && p.endSec >= p.startSec && String(p.text ?? "").trim())
    .sort((a, b) => a.startSec - b.startSec);
  const words = cleanWords(input?.words);
  const spoken = String(input?.spokenText ?? "").trim();

  let units: Unit[] = [];
  let fromTts = false;

  if (phrases.length) {
    fromTts = true;
    for (const p of phrases) {
      const clauses = splitClauses(p.text);
      const n = clauses.reduce((s, c) => s + c.words.length, 0) || 1;
      let k = 0;
      clauses.forEach((c, ci) => {
        const start = p.startSec + ((p.endSec - p.startSec) * k) / n;
        k += c.words.length;
        const end = p.startSec + ((p.endSec - p.startSec) * k) / n;
        const strength: Strength = ci === clauses.length - 1 ? (Math.max(1, c.strength) as Strength) : c.strength;
        units.push({ words: c.words, start, end, strength });
      });
    }
  } else if (spoken) {
    const clauses = splitClauses(spoken);
    units = clauses.map((c) => ({ words: c.words, start: 0, end: 0, strength: c.strength }));
  }
  if (!units.length) return [];

  const wordCount = units.reduce((s, u) => s + u.words.length, 0);
  let total = finite(input?.totalSec) && input.totalSec > 0 ? input.totalSec : 0;
  if (!total) {
    const lastPhrase = phrases.length ? phrases[phrases.length - 1].endSec : 0;
    const lastWord = words.length ? words[words.length - 1].endSec : 0;
    total = Math.max(lastPhrase, lastWord) || Math.max(1, wordCount * SEC_PER_WORD_FALLBACK);
  }

  // Tile units onto [0, total].
  if (phrases.length) {
    const lastEnd = units[units.length - 1].end;
    const scale = lastEnd > total ? total / lastEnd : 1;
    const bounds = [0];
    for (let i = 1; i < units.length; i++) bounds.push(((units[i - 1].end + units[i].start) / 2) * scale);
    bounds.push(total);
    units.forEach((u, i) => {
      u.end = Math.min(total, Math.max(bounds[i + 1], i ? units[i - 1].end : 0));
    });
  } else {
    const useWords = words.length > 0 && Math.abs(words.length - wordCount) <= Math.max(2, wordCount * 0.15);
    fromTts = useWords;
    let k = 0;
    const boundary = (kk: number): number => {
      if (kk <= 0) return 0;
      if (kk >= wordCount) return total;
      if (!useWords) return (total * kk) / wordCount;
      const j = Math.round((kk * words.length) / wordCount);
      if (j <= 0) return 0;
      if (j >= words.length) return total;
      return Math.min(total, Math.max(0, (words[j - 1].endSec + words[j].startSec) / 2));
    };
    for (const u of units) {
      u.start = boundary(k);
      k += u.words.length;
      u.end = Math.max(u.start, boundary(k));
    }
  }
  units[0].start = 0;
  units[units.length - 1].end = total;
  for (let i = 1; i < units.length; i++) units[i].start = units[i - 1].end;

  // Zero-width units (clamped or degenerate timings) fold into a neighbour.
  for (let i = 0; i < units.length && units.length > 1; ) {
    if (durOf(units[i]) > 1e-6) { i++; continue; }
    mergeAt(units, i < units.length - 1 ? i : i - 1);
    i = Math.max(0, i - 1);
  }

  const minSec = finite(input?.minSegmentSec) && input.minSegmentSec! > 0 ? Math.min(input.minSegmentSec!, TARGET_MAX_SEGMENT_SEC) : DEFAULT_MIN_SEGMENT_SEC;
  const maxSeg = finite(input?.maxSegments) && input.maxSegments! >= 1
    ? Math.floor(input.maxSegments!)
    : Math.max(1, Math.min(MAX_DEFAULT_SEGMENTS, Math.ceil(total / 2.4)));

  units = splitLong(units, minSec);
  mergeShort(units, minSec);
  capCount(units, maxSeg);

  const texts = units.map((u) => u.words.join(" "));
  let ctaIndex = -1;
  const last = units.length - 1;
  if (last >= 1 && hasCue(foldVietnamese(texts[last]), CTA_CUES)) {
    ctaIndex = last;
    if (last >= 2 && hasCue(foldVietnamese(texts[last - 1]), CTA_CUES)) ctaIndex = last - 1;
  }

  return units.map((u, i) => {
    const purpose = purposeFor(texts[i], i, units.length, ctaIndex);
    return {
      segmentId: `seg-${i + 1}`,
      index: i,
      text: texts[i],
      startSec: i === 0 ? 0 : round3(u.start),
      endSec: i === last ? total : round3(u.end),
      timingFromTts: fromTts,
      purpose,
      concepts: conceptsForText(texts[i], {
        topic: input.topic?.trim() || spoken || texts.join(" "),
        language,
        purpose,
        brandId: input.brandId,
        nicheId: input.nicheId,
      }),
    } satisfies NarrationSegment;
  }).map((s, i, all) => (i > 0 ? { ...s, startSec: all[i - 1].endSec } : s));
};
