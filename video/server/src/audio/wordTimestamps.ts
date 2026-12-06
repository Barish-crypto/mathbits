/**
 * Word/phrase timestamps — prefer edge-tts VTT when available, else proportional
 * grapheme-aware timeline across real TTS duration (VN diacritics preserved).
 */
import type { PhraseTimestamp, WordTimestamp } from "./types.js";
import { sanitizeSpokenScript, splitIntoCaptionChunks } from "../pipeline/subtitleTiming.js";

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
  if (words.length === 0 || !(durationSec > 0)) return [];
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
  maxChars = 28
): PhraseTimestamp[] {
  if (words.length === 0) return [];
  const phrases: PhraseTimestamp[] = [];
  let buf: WordTimestamp[] = [];
  let chars = 0;
  const flush = () => {
    if (!buf.length) return;
    phrases.push({
      text: buf.map((w) => w.word).join(" "),
      startSec: buf[0].startSec,
      endSec: buf[buf.length - 1].endSec,
      words: [...buf],
    });
    buf = [];
    chars = 0;
  };
  for (const w of words) {
    const next = chars + w.word.length + (chars ? 1 : 0);
    if (chars > 0 && next > maxChars) flush();
    buf.push(w);
    chars += w.word.length + (chars ? 1 : 0);
    if (/[.!?…]$/.test(w.word)) flush();
  }
  flush();
  return phrases;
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
  if (words && words.length > 0) return phrasesFromWords(words, 28);
  // Fall back to caption chunks with proportional timing
  const chunks = splitIntoCaptionChunks(script, 28);
  if (!chunks.length) return [];
  const weights = chunks.map((c) => Math.max(1, c.length));
  const sum = weights.reduce((a, b) => a + b, 0);
  let t = 0;
  return chunks.map((text, i) => {
    const dur = (weights[i] / sum) * durationSec;
    const start = t;
    const end = i === chunks.length - 1 ? durationSec : t + Math.max(0.6, dur);
    t = end;
    return { text, startSec: round3(start), endSec: round3(end) };
  });
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
