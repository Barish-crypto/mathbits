/**
 * Word/phrase timestamps — prefer edge-tts VTT when available, else proportional
 * grapheme-aware timeline across real TTS duration (VN diacritics preserved).
 * VP-42: VN phrase-safe packing (do not split "thay vì" / "quy tắc" / …).
 */
import type { PhraseTimestamp, WordTimestamp } from "./types.js";
import {
  enforceMinCueDwell,
  sanitizeSpokenScript,
  splitIntoCaptionChunks,
  SUBTITLE_DEFAULT_MAX_CHARS,
  SUBTITLE_DEFAULT_MIN_CUE_SEC,
} from "../pipeline/subtitleTiming.js";
import { endsWithBrokenViPair, localizeCaptionLoanwords, protectViPhrases, releaseViPhrases } from "../pipeline/viCaption.js";

/** Grapheme-ish weight: keep Vietnamese combining marks attached. */
export function tokenizeWords(text: string): string[] {
  return sanitizeSpokenScript(text)
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
}

export function proportionalWordTimestamps(
  script: string,
  durationSec: number
): WordTimestamp[] {
  const words = tokenizeWords(script);
  if (words.length === 0 || !Number.isFinite(durationSec) || durationSec <= 0) return [];
  const weights = words.map((w) => Math.max(1, [...w].length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  const out: WordTimestamp[] = [];
  for (let i = 0; i < words.length; i++) {
    const dur = (weights[i] / sum) * durationSec;
    const start = t;
    const end = i === words.length - 1 ? durationSec : t + dur;
    out.push({ word: words[i], startSec: round3(start), endSec: round3(end) });
    t = end;
  }
  return out;
}

export function phrasesFromWords(
  words: WordTimestamp[],
  maxChars = SUBTITLE_DEFAULT_MAX_CHARS
): PhraseTimestamp[] {
  if (words.length === 0) return [];
  const cap =
    typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars >= 8
      ? maxChars
      : SUBTITLE_DEFAULT_MAX_CHARS;
  const phrases: PhraseTimestamp[] = [];
  let buf: WordTimestamp[] = [];
  const textOf = (ws: WordTimestamp[]) => ws.map((w) => w.word).join(" ");
  const flush = () => {
    if (!buf.length) return;
    phrases.push({
      text: localizeCaptionLoanwords(textOf(buf)),
      startSec: buf[0].startSec,
      endSec: buf[buf.length - 1].endSec,
      words: [...buf],
    });
    buf = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const tentative = buf.length ? `${textOf(buf)} ${w.word}` : w.word;
    const nextLen = releaseViPhrases(tentative).length;
    if (buf.length > 0 && nextLen > cap) {
      // Never flush leaving a dangling keep-pair left half — current w is the right half
      if (endsWithBrokenViPair(textOf(buf))) {
        buf.push(w);
        flush();
        continue;
      }
      flush();
    }
    buf.push(w);
    const glued = protectViPhrases(textOf(buf));
    const atBudget = releaseViPhrases(textOf(buf)).length >= cap;
    if (/[.!?…]$/.test(w.word)) flush();
    else if (atBudget && !endsWithBrokenViPair(textOf(buf)) && !glued.endsWith("\u00a0")) flush();
  }
  flush();
  // If a cue still ends mid-pair, merge it with the next cue
  for (let i = 0; i < phrases.length - 1; ) {
    if (endsWithBrokenViPair(phrases[i].text)) {
      const cur = phrases[i];
      const nxt = phrases[i + 1];
      phrases.splice(i, 2, {
        text: localizeCaptionLoanwords(`${cur.text} ${nxt.text}`.replace(/\s+/g, " ").trim()),
        startSec: cur.startSec,
        endSec: nxt.endSec,
        words: [...(cur.words || []), ...(nxt.words || [])],
      });
      continue;
    }
    i++;
  }
  // VP-90: merge flash-length phrases so burn-in is readable
  const dwellMerged = enforceMinCueDwell(
    phrases.map((p) => ({ text: p.text, startSec: p.startSec, endSec: p.endSec })),
    SUBTITLE_DEFAULT_MIN_CUE_SEC,
    cap
  );
  if (!dwellMerged.length) return phrases;
  return dwellMerged.map((c) => ({
    text: c.text,
    startSec: c.startSec,
    endSec: c.endSec,
  }));
}

/** Parse simple WebVTT cues into phrase timestamps. */
export function parseVttPhrases(vtt: string): PhraseTimestamp[] {
  const lines = vtt.replace(/\r/g, "").split("\n");
  const cues: PhraseTimestamp[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(
      /(\d{2}):(\d{2}):(\d{2})\.(\d{3})\s+-->\s+(\d{2}):(\d{2}):(\d{2})\.(\d{3})/
    );
    if (!m) continue;
    const start =
      Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
    const end =
      Number(m[5]) * 3600 + Number(m[6]) * 60 + Number(m[7]) + Number(m[8]) / 1000;
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) continue;
    const textLines: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (!lines[j].trim() || lines[j].includes("-->")) break;
      if (/^\d+$/.test(lines[j].trim())) continue;
      textLines.push(lines[j].trim());
    }
    const text = textLines.join(" ").replace(/<[^>]+>/g, "").trim();
    if (text) cues.push({ text, startSec: round3(start), endSec: round3(end) });
  }
  return cues;
}

export function buildSyncedSubtitleCues(
  script: string,
  durationSec: number,
  words?: WordTimestamp[]
): PhraseTimestamp[] {
  if (words && words.length > 0) return phrasesFromWords(words, SUBTITLE_DEFAULT_MAX_CHARS);
  // Fall back to caption chunks with proportional timing
  const chunks = splitIntoCaptionChunks(script, SUBTITLE_DEFAULT_MAX_CHARS);
  if (!chunks.length) return [];
  const total = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0;
  if (!(total > 0)) return [];
  const maxCues = Math.max(2, Math.floor(total / SUBTITLE_DEFAULT_MIN_CUE_SEC));
  let chunkList = chunks;
  if (chunkList.length > maxCues) {
    const merged: string[] = [];
    const group = Math.ceil(chunkList.length / maxCues);
    for (let i = 0; i < chunkList.length; i += group) {
      merged.push(chunkList.slice(i, i + group).join(" "));
    }
    chunkList = merged;
  }
  const weights = chunkList.map((c) => Math.max(1, c.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  const raw = chunkList.map((text, i) => {
    const dur = (weights[i] / sum) * total;
    const start = t;
    const end =
      i === chunkList.length - 1
        ? total
        : t + Math.max(SUBTITLE_DEFAULT_MIN_CUE_SEC, dur);
    t = end;
    return { text, startSec: round3(start), endSec: round3(end) };
  });
  return enforceMinCueDwell(raw, SUBTITLE_DEFAULT_MIN_CUE_SEC, SUBTITLE_DEFAULT_MAX_CHARS);
}

function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}
