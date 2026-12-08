/**
 * Free local BGM/SFX beds via FFmpeg lavfi — commercial-safe project-owned assets.
 * No scraped loops; attribution always recorded.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../utils/platform.js";
import type {
  AudioAttribution,
  ContentAudioMood,
  FreeAudioMode,
  MusicRenderResult,
  SfxPlan,
} from "./types.js";

const execFileAsync = promisify(execFile);

function attribution(title: string): AudioAttribution {
  return {
    provider: "ffmpeg_local",
    title,
    author: "AI Reel Factory",
    license: "Generated locally (FFmpeg lavfi) — project-owned, free commercial use in this product",
    commercialUse: true,
    fetchedAt: new Date().toISOString(),
  };
}

/** lavfi duration — NaN/≤0 → fallback (never pass duration=NaN to ffmpeg). */
export function clampMusicDurationSec(durationSec: number, fallback = 15): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 15;
  return typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
    ? durationSec
    : fb;
}

/** Short SFX lavfi duration — NaN/Infinity → safe 0.12–1.2s window. */
export function clampSfxDurationSec(durationSec: number, fallback = 0.35): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 0.35;
  const raw =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : fb;
  return Math.min(1.2, Math.max(0.12, raw));
}

function bedFilter(mood: ContentAudioMood, durationSec: number): string {
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const fadeOutSt = Math.max(0.5, d - 1.5);
  switch (mood) {
    case "epic_trend":
      // Primary music-only bed: pulsing bass + fifth + pad + shimmer + soft noise drive.
      // Chains must be `;`-separated labeled graphs for -filter_complex.
      return [
        `sine=frequency=55:sample_rate=44100:duration=${d},tremolo=f=2:d=0.85,volume=0.62[bass]`,
        `sine=frequency=82.5:sample_rate=44100:duration=${d},tremolo=f=2:d=0.7,volume=0.34[fifth]`,
        `sine=frequency=110:sample_rate=44100:duration=${d},tremolo=f=2:d=0.55,volume=0.3[sub]`,
        `sine=frequency=220:sample_rate=44100:duration=${d},tremolo=f=1:d=0.4,volume=0.18[pad]`,
        `sine=frequency=330:sample_rate=44100:duration=${d},tremolo=f=0.5:d=0.3,volume=0.1[air]`,
        `sine=frequency=440:sample_rate=44100:duration=${d},tremolo=f=4:d=0.28,volume=0.09[hi]`,
        `anoisesrc=color=pink:sample_rate=44100:duration=${d},highpass=f=180,lowpass=f=2800,volume=0.05[drive]`,
        `[bass][fifth][sub][pad][air][hi][drive]amix=inputs=7:duration=longest:normalize=0,highpass=f=40,lowpass=f=7000,afade=t=in:st=0:d=0.3,afade=t=out:st=${fadeOutSt}:d=1.2,volume=1.25[aout]`,
      ].join(";");
    case "tech_focus":
      return `sine=frequency=110:sample_rate=44100:duration=${d},volume=0.05[a0];sine=frequency=165:sample_rate=44100:duration=${d},volume=0.035[a1];sine=frequency=220:sample_rate=44100:duration=${d},volume=0.02[a2];[a0][a1][a2]amix=inputs=3:duration=longest,lowpass=f=1200,volume=0.7[aout]`;
    case "product_bright":
      return `sine=frequency=196:sample_rate=44100:duration=${d},volume=0.04[a0];sine=frequency=247:sample_rate=44100:duration=${d},volume=0.03[a1];sine=frequency=294:sample_rate=44100:duration=${d},volume=0.02[a2];[a0][a1][a2]amix=inputs=3:duration=longest,highpass=f=80,lowpass=f=2500,volume=0.65[aout]`;
    case "energetic_hook":
      return `sine=frequency=98:sample_rate=44100:duration=${d},volume=0.05[a0];sine=frequency=147:sample_rate=44100:duration=${d},volume=0.04[a1];sine=frequency=196:sample_rate=44100:duration=${d},volume=0.025[a2];[a0][a1][a2]amix=inputs=3:duration=longest,volume=0.75[aout]`;
    case "curious_learn":
    case "calm_facts":
    default:
      return `sine=frequency=130.8:sample_rate=44100:duration=${d},volume=0.04[a0];sine=frequency=164.8:sample_rate=44100:duration=${d},volume=0.03[a1];sine=frequency=196:sample_rate=44100:duration=${d},volume=0.02[a2];[a0][a1][a2]amix=inputs=3:duration=longest,lowpass=f=900,afade=t=in:st=0:d=1.2,afade=t=out:st=${fadeOutSt}:d=1.4,volume=0.6[aout]`;
  }
}

/** Local royalty-free drops: put .mp3/.wav in data/music (prefer names with epic/trend/cinematic). */
export function resolveLocalMusicDir(): string {
  const fromEnv = String(process.env.FREE_MUSIC_DIR || "").trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), "data", "music");
}

export function listLocalMusicFiles(dir = resolveLocalMusicDir()): string[] {
  try {
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f))
      .map((f) => path.join(dir, f));
  } catch {
    return [];
  }
}

function scoreLocalMusic(filePath: string): number {
  const n = path.basename(filePath).toLowerCase();
  let s = 0;
  if (/epic|cinematic|trailer|hero|powerful|hung|trend|viral|phonk|drift|bass/.test(n)) s += 5;
  if (/algo|tech|focus|calm|soft|lofi|ambient/.test(n)) s -= 1;
  return s;
}

/** Prefer "epic/trend" filenames; fall back to any local track. */
export function pickLocalTrendMusic(dir = resolveLocalMusicDir()): string | null {
  const files = listLocalMusicFiles(dir);
  if (!files.length) return null;
  return files.slice().sort((a, b) => scoreLocalMusic(b) - scoreLocalMusic(a) || a.localeCompare(b))[0] || null;
}

export async function copyOrLoopMusicToDuration(
  srcPath: string,
  outPath: string,
  durationSec: number
): Promise<MusicRenderResult> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const fadeOutSt = Math.max(0.5, d - 1.2);
  await execFileAsync(ffmpeg, [
    "-y",
    "-stream_loop",
    "-1",
    "-i",
    srcPath,
    "-t",
    String(d),
    "-af",
    `afade=t=in:st=0:d=0.25,afade=t=out:st=${fadeOutSt}:d=1.1,loudnorm=I=-14:TP=-1.5:LRA=11`,
    "-c:a",
    "libmp3lame",
    "-q:a",
    "4",
    outPath,
  ]);
  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 500) {
    throw new Error("local music render failed");
  }
  return {
    localPath: outPath,
    provider: "local_music",
    durationSec: d,
    mood: "epic_trend",
    attribution: {
      provider: "local_music",
      title: path.basename(srcPath),
      author: "project data/music",
      license: "User-supplied local track — ensure license before publish",
      commercialUse: false,
      fetchedAt: new Date().toISOString(),
    },
  };
}

/**
 * Primary music for music-only reels:
 * Epidemic Sound (MCP) → local data/music → generated epic_trend bed.
 */
export async function resolveTrendEpicMusic(
  outPath: string,
  durationSec: number
): Promise<MusicRenderResult> {
  const epidemicOff =
    String(process.env.EPIDEMIC_MUSIC || "1").trim().toLowerCase() === "0" ||
    String(process.env.EPIDEMIC_MUSIC || "").trim().toLowerCase() === "false";
  if (!epidemicOff) {
    try {
      const { resolveEpidemicTrackFile, epidemicAttribution, isEpidemicConfigured } =
        await import("./epidemicMcp.js");
      if (isEpidemicConfigured()) {
        const got = await resolveEpidemicTrackFile();
        if (got) {
          const looped = await copyOrLoopMusicToDuration(got.localPath, outPath, durationSec);
          return {
            localPath: looped.localPath,
            provider: "epidemic_sound",
            durationSec: clampMusicDurationSec(durationSec),
            mood: "epic_trend",
            attribution: epidemicAttribution(got.recording, got.quality),
          };
        }
      }
    } catch {
      /* fall through to local / generated bed */
    }
  }

  const local = pickLocalTrendMusic();
  if (local) {
    try {
      return await copyOrLoopMusicToDuration(local, outPath, durationSec);
    } catch {
      /* fall through to generated bed */
    }
  }
  return renderMoodMusic(outPath, "epic_trend", durationSec);
}

export async function renderMoodMusic(
  outPath: string,
  mood: ContentAudioMood,
  durationSec: number
): Promise<MusicRenderResult> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const filter = bedFilter(mood, d);
  // All mood beds emit labeled [aout] — must use -filter_complex (not quiet sine fallback).
  if (!filter.includes("[aout]")) {
    throw new Error(`mood bed missing [aout] pad: ${mood}`);
  }
  await execFileAsync(ffmpeg, [
    "-y",
    "-filter_complex",
    filter,
    "-map",
    "[aout]",
    "-t",
    String(d),
    "-c:a",
    "libmp3lame",
    "-q:a",
    "4",
    outPath,
  ]);

  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 200) {
    throw new Error("mood music render failed");
  }

  return {
    localPath: outPath,
    provider: "ffmpeg_local",
    durationSec: d,
    mood,
    attribution: attribution(`mood-bed:${mood}`),
  };
}

export async function renderSfx(
  outPath: string,
  plan: SfxPlan
): Promise<{ localPath: string; attribution: AudioAttribution } | null> {
  if (plan.kind === "none") return null;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const d = clampSfxDurationSec(plan.durationSec);
  let lavfi = `sine=frequency=880:sample_rate=44100:duration=${d}`;
  let af = "volume=0.12,afade=t=out:st=0:d=0.15";
  if (plan.kind === "whoosh") {
    lavfi = `anoisesrc=color=pink:sample_rate=44100:duration=${d}`;
    af = "highpass=f=400,lowpass=f=4000,volume=0.08,afade=t=in:st=0:d=0.05,afade=t=out:st=0:d=0.2";
  } else if (plan.kind === "chime") {
    lavfi = `sine=frequency=1320:sample_rate=44100:duration=${d}`;
    af = "volume=0.1,afade=t=out:st=0:d=0.35";
  }
  await execFileAsync(ffmpeg, ["-y", "-f", "lavfi", "-i", lavfi, "-af", af, outPath]);
  return {
    localPath: outPath,
    attribution: attribution(`sfx:${plan.kind}`),
  };
}

export function bedVolumeForMood(mood: ContentAudioMood): number {
  // Voice-first mixes keep beds quiet; music_only uses musicLeadVolume().
  switch (mood) {
    case "epic_trend":
      return 0.12;
    case "energetic_hook":
      return 0.09;
    case "tech_focus":
      return 0.07;
    case "product_bright":
      return 0.075;
    default:
      return 0.065;
  }
}

/** Loudness when music is the only audio (no voice). */
export function musicLeadVolume(mood: ContentAudioMood = "epic_trend"): number {
  switch (mood) {
    case "epic_trend":
    case "energetic_hook":
      return 0.92;
    default:
      return 0.85;
  }
}

/** Default free-produce audio mode — music-only unless FREE_AUDIO_MODE=voice. */
export function resolveFreeAudioMode(raw?: string | null): FreeAudioMode {
  const v = String(raw ?? process.env.FREE_AUDIO_MODE ?? "music_only")
    .trim()
    .toLowerCase();
  return v === "voice" || v === "tts" || v === "voiceover" ? "voice" : "music_only";
}
