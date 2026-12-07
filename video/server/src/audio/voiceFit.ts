/**
 * Fit a mildly long voiceover into the render timeline by speeding it up (atempo)
 * instead of letting the render cap cut the last words off.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";
import type { PhraseTimestamp, VoiceRenderResult, WordTimestamp } from "./types.js";

const execFileAsync = promisify(execFile);

/** Above ~12% faster, edge-tts Vietnamese starts to sound rushed. */
export const MAX_VOICE_TEMPO = 1.12;
/** Below this the overshoot is inside encode slack — leave the voice untouched. */
export const MIN_VOICE_TEMPO = 1.01;

/** atempo factor that brings `voiceSec` to `timelineSec`, capped; null when no fit is needed. */
export function voiceTempoForFit(voiceSec: number, timelineSec: number, maxTempo = MAX_VOICE_TEMPO): number | null {
  if (!(Number.isFinite(voiceSec) && voiceSec > 0 && Number.isFinite(timelineSec) && timelineSec > 0)) return null;
  const ratio = voiceSec / timelineSec;
  if (ratio < MIN_VOICE_TEMPO) return null;
  return Math.round(Math.min(maxTempo, ratio) * 1e4) / 1e4;
}

function scaleWord(w: WordTimestamp, tempo: number): WordTimestamp {
  return { ...w, startSec: w.startSec / tempo, endSec: w.endSec / tempo };
}

function scalePhrase(p: PhraseTimestamp, tempo: number): PhraseTimestamp {
  const out: PhraseTimestamp = { ...p, startSec: p.startSec / tempo, endSec: p.endSec / tempo };
  if (p.words) out.words = p.words.map((w) => scaleWord(w, tempo));
  return out;
}

/** Word/phrase timestamps after the voice is played `tempo`× faster. */
export function scaleVoiceTimings<T extends Pick<VoiceRenderResult, "phrases" | "words">>(voice: T, tempo: number): T {
  return {
    ...voice,
    phrases: (voice.phrases ?? []).map((p) => scalePhrase(p, tempo)),
    words: (voice.words ?? []).map((w) => scaleWord(w, tempo)),
  };
}

export async function applyVoiceTempo(inputPath: string, outputPath: string, tempo: number): Promise<void> {
  await execFileAsync(
    getFFmpegCommand(),
    ["-y", "-v", "error", "-i", inputPath, "-filter:a", `atempo=${tempo}`, "-c:a", "libmp3lame", "-q:a", "2", outputPath],
    { timeout: 120_000 }
  );
}
