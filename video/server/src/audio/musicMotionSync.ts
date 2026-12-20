/**
 * Align epic BGM to animation / shot motion accents (music_only path).
 * Uses FFmpeg windowed RMS peaks — no invented beat grid when energy is measurable.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFFmpegCommand } from "../utils/platform.js";
import { clampMusicDurationSec } from "./musicLibrary.js";

const execFileAsync = promisify(execFile);

export interface MusicMotionSyncPlan {
  offsetSec: number;
  accentSec: number[];
  peakSec: number[];
  score: number;
  method: "beat_cache" | "rms_align" | "accent_grid";
}

/** Shot / step boundaries → accent times inside [0, duration). */
export function motionAccentTimes(
  sceneDurationsSec: number[],
  totalDurationSec: number
): number[] {
  const total = clampMusicDurationSec(totalDurationSec, 15);
  const accents = new Set<number>([0]);
  let t = 0;
  for (const raw of sceneDurationsSec) {
    const d =
      typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.min(raw, total) : 0;
    if (d <= 0) continue;
    if (d >= 2.4) accents.add(Number((t + d * 0.5).toFixed(3)));
    t += d;
    if (t < total - 0.15) accents.add(Number(t.toFixed(3)));
  }
  // Dense fallback when only one long board: pulse every ~1.7s (algo teaching beat).
  if (accents.size < 3 && total >= 4) {
    const step = Math.min(1.7, Math.max(0.9, total / 8));
    for (let x = step; x < total - 0.2; x += step) accents.add(Number(x.toFixed(3)));
  }
  return [...accents].filter((a) => a >= 0 && a < total - 0.05).sort((a, b) => a - b);
}

function parseAstAtsMetadata(text: string): Array<{ t: number; rmsDb: number }> {
  const rows: Array<{ t: number; rmsDb: number }> = [];
  let t = 0;
  for (const line of text.split(/\r?\n/)) {
    const pts = line.match(/pts_time:([0-9.]+)/);
    if (pts) t = Number(pts[1]);
    const rms = line.match(/lavfi\.astats\.Overall\.RMS_level=(-?[0-9.]+)/);
    if (rms && Number.isFinite(t)) {
      const rmsDb = Number(rms[1]);
      if (Number.isFinite(rmsDb)) rows.push({ t, rmsDb });
    }
  }
  return rows;
}

/** Local maxima of windowed RMS (dB). Empty when probe fails. */
export async function detectMusicEnergyPeaks(
  audioPath: string,
  opts?: { windowSec?: number; maxPeaks?: number; minGapSec?: number }
): Promise<number[]> {
  if (!audioPath || !fs.existsSync(audioPath)) return [];
  const windowSec = Math.max(0.12, Math.min(0.5, opts?.windowSec ?? 0.22));
  const maxPeaks = Math.max(4, Math.min(48, opts?.maxPeaks ?? 24));
  const minGap = Math.max(0.25, opts?.minGapSec ?? 0.45);
  // Basename-only metadata file — FFmpeg filtergraph treats `:` in Windows paths as option sep.
  const metaDir = os.tmpdir();
  const metaName = `mathbits-music-peaks-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`;
  const metaPath = path.join(metaDir, metaName);
  const ffmpeg = getFFmpegCommand();
  try {
    await execFileAsync(
      ffmpeg,
      [
        "-hide_banner",
        "-nostats",
        "-i",
        path.resolve(audioPath),
        "-af",
        `astats=metadata=1:reset=${windowSec},ametadata=mode=print:file=${metaName}`,
        "-f",
        "null",
        "-",
      ],
      { timeout: 120_000, maxBuffer: 8 * 1024 * 1024, cwd: metaDir }
    );
  } catch {
    try {
      if (fs.existsSync(metaPath)) fs.unlinkSync(metaPath);
    } catch {
      /* ignore */
    }
    return [];
  }
  let text = "";
  try {
    text = fs.readFileSync(metaPath, "utf8");
  } finally {
    try {
      fs.unlinkSync(metaPath);
    } catch {
      /* ignore */
    }
  }
  const series = parseAstAtsMetadata(text);
  if (series.length < 4) return [];

  const levels = series.map((r) => r.rmsDb);
  const sorted = levels.slice().sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? -40;
  const threshold = median + 4; // dB above typical bed

  const candidates: Array<{ t: number; rmsDb: number }> = [];
  for (let i = 1; i < series.length - 1; i++) {
    const cur = series[i]!;
    const prev = series[i - 1]!;
    const next = series[i + 1]!;
    if (cur.rmsDb >= threshold && cur.rmsDb >= prev.rmsDb && cur.rmsDb >= next.rmsDb) {
      candidates.push(cur);
    }
  }
  candidates.sort((a, b) => b.rmsDb - a.rmsDb);

  const picked: number[] = [];
  for (const c of candidates) {
    if (picked.some((p) => Math.abs(p - c.t) < minGap)) continue;
    picked.push(c.t);
    if (picked.length >= maxPeaks) break;
  }
  return picked.sort((a, b) => a - b);
}

export function scoreMusicOffset(
  peaksSec: number[],
  accentsSec: number[],
  offsetSec: number
): number {
  if (!accentsSec.length) return 0;
  if (!peaksSec.length) return 0;
  let score = 0;
  for (const a of accentsSec) {
    const musicT = a + offsetSec;
    let best = Infinity;
    for (const p of peaksSec) {
      const d = Math.abs(p - musicT);
      if (d < best) best = d;
    }
    // Tight hits (<120ms) score highest; ignore >0.55s.
    if (best > 0.55) continue;
    score += 1 / (1 + best * 6);
  }
  return score / accentsSec.length;
}

/** Search start offset so music energy peaks land on motion accents. */
export function pickMusicStartOffset(
  peaksSec: number[],
  accentsSec: number[],
  opts?: { maxOffsetSec?: number; stepSec?: number }
): { offsetSec: number; score: number } {
  const maxOffset = Math.max(1, Math.min(16, opts?.maxOffsetSec ?? 10));
  const step = Math.max(0.04, Math.min(0.2, opts?.stepSec ?? 0.08));
  if (!peaksSec.length || !accentsSec.length) {
    return { offsetSec: 0, score: 0 };
  }
  let bestOffset = 0;
  let bestScore = -1;
  for (let o = 0; o <= maxOffset + 1e-9; o += step) {
    const s = scoreMusicOffset(peaksSec, accentsSec, Number(o.toFixed(3)));
    if (s > bestScore) {
      bestScore = s;
      bestOffset = Number(o.toFixed(3));
    }
  }
  return { offsetSec: bestOffset, score: bestScore };
}

function volumeAutomationFilter(accentSec: number[], durationSec: number): string {
  return buildAccentVolumeFilter(accentSec, durationSec);
}

/**
 * Scene-rhythm volume automation for the music bed (lane 18 feedback:
 * generic bed must push the payoff, not just loop). Soft punch on every
 * scene accent, a short pre-payoff dip for contrast, then a strong hit
 * exactly at payoff. Pure string builder, unit-testable.
 */
export function buildAccentVolumeFilter(
  accentSec: number[],
  durationSec: number,
  payoffSec?: number | null
): string {
  const d = clampMusicDurationSec(durationSec);
  const bits: string[] = ["1"];
  for (const a of accentSec) {
    if (a < 0.05 || a > d - 0.15) continue;
    if (payoffSec != null && Math.abs(a - payoffSec) < 0.3) continue;
    const t0 = Math.max(0, a - 0.04).toFixed(3);
    const t1 = Math.min(d, a + 0.14).toFixed(3);
    bits.push(`0.18*between(t\\,${t0}\\,${t1})`);
  }
  if (payoffSec != null && payoffSec > 0.8 && payoffSec < d - 0.2) {
    const dip0 = (payoffSec - 0.65).toFixed(3);
    const dip1 = (payoffSec - 0.05).toFixed(3);
    const hit1 = Math.min(d, payoffSec + 0.45).toFixed(3);
    // Dip to ~55% before payoff, then +45% hit on the reveal.
    bits.push(`-0.45*between(t\\,${dip0}\\,${dip1})`);
    bits.push(`0.45*between(t\\,${payoffSec.toFixed(3)}\\,${hit1})`);
  }
  return `volume='${bits.join("+")}':eval=frame`;
}

/**
 * Precomputed beat grid from the offline librosa sidecar
 * (tools/music_beats/beat_cache.py → data/music/beats.json). Reading a
 * cache keeps the render path dependency-free; returns [] when the track
 * has no cache entry so callers fall back to RMS peaks.
 */
export function loadCachedBeatTimes(musicPath: string): number[] {
  try {
    const base = path.basename(musicPath).toLowerCase();
    const idMatch = base.match(/_(\d+)\.[a-z0-9]+$/);
    const dirs = [
      path.dirname(path.resolve(musicPath)),
      path.resolve(path.dirname(musicPath), ".."),
      path.resolve(process.cwd(), "data", "music"),
    ];
    for (const dir of dirs) {
      const cachePath = path.join(dir, "beats.json");
      if (!fs.existsSync(cachePath)) continue;
      const parsed = JSON.parse(fs.readFileSync(cachePath, "utf8")) as {
        tracks?: Array<{ file?: string; beatTimesSec?: number[] }>;
      };
      const track = (parsed.tracks ?? []).find((t) => {
        const f = String(t.file ?? "").toLowerCase();
        return f === base || (idMatch !== null && f.endsWith(`_${idMatch[1]}.mp3`));
      });
      const beats = (track?.beatTimesSec ?? []).filter(
        (t) => typeof t === "number" && Number.isFinite(t) && t >= 0
      );
      if (beats.length >= 3) return beats;
    }
  } catch {
    /* cache is an optimization, never a render blocker */
  }
  return [];
}

export async function buildMusicMotionSyncPlan(
  musicPath: string,
  accentSec: number[]
): Promise<MusicMotionSyncPlan> {
  const beats = loadCachedBeatTimes(musicPath);
  if (beats.length >= 3 && accentSec.length >= 2) {
    const picked = pickMusicStartOffset(beats, accentSec);
    return {
      offsetSec: picked.offsetSec,
      accentSec,
      peakSec: beats,
      score: picked.score,
      method: "beat_cache",
    };
  }
  const peaks = await detectMusicEnergyPeaks(musicPath);
  if (peaks.length >= 3 && accentSec.length >= 2) {
    const picked = pickMusicStartOffset(peaks, accentSec);
    return {
      offsetSec: picked.offsetSec,
      accentSec,
      peakSec: peaks,
      score: picked.score,
      method: "rms_align",
    };
  }
  return {
    offsetSec: 0,
    accentSec,
    peakSec: peaks,
    score: 0,
    method: "accent_grid",
  };
}

/**
 * Loop/trim bed from aligned offset and punch volume on motion accents.
 */
export async function renderMotionSyncedMusic(
  srcPath: string,
  outPath: string,
  durationSec: number,
  accentSec: number[],
  opts?: { plan?: MusicMotionSyncPlan }
): Promise<{ localPath: string; plan: MusicMotionSyncPlan }> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const plan = opts?.plan ?? (await buildMusicMotionSyncPlan(srcPath, accentSec));
  const fadeOutSt = Math.max(0.5, d - 1.2);
  const vol = volumeAutomationFilter(plan.accentSec, d);
  const ffmpeg = getFFmpegCommand();
  // `-ss` + `-stream_loop -1` hangs ffmpeg forever; apply the offset as an atrim filter instead.
  const offsetSec = Number.isFinite(plan.offsetSec) && plan.offsetSec > 0 ? plan.offsetSec : 0;
  const offsetFilter = offsetSec > 0 ? `atrim=start=${offsetSec.toFixed(3)},asetpts=PTS-STARTPTS,` : "";
  const af = `${offsetFilter}${vol},afade=t=in:st=0:d=0.25,afade=t=out:st=${fadeOutSt}:d=1.1,loudnorm=I=-14:TP=-1.5:LRA=11`;
  await execFileAsync(ffmpeg, [
    "-y",
    "-stream_loop",
    "-1",
    "-i",
    srcPath,
    "-t",
    String(d),
    "-af",
    af,
    "-c:a",
    "libmp3lame",
    "-q:a",
    "4",
    outPath,
  ]);
  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 500) {
    throw new Error("motion-synced music render failed");
  }
  return { localPath: outPath, plan };
}
