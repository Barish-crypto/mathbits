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
  const raw =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : fb;
  // Round so filtergraph interpolations never emit long float decimals.
  return Number(raw.toFixed(3));
}

/** Short SFX lavfi duration — NaN/Infinity → safe 0.12–1.2s window. */
export function clampSfxDurationSec(durationSec: number, fallback = 0.35): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 0.35;
  const raw =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : fb;
  return Number(Math.min(1.2, Math.max(0.12, raw)).toFixed(3));
}

function bedFilter(mood: ContentAudioMood, durationSec: number): string {
  const d = Number(Math.max(2, clampMusicDurationSec(durationSec)).toFixed(3));
  const fadeOutSt = Number(Math.max(0.5, d - 1.5).toFixed(3));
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

type LocalTrackCatalogMeta = {
  id: string;
  file: string;
  rootAlias?: string;
  title: string;
  author: string;
  pageUrl?: string;
  provider?: string;
  license?: string;
  licenseUrl?: string;
};

function loadLocalMusicCatalog(dir = resolveLocalMusicDir()): LocalTrackCatalogMeta[] {
  const candidates: Array<{ file: string; defaultProvider: string; defaultLicense: string; defaultLicenseUrl: string }> = [
    {
      file: path.join(dir, "pixabay", "ATTRIBUTION.json"),
      defaultProvider: "pixabay",
      defaultLicense: "Pixabay Content License",
      defaultLicenseUrl: "https://pixabay.com/service/license-summary/",
    },
    {
      file: path.join(dir, "incompetech", "ATTRIBUTION.json"),
      defaultProvider: "incompetech",
      defaultLicense: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
      defaultLicenseUrl: "https://creativecommons.org/licenses/by/4.0/",
    },
    {
      file: path.join(dir, "freepd", "ATTRIBUTION.json"),
      defaultProvider: "freepd",
      defaultLicense: "CC0 1.0 Public Domain",
      defaultLicenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    },
    {
      file: path.join(dir, "ATTRIBUTION.json"),
      defaultProvider: "pixabay",
      defaultLicense: "Pixabay Content License",
      defaultLicenseUrl: "https://pixabay.com/service/license-summary/",
    },
  ];
  const merged: LocalTrackCatalogMeta[] = [];
  for (const c of candidates) {
    try {
      if (!fs.existsSync(c.file)) continue;
      const raw = JSON.parse(fs.readFileSync(c.file, "utf8")) as {
        provider?: string;
        license?: string;
        licenseUrl?: string;
        tracks?: LocalTrackCatalogMeta[];
      };
      const tracks = Array.isArray(raw.tracks) ? raw.tracks : [];
      for (const t of tracks) {
        merged.push({
          ...t,
          provider: t.provider || raw.provider || c.defaultProvider,
          license: t.license || raw.license || c.defaultLicense,
          licenseUrl: t.licenseUrl || raw.licenseUrl || c.defaultLicenseUrl,
        });
      }
    } catch {
      /* try next */
    }
  }
  return merged;
}

export function attributionForLocalMusic(filePath: string): AudioAttribution {
  const base = path.basename(filePath);
  const parentName = path.basename(path.dirname(filePath)).toLowerCase();
  const rootDir =
    parentName === "pixabay" || parentName === "incompetech" || parentName === "freepd"
      ? path.dirname(path.dirname(filePath))
      : path.dirname(filePath);
  const catalog = loadLocalMusicCatalog(rootDir);
  // Also search default music dir catalog when FREE_MUSIC_DIR points elsewhere.
  const tracks = catalog.length ? catalog : loadLocalMusicCatalog();
  const hit = tracks.find(
    (t) =>
      t.file === base ||
      t.rootAlias === base ||
      (t.id && /^\d{5,}$/.test(String(t.id)) && base.includes(String(t.id)))
  );
  if (hit) {
    return {
      provider: hit.provider || "pixabay",
      title: hit.title,
      author: hit.author,
      sourceUrl: hit.pageUrl,
      license: hit.license || "Pixabay Content License",
      licenseUrl: hit.licenseUrl || "https://pixabay.com/service/license-summary/",
      commercialUse: true,
      fetchedAt: new Date().toISOString(),
    };
  }
  if (/pixabay/i.test(base) || /[\\/]pixabay[\\/]/i.test(filePath)) {
    return {
      provider: "pixabay",
      title: base,
      author: "Pixabay creator",
      license: "Pixabay Content License",
      licenseUrl: "https://pixabay.com/service/license-summary/",
      commercialUse: true,
      fetchedAt: new Date().toISOString(),
    };
  }
  if (/incompetech/i.test(base) || /[\\/]incompetech[\\/]/i.test(filePath)) {
    return {
      provider: "incompetech",
      title: base,
      author: "Kevin MacLeod (incompetech.com)",
      license: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
      licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
      commercialUse: true,
      fetchedAt: new Date().toISOString(),
    };
  }
  if (/freepd/i.test(base) || /[\\/]freepd[\\/]/i.test(filePath)) {
    return {
      provider: "freepd",
      title: base,
      author: "FreePD (CC0)",
      license: "CC0 1.0 Public Domain",
      licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      commercialUse: true,
      fetchedAt: new Date().toISOString(),
    };
  }
  return {
    provider: "local_music",
    title: base,
    author: "project data/music",
    license: "User-supplied local track — ensure license before publish",
    commercialUse: false,
    fetchedAt: new Date().toISOString(),
  };
}

/** Recursive scan (skips epidemic/ cache). Prefer Pixabay + epic filenames. */
export function listLocalMusicFiles(dir = resolveLocalMusicDir()): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[];
    try {
      if (!fs.existsSync(d)) return;
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      const full = path.join(d, ent.name);
      if (ent.isDirectory()) {
        if (/^epidemic$/i.test(ent.name) || ent.name.startsWith(".")) continue;
        walk(full, depth + 1);
        continue;
      }
      if (ent.isFile() && /\.(mp3|wav|m4a|ogg)$/i.test(ent.name)) out.push(full);
    }
  };
  walk(dir, 0);
  // De-dupe by Pixabay numeric track ID (when present) or basename stem; keep largest copy of same track.
  const byKey = new Map<string, string>();
  for (const f of out) {
    const base = path.basename(f).toLowerCase().replace(/^pixabay_/, "");
    const idMatch = base.match(/_(\d{5,})\.[a-z0-9]+$/);
    const key = idMatch ? `track_id_${idMatch[1]}` : base;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, f);
      continue;
    }
    try {
      const sz = fs.statSync(f).size;
      const prevSz = fs.statSync(prev).size;
      if (sz > prevSz || (sz === prevSz && /[\\/]pixabay[\\/]/i.test(f))) {
        byKey.set(key, f);
      }
    } catch {
      /* keep prev */
    }
  }
  return [...byKey.values()];
}

export function scoreLocalMusic(filePath: string): number {
  const n = path.basename(filePath).toLowerCase();
  const dir = path.dirname(filePath).toLowerCase();
  let s = 0;
  if (/pixabay/.test(n) || /[\\/]pixabay(?:$|[\\/])/.test(dir)) s += 8;
  else if (/incompetech|freepd/.test(n) || /[\\/](incompetech|freepd)(?:$|[\\/])/.test(dir)) s += 7;
  if (/epic|cinematic|trailer|hero|powerful|hung|trend|viral|phonk|drift|bass|dramatic|adventure|distant/.test(n))
    s += 5;
  if (/algo|tech|focus|calm|soft|lofi|ambient|mathbits/.test(n)) s -= 1;
  return s;
}

export function normalizeMusicKey(filePathOrName: string): string {
  const base = path.basename((filePathOrName || "").trim()).toLowerCase();
  return base.replace(/^pixabay_/, "").replace(/\.(mp3|wav|m4a|ogg)$/i, "");
}

/**
 * Prefer Pixabay / "epic/trend" filenames; rotate away from recently used tracks
 * so consecutive videos never reuse the same music.
 */
export function pickLocalTrendMusic(
  dir = resolveLocalMusicDir(),
  opts?: { excludeTracks?: string[]; seed?: string }
): string | null {
  // License gate: only tracks with verified commercial-use attribution may be
  // picked for a publishable video. Unknown local drops (commercialUse=false)
  // stay on disk for manual review but never enter rotation.
  const files = listLocalMusicFiles(dir).filter(
    (f) => attributionForLocalMusic(f).commercialUse
  );
  if (!files.length) return null;
  const sorted = files
    .slice()
    .sort((a, b) => scoreLocalMusic(b) - scoreLocalMusic(a) || a.localeCompare(b));
  const extractTrackIdKey = (raw: string): string | null => {
    const m = raw.match(/(?:^|[^0-9])(\d{5,8})(?:[^0-9]|$)/);
    return m ? `id:${m[1]}` : null;
  };
  const excludedKeysRaw = opts?.excludeTracks || [];
  const excluded = excludedKeysRaw
    .flatMap((t) => {
      const norm = normalizeMusicKey(t);
      const idKey = extractTrackIdKey(t);
      return [norm, idKey].filter((x): x is string => Boolean(x));
    });
  if (!excluded.length || sorted.length === 1) return sorted[0] || null;

  const excludedSet = new Set(excluded);
  const trackKeys = (f: string): string[] => {
    const keys = [normalizeMusicKey(f)];
    const idFromPath = extractTrackIdKey(path.basename(f));
    if (idFromPath) keys.push(idFromPath);
    const title = attributionForLocalMusic(f).title;
    if (title) {
      keys.push(normalizeMusicKey(title));
      const idFromTitle = extractTrackIdKey(title);
      if (idFromTitle) keys.push(idFromTitle);
    }
    return keys.filter(Boolean);
  };

  const fresh = sorted.filter((f) => !trackKeys(f).some((k) => excludedSet.has(k)));
  if (fresh.length > 0) return fresh[0] || null;

  // All local tracks were used recently: pick the least-recently-used track
  // (highest index in newest-first `excluded`, never repeating `excluded[0]`).
  let best = sorted[0]!;
  let bestRecency = -1;
  for (const f of sorted) {
    const indices = trackKeys(f)
      .map((k) => excluded.indexOf(k))
      .filter((idx) => idx !== -1);
    const recency = indices.length ? Math.min(...indices) : Number.MAX_SAFE_INTEGER;
    if (recency > bestRecency) {
      bestRecency = recency;
      best = f;
    }
  }
  return best;
}

export async function copyOrLoopMusicToDuration(
  srcPath: string,
  outPath: string,
  durationSec: number,
  startOffsetSec = 0
): Promise<MusicRenderResult> {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const ffmpeg = getFFmpegCommand();
  const d = Number(Math.max(2, clampMusicDurationSec(durationSec)).toFixed(3));
  const fadeOutSt = Number(Math.max(0.5, d - 1.2).toFixed(3));
  const offset =
    typeof startOffsetSec === "number" && Number.isFinite(startOffsetSec) && startOffsetSec > 0
      ? Math.min(45, Math.floor(startOffsetSec))
      : 0;
  // NOTE: `-ss` (input seek) combined with `-stream_loop -1` makes ffmpeg never exit
  // (observed: process stuck at 100% CPU after the output file was fully written).
  // Apply the start offset as an `atrim` filter instead; the infinite loop without seek is safe.
  const offsetFilter = offset > 0 ? `atrim=start=${offset},asetpts=PTS-STARTPTS,` : "";
  await execFileAsync(ffmpeg, [
    "-y",
    "-stream_loop",
    "-1",
    "-i",
    srcPath,
    "-t",
    String(d),
    "-af",
    `${offsetFilter}afade=t=in:st=0:d=0.25,afade=t=out:st=${fadeOutSt}:d=1.1,loudnorm=I=-14:TP=-1.5:LRA=11`,
    "-c:a",
    "libmp3lame",
    "-q:a",
    "4",
    outPath,
  ]);
  if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 500) {
    throw new Error("local music render failed");
  }
  const attr = attributionForLocalMusic(srcPath);
  return {
    localPath: outPath,
    provider: attr.provider || "local_music",
    durationSec: d,
    mood: "epic_trend",
    attribution: attr,
  };
}

/**
 * Primary music for music-only reels:
 * local Pixabay/epic beds → Epidemic Sound (MCP) → generated epic_trend bed.
 * Set EPIDEMIC_MUSIC_FIRST=1 to restore Epidemic-before-local order.
 */
export async function resolveTrendEpicMusic(
  outPath: string,
  durationSec: number,
  opts?: { excludeTracks?: string[]; seed?: string }
): Promise<MusicRenderResult> {
  const epidemicOff =
    String(process.env.EPIDEMIC_MUSIC || "1").trim().toLowerCase() === "0" ||
    String(process.env.EPIDEMIC_MUSIC || "").trim().toLowerCase() === "false";
  const epidemicFirst =
    String(process.env.EPIDEMIC_MUSIC_FIRST || "").trim().toLowerCase() === "1" ||
    String(process.env.EPIDEMIC_MUSIC_FIRST || "").trim().toLowerCase() === "true";

  const tryLocal = async (): Promise<MusicRenderResult | null> => {
    const local = pickLocalTrendMusic(resolveLocalMusicDir(), opts);
    if (!local) return null;
    // Vary start offset using seed + usage count; on full-length tracks (>=400KB),
    // skip the slow 0-8s cinematic intro so TikTok hooks open with immediate musical energy.
    const usedCount = (opts?.excludeTracks || []).filter(
      (t) => normalizeMusicKey(t) === normalizeMusicKey(local)
    ).length;
    const isFullLengthTrack = (() => {
      try {
        return fs.statSync(local).size >= 400_000;
      } catch {
        return false;
      }
    })();
    const seedHash = (opts?.seed || "")
      .split("")
      .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 0);
    const energeticOffsets = [8, 16, 24, 32];
    const startOffsetSec = isFullLengthTrack
      ? energeticOffsets[(seedHash + usedCount) % energeticOffsets.length]!
      : usedCount > 0
        ? (usedCount * 11) % 33
        : 0;
    try {
      return await copyOrLoopMusicToDuration(local, outPath, durationSec, startOffsetSec);
    } catch {
      return null;
    }
  };

  const tryEpidemic = async (): Promise<MusicRenderResult | null> => {
    if (epidemicOff) return null;
    try {
      const { resolveEpidemicTrackFile, epidemicAttribution, isEpidemicConfigured } =
        await import("./epidemicMcp.js");
      if (!isEpidemicConfigured()) return null;
      const got = await resolveEpidemicTrackFile();
      if (!got) return null;
      const looped = await copyOrLoopMusicToDuration(got.localPath, outPath, durationSec);
      return {
        localPath: looped.localPath,
        provider: "epidemic_sound",
        durationSec: clampMusicDurationSec(durationSec),
        mood: "epic_trend",
        attribution: epidemicAttribution(got.recording, got.quality),
      };
    } catch {
      return null;
    }
  };

  if (!epidemicFirst) {
    const local = await tryLocal();
    if (local) return local;
    const epidemic = await tryEpidemic();
    if (epidemic) return epidemic;
  } else {
    const epidemic = await tryEpidemic();
    if (epidemic) return epidemic;
    const local = await tryLocal();
    if (local) return local;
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
