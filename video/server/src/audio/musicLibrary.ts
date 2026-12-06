/**
 * Free local BGM/SFX beds via FFmpeg lavfi — commercial-safe project-owned assets.
 * No scraped loops; attribution always recorded.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { getFFmpegCommand } from "../utils/platform.js";
import type { AudioAttribution, ContentAudioMood, MusicRenderResult, SfxPlan } from "./types.js";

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
  const raw =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : fallback;
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 0.35;
  const safe = Number.isFinite(raw) && raw > 0 ? raw : fb;
  return Math.min(1.2, Math.max(0.12, safe));
}

function bedFilter(mood: ContentAudioMood, durationSec: number): string {
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const fadeOutSt = Math.max(0.5, d - 1.5);
  switch (mood) {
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

export async function renderMoodMusic(
  outPath: string,
  mood: ContentAudioMood,
  durationSec: number
): Promise<MusicRenderResult> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const d = Math.max(2, clampMusicDurationSec(durationSec));
  const filter = bedFilter(mood, d);
  // filter_complex with labeled pads needs -filter_complex
  const usesLabels = filter.includes("[a0]");
  if (usesLabels) {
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
      "5",
      outPath,
    ]);
  } else {
    await execFileAsync(ffmpeg, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=180:sample_rate=44100:duration=${d}`,
      "-af",
      "volume=0.06",
      outPath,
    ]);
  }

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
  // VP-42: lower beds — sidechain ducking carries presence; voice stays first
  switch (mood) {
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
