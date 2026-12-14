/**
 * SRT timing audit for M8.11 final verification.
 * Parses real subtitle blocks and compares cue ends with media duration.
 */
export interface SubtitleTimingInfo {
  cueCount: number;
  malformedCues: number;
  emptyCues: number;
  lastCueEndSec: number;
  expectedDurationSec: number;
  actualDurationSec: number;
  cuesPastDuration: boolean;
  maxCueEndSec: number;
}

const TIMESTAMP_RE =
  /(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})/;

function timestampToSec(h: string, m: string, s: string, ms: string): number {
  const millis = Number(ms.padEnd(3, "0"));
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + millis / 1000;
}

export function analyzeSubtitleTiming(
  srtText: string,
  expectedDurationSec: number,
  actualDurationSec: number
): SubtitleTimingInfo {
  const blocks = srtText.replace(/^\uFEFF/, "").split(/\r?\n\s*\r?\n/);
  let cueCount = 0;
  let malformedCues = 0;
  let emptyCues = 0;
  let maxCueEndSec = 0;

  for (const rawBlock of blocks) {
    const lines = rawBlock.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines.length === 0) continue;
    const timeIndex = lines.findIndex((line) => TIMESTAMP_RE.test(line));
    if (timeIndex === -1) {
      malformedCues++;
      continue;
    }
    const match = TIMESTAMP_RE.exec(lines[timeIndex]!);
    if (!match) {
      malformedCues++;
      continue;
    }
    const start = timestampToSec(match[1]!, match[2]!, match[3]!, match[4]!);
    const end = timestampToSec(match[5]!, match[6]!, match[7]!, match[8]!);
    const text = lines.slice(timeIndex + 1).join(" ").trim();
    if (text.length === 0) emptyCues++;
    cueCount++;
    maxCueEndSec = Math.max(maxCueEndSec, end);
    if (start >= end) malformedCues++;
  }

  return {
    cueCount,
    malformedCues,
    emptyCues,
    lastCueEndSec: Number(maxCueEndSec.toFixed(3)),
    expectedDurationSec: Number(expectedDurationSec.toFixed(3)),
    actualDurationSec: Number(actualDurationSec.toFixed(3)),
    cuesPastDuration: maxCueEndSec > actualDurationSec + 0.5,
    maxCueEndSec: Number(maxCueEndSec.toFixed(3)),
  };
}