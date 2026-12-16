/**
 * Music bed tự dựng + ducking thật (gói hub 16883a74, Abigail phán
 * 2026-12-16 trên bản full b442987: chưa có music nền, giọng không
 * trùng ảnh, Piper nghe rất tệ; chuẩn tham chiếu 3Blue1Brown).
 *
 * Bed là pad hợp âm sinh bằng ffmpeg lavfi sine (không bản quyền,
 * không tải ngoài, không phụ thuộc thư viện nhạc có thể vắng file).
 * Ducking dùng sidechaincompress lấy giọng làm tín hiệu nén: nhạc
 * tự hạ khi có lời và nổi lên ở khoảng ngắt, thay cho volume cố
 * định cũ (nhạc hoặc át lời hoặc gần như không nghe thấy).
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getFFmpegCommand } from "../utils/platform.js";

const execFileAsync = promisify(execFile);

/** Vòng hợp âm Am – F – C – G, mỗi hợp âm 4 giây, pad ấm trầm. */
export const CALM_BED_CHORDS_HZ: readonly (readonly number[])[] = [
  [110.0, 164.81, 220.0, 261.63], // Am: A2 E3 A3 C4
  [87.31, 130.81, 174.61, 220.0], // F:  F2 C3 F3 A3
  [98.0, 146.83, 196.0, 261.63], // C/G bass: G2 D3 G3 C4
  [98.0, 123.47, 196.0, 246.94], // G:  G2 B2 G3 B3
] as const;
export const CALM_BED_CHORD_SEC = 4;
/** Mức bed trước ducking. Đo thật 2026-12-16: threshold 0.05/ratio 3 + base x1.5 ở exporter cho bed dưới thoại ~-36,5 dB mean (thoại ~-16,6), đuôi nhạc nghe rõ sau khi thoại dứt — nghe thấy nhạc mà không át lời. Ratio 10/threshold 0.015 cũ dìm bed xuống -57 dB, coi như không nhạc. */
export const CALM_BED_BASE_VOLUME = 0.5;
export const DUCK_THRESHOLD = 0.05;
export const DUCK_RATIO = 3;
export const DUCK_ATTACK_MS = 15;
export const DUCK_RELEASE_MS = 450;

export interface ProceduralBedResult {
  localPath: string;
  provider: "ffmpeg_local_procedural";
  title: string;
  license: string;
  durationSec: number;
}

/**
 * Filter lavfi sinh bed: mỗi nốt một sine có envelope fade theo hợp
 * âm, trộn rồi lowpass cho ấm. Thuần hàm để test được.
 */
export function buildProceduralCalmBedFilter(durationSec: number): string {
  const dur = Math.max(1, durationSec);
  const branches: string[] = [];
  const labels: string[] = [];
  const chordCount = Math.ceil(dur / CALM_BED_CHORD_SEC);
  for (let c = 0; c < chordCount; c++) {
    const chord = CALM_BED_CHORDS_HZ[c % CALM_BED_CHORDS_HZ.length]!;
    const start = c * CALM_BED_CHORD_SEC;
    const len = Math.min(CALM_BED_CHORD_SEC + 0.8, dur - start + 0.8);
    chord.forEach((freq, n) => {
      const lbl = `[bed${c}_${n}]`;
      const gain = n === 0 ? 0.5 : 0.32;
      branches.push(
        `sine=frequency=${freq}:sample_rate=48000:duration=${len.toFixed(2)},` +
          `volume=${gain},afade=t=in:st=0:d=0.9,afade=t=out:st=${Math.max(0.1, len - 1.1).toFixed(2)}:d=1.1,` +
          `adelay=${Math.round(start * 1000)}|${Math.round(start * 1000)},aformat=channel_layouts=stereo${lbl}`
      );
      labels.push(lbl);
    });
  }
  return (
    `${branches.join(";")};${labels.join("")}` +
    `amix=inputs=${labels.length}:normalize=0,lowpass=f=1400,volume=${CALM_BED_BASE_VOLUME},` +
    `atrim=0:${dur.toFixed(3)},afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0.1, dur - 1.2).toFixed(2)}:d=1.2[bed]`
  );
}

export async function renderProceduralCalmMusicBed(
  outPath: string,
  durationSec: number
): Promise<ProceduralBedResult> {
  const dur = Math.max(1, durationSec);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  await execFileAsync(
    getFFmpegCommand(),
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=48000:cl=stereo",
      "-filter_complex",
      buildProceduralCalmBedFilter(dur),
      "-map",
      "[bed]",
      "-t",
      dur.toFixed(3),
      "-codec:a",
      "libmp3lame",
      "-b:a",
      "160k",
      "-ar",
      "48000",
      "-ac",
      "2",
      outPath,
    ],
    { timeout: 120_000, windowsHide: true }
  );
  const bytes = fs.statSync(outPath).size;
  if (bytes <= 0) throw new Error(`procedural music bed empty: ${outPath}`);
  return {
    localPath: outPath,
    provider: "ffmpeg_local_procedural",
    title: "MathBits calm pad Am-F-C-G (tự dựng)",
    license: "self-generated, no third-party rights",
    durationSec: dur,
  };
}

/**
 * Filter trộn giọng + nhạc với sidechain ducking thật.
 * Đầu vào: [musicInputIndex:a] nhạc, [voiceInputIndex:a] giọng.
 * Ra: [aout] đã qua loudnormFilter (truyền từ loudness.ts).
 */
export function buildDuckedVoiceMusicFilter(opts: {
  musicInputIndex: number;
  voiceInputIndex: number;
  durationSec: number;
  loudnormFilter: string;
  musicBaseVolume?: number;
  sfxFilter?: string | null;
}): string {
  const dur = Math.max(0.1, opts.durationSec).toFixed(3);
  const fadeOutDur = Math.min(0.8, Math.max(0.2, opts.durationSec * 0.12));
  const fadeOutSt = Math.max(0.1, opts.durationSec - fadeOutDur).toFixed(2);
  const musicVol = (opts.musicBaseVolume ?? 1).toFixed(2);
  const parts = [
    `[${opts.voiceInputIndex}:a]volume=1.0,apad=whole_dur=${dur},asplit=2[vo][sc]`,
    `[${opts.musicInputIndex}:a]volume=${musicVol},afade=t=in:st=0:d=0.35,` +
      `afade=t=out:st=${fadeOutSt}:d=${fadeOutDur.toFixed(2)},apad=whole_dur=${dur}[bgm0]`,
    `[bgm0][sc]sidechaincompress=threshold=${DUCK_THRESHOLD}:ratio=${DUCK_RATIO}:` +
      `attack=${DUCK_ATTACK_MS}:release=${DUCK_RELEASE_MS}:makeup=1[bgm]`,
  ];
  let mixInputs = "[bgm][vo]";
  let mixCount = 2;
  if (opts.sfxFilter) {
    parts.push(opts.sfxFilter);
    mixInputs += "[sfx]";
    mixCount = 3;
  }
  parts.push(
    `${mixInputs}amix=inputs=${mixCount}:duration=first:dropout_transition=0:normalize=0,${opts.loudnormFilter}[aout]`
  );
  return parts.join(";");
}

export interface VisualSyncEvent {
  sceneId?: string;
  segmentId: string;
  phraseIndex: number;
  startSec: number;
  endSec: number;
  text: string;
  /** Segment boundaries are measured; phrase splits inside a segment are token-proportional estimates. */
  timingSource: "measured_segment" | "estimated_phrase";
}

/** Tách câu thành cụm nghĩa theo dấu phẩy/chấm phẩy/gạch nối, không vỡ cụm danh từ. */
export function splitNarrationPhrases(text: string): string[] {
  const parts = text
    .split(/(?<=[,;:—–])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length ? parts : [text.trim()].filter(Boolean);
}

/**
 * Visual events mức câu/cụm để hình bám lời (chuẩn 3Blue1Brown):
 * mỗi cụm có timestamp narration; Visual gắn chuyển động vào các
 * mốc này thay vì chia đều theo cảnh.
 */
export function buildVisualSyncEvents(
  entries: Array<{
    segmentId: string;
    sceneId?: string;
    displayText: string;
    startSec: number;
    endSec: number;
  }>
): VisualSyncEvent[] {
  const events: VisualSyncEvent[] = [];
  for (const entry of entries) {
    const phrases = splitNarrationPhrases(entry.displayText);
    const totalTokens = Math.max(
      1,
      phrases.reduce((sum, p) => sum + p.split(/\s+/).filter(Boolean).length, 0)
    );
    const span = Math.max(0, entry.endSec - entry.startSec);
    let cursor = entry.startSec;
    phrases.forEach((phrase, index) => {
      const tokens = phrase.split(/\s+/).filter(Boolean).length;
      const isLast = index === phrases.length - 1;
      const end = isLast ? entry.endSec : cursor + (span * tokens) / totalTokens;
      events.push({
        sceneId: entry.sceneId,
        segmentId: entry.segmentId,
        phraseIndex: index,
        startSec: Number(cursor.toFixed(3)),
        endSec: Number(end.toFixed(3)),
        text: phrase,
        timingSource: phrases.length === 1 ? "measured_segment" : "estimated_phrase",
      });
      cursor = end;
    });
  }
  return events;
}
