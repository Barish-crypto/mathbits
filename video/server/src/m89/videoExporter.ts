/**
 * M8.9 — Real FFmpeg Video Exporter & Independent FFprobe Stream Validator
 *
 * Reuses local FFmpeg 9.1 / FFprobe 9.1 via trackedExecFile (M13–M16 infrastructure)
 * to render genuine, decodable MP4 recordings of M8.7 composed experiences
 * across 9:16, 16:9, and 1:1 profiles with synchronized AAC audio and SRT subtitles.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { M87ComposedExperience } from "../m87/types.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";
import type { M89AudioMode, M89ExportOptions, M89ExportValidationResult } from "./types.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";
import { renderMoodMusic, resolveTrendEpicMusic } from "../audio/musicLibrary.js";
import { edgeTtsSynthesize } from "../providers/adapters/edgeTtsAdapter.js";
import { assertSizeWithinLimit, DEFAULT_EXPORT_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES } from "./security.js";
import { buildSceneMotionGraphics } from "./motionGraphics.js";
import { buildSceneSimulationSnapshots } from "./sceneSimulationStates.js";
import { renderViralMotionVideoOnly } from "./viralMotionBridge.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  localizeSceneContent,
  type M89VideoLocale,
} from "./videoLocalization.js";

const FFMPEG = getFFmpegCommand();
const FFPROBE = getFFprobeCommand();

/** Keep the last 12 tracks so all 13 real epic tracks (3 Pixabay + 10 Incompetech) rotate without repeats. */
export const RECENT_MUSIC_HISTORY_LIMIT = 12;

export function resolveRecentMusicHistoryPath(customPath?: string): string {
  if (customPath && customPath.trim()) return path.resolve(customPath.trim());
  return path.resolve(process.cwd(), "data", "m89_exports", "recent_music_tracks.json");
}

export function loadRecentMusicTracks(
  historyPath = resolveRecentMusicHistoryPath(),
  maxEntries = RECENT_MUSIC_HISTORY_LIMIT
): string[] {
  try {
    if (!fs.existsSync(historyPath)) return [];
    const parsed = JSON.parse(fs.readFileSync(historyPath, "utf8")) as unknown;
    const rawList = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === "object" && Array.isArray((parsed as { tracks?: unknown[] }).tracks)
        ? (parsed as { tracks: unknown[] }).tracks
        : [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of rawList) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
      if (out.length >= maxEntries) break;
    }
    return out;
  } catch {
    return [];
  }
}

export function mergeExcludeMusicTracks(
  explicitExcludes?: string[],
  persistedHistory?: string[],
  maxEntries = RECENT_MUSIC_HISTORY_LIMIT
): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const list of [explicitExcludes ?? [], persistedHistory ?? []]) {
    for (const item of list) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(trimmed);
      if (merged.length >= maxEntries) return merged;
    }
  }
  return merged;
}

export function recordRecentMusicTrack(
  trackTitleOrName: string,
  historyPath = resolveRecentMusicHistoryPath(),
  maxEntries = RECENT_MUSIC_HISTORY_LIMIT
): string[] {
  const trimmed = (trackTitleOrName || "").trim();
  const existing = loadRecentMusicTracks(historyPath, maxEntries);
  if (!trimmed) return existing;
  const next = mergeExcludeMusicTracks([trimmed], existing, maxEntries);
  try {
    fs.mkdirSync(path.dirname(historyPath), { recursive: true });
    const tmp = `${historyPath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(next, null, 2), "utf8");
    fs.renameSync(tmp, historyPath);
  } catch {
    /* best-effort persistence; never block video export */
  }
  return next;
}

function formatMetricValue(val: unknown): string {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.abs(val) >= 1000 ? val.toFixed(0) : Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (typeof val === "boolean") return val ? "TRUE" : "FALSE";
  const str = String(val ?? "-");
  return str.length > 18 ? `${str.slice(0, 15)}...` : str;
}

export function buildExperienceSrt(
  exp: M87ComposedExperience,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE,
  renderedSceneDurs?: number[]
): string {
  const lines: string[] = [];
  let cueIndex = 1;
  let globalOffset = 0;
  let prevCueEnd = 0;

  for (let i = 0; i < exp.scenes.length; i++) {
    const scene = exp.scenes[i]!;
    const localized = localizeSceneContent(scene, exp, i, locale);
    const rawSceneDur = Math.max(0.5, Number(scene.durationSec) || 3);
    const targetDur = renderedSceneDurs?.[i] ?? rawSceneDur;
    const scale = targetDur / rawSceneDur;
    const sceneEnd = globalOffset + targetDur;
    for (const cue of localized.subtitleCues) {
      const scaledStart = Math.max(0, (Number(cue.startSec) || 0) * scale);
      const scaledEnd = Math.min(targetDur, (Number(cue.endSec) || rawSceneDur) * scale);
      const floorStart = Math.max(globalOffset, prevCueEnd);
      let start = Math.max(floorStart, globalOffset + scaledStart);
      const end = Math.min(sceneEnd, Math.max(start + 0.3, globalOffset + scaledEnd));
      if (end - start < 0.3) {
        start = Math.max(floorStart, end - 0.3);
      }
      if (start >= sceneEnd || end - start < 0.001) {
        continue;
      }
      lines.push(String(cueIndex++));
      lines.push(`${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}`);
      lines.push(cue.text.replace(/\r?\n/g, " ").trim());
      lines.push("");
      prevCueEnd = end;
    }
    globalOffset = sceneEnd;
  }
  return lines.join("\n");
}

/** Collect clean localized voiceover narration across all scenes for free Edge TTS synthesis. */
export function buildSceneVoiceoverText(
  exp: M87ComposedExperience,
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE
): string {
  const curated = findCuratedStemSpec(exp.topic || exp.title);
  if (curated && isViralContentFormat(curated.contentFormat)) {
    const curatedScripts = curated.scenes
      .map((s) => String(s.script || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (curatedScripts.length > 0) {
      return curatedScripts.join(" ").replace(/\s+/g, " ").trim();
    }
  }
  const parts: string[] = [];
  for (let i = 0; i < exp.scenes.length; i++) {
    const scene = exp.scenes[i]!;
    const loc = localizeSceneContent(scene, exp, i, locale);
    const cueText = loc.subtitleCues
      .map((c) => c.text.trim())
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    const chosen = cueText || loc.purpose.trim() || loc.title.trim();
    if (chosen) parts.push(chosen);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

export interface TransitionSfxOptions {
  /** Viral STEM formats get punchier beat frequencies (impact → whoosh → ding). */
  contentFormat?: CuratedContentFormat;
}

/** Format-specific transition chime profile for viral STEM shorts. */
export function resolveViralTransitionSfxProfile(contentFormat?: CuratedContentFormat): {
  freqs: number[];
  volume: number;
} | null {
  if (!isViralContentFormat(contentFormat)) return null;
  if (contentFormat === "quiz_reveal") {
    // Rising tension → reveal ding
    return { freqs: [440, 660, 880, 990], volume: 0.3 };
  }
  if (contentFormat === "surprising_number") {
    // Octave punch then bright accents for number beats
    return { freqs: [392, 784, 523, 880], volume: 0.3 };
  }
  // myth_vs_fact (default viral)
  return { freqs: [520, 880, 660, 740], volume: 0.28 };
}

/** Slightly faster Edge TTS for viral STEM shorts (TikTok pacing); explainer stays calmer. */
export function resolveViralTtsRatePercent(contentFormat?: CuratedContentFormat): number {
  if (contentFormat === "quiz_reveal") return 20; // punchy bet/reveal VO
  if (contentFormat === "surprising_number") return 18;
  if (contentFormat === "myth_vs_fact") return 16; // clearer myth-bust diction
  if (isViralContentFormat(contentFormat)) return 18;
  return 12;
}

/** Duck BGM under voice — viral formats sit quieter so hooks stay intelligible. */
export function resolveViralBgmDuckVolume(contentFormat?: CuratedContentFormat): number {
  if (contentFormat === "quiz_reveal") return 0.14; // quieter under the 2s bet / reveal VO
  if (contentFormat === "surprising_number") return 0.15;
  if (contentFormat === "myth_vs_fact") return 0.16;
  if (isViralContentFormat(contentFormat)) return 0.16;
  return 0.22;
}

/**
 * Build a local $0 FFmpeg lavfi filter producing subtle crisp transition chimes at each scene boundary.
 * Returns null when there is only 1 scene.
 */
export function buildTransitionSfxFilter(
  sceneDurs: number[],
  opts?: TransitionSfxOptions
): string | null {
  if (sceneDurs.length <= 1) return null;
  const cutsMs: number[] = [];
  let acc = 0;
  for (let i = 0; i < sceneDurs.length - 1; i++) {
    acc += Math.max(0.5, Number(sceneDurs[i]) || 3);
    cutsMs.push(Math.round(acc * 1000));
  }
  if (!cutsMs.length) return null;
  const viralProfile = resolveViralTransitionSfxProfile(opts?.contentFormat);
  const branches: string[] = [];
  const labels: string[] = [];
  cutsMs.forEach((ms, idx) => {
    const freq = viralProfile
      ? viralProfile.freqs[idx % viralProfile.freqs.length]!
      : idx % 2 === 0
        ? 740
        : 880;
    const lbl = `[sfx${idx}]`;
    branches.push(
      `sine=frequency=${freq}:sample_rate=48000:duration=0.08,afade=t=in:st=0:d=0.015,afade=t=out:st=0.04:d=0.04,aformat=channel_layouts=stereo,adelay=${ms}|${ms}${lbl}`
    );
    labels.push(lbl);
  });
  const vol = viralProfile?.volume ?? 0.22;
  return `${branches.join(";")};${labels.join("")}amix=inputs=${labels.length}:normalize=0,volume=${vol}[sfx]`;
}

export interface VideoExportOutput {
  mp4Path: string;
  srtPath?: string;
  framePreviewPath: string;
  expectedDurationSec: number;
  width: number;
  height: number;
  fps: number;
  audioMode: M89AudioMode;
  voiceUsed?: boolean;
  musicTrackTitle?: string;
  musicProvider?: string;
  musicAuthor?: string;
  musicLicense?: string;
  musicLicenseUrl?: string;
  musicSourceUrl?: string;
  loudnormApplied?: boolean;
  loudnormTargetLufs?: number;
  tiktokSafeZoneCompliant?: boolean;
}

/**
 * Renders a real, decodable MP4 video using local FFmpeg from actual experience scenes,
 * model state bars, safe-zone frames, and synchronized AAC audio + SRT subtitles.
 */
export async function renderExperienceToMp4(params: {
  experience: M87ComposedExperience;
  outputDir: string;
  options: M89ExportOptions;
  recentMusicHistoryPath?: string;
  isCancelled?: () => boolean;
}): Promise<VideoExportOutput> {
  const { experience, outputDir, options, recentMusicHistoryPath, isCancelled } = params;
  fs.mkdirSync(outputDir, { recursive: true });

  const width = Number(options.width ?? 1920);
  const height = Number(options.height ?? 1080);
  const fps = Number(options.fps ?? 60);
  const bitrateKbps = Number(options.bitrateKbps ?? 5500);
  const locale: M89VideoLocale = options.locale ?? DEFAULT_M89_VIDEO_LOCALE;
  const timeoutMs = Number(options.timeoutMs ?? DEFAULT_EXPORT_TIMEOUT_MS);
  const maxBytes = Number(options.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_BYTES);

  // Respect actual scene order and durations (capped per scene at 6s max for fast deterministic demo/test rendering while preserving proportionality)
  const sceneDurs = experience.scenes.map((s) => Math.max(1.5, Math.min(6, Number(s.durationSec) || 3)));
  const totalDurationSec = Number(sceneDurs.reduce((a, b) => a + b, 0).toFixed(2));

  const tempDir = path.join(outputDir, `_tmp_video_${crypto.randomBytes(3).toString("hex")}`);
  fs.mkdirSync(tempDir, { recursive: true });

  try {
    const segmentPaths: string[] = [];
    const activeSess = experience.activeControllerSessionId
      ? experience.controllerSessions[experience.activeControllerSessionId]
      : undefined;
    const baseMetrics: Array<[string, string]> = Object.entries(activeSess?.outputs ?? {})
      .slice(0, 4)
      .map(([k, v]) => [k.replace(/_/g, " "), formatMetricValue(v)]);

    if (baseMetrics.length < 2) {
      baseMetrics.push(["LEVEL", experience.audienceLevel.toUpperCase()]);
      baseMetrics.push(["SCENES", String(experience.scenes.length)]);
    }

    // Real deterministic M8.2 per-scene simulation states (advances nonce/epoch/A* across scenes)
    const sceneSnapshots = buildSceneSimulationSnapshots(experience, experience.scenes.length);

    let allSafeZoneCompliant = true;
    let effectiveSceneDurs = [...sceneDurs];
    let effectiveTotalDurationSec = totalDurationSec;
    const viralVideoPath = path.join(tempDir, "viral_video_only.mp4");
    let usedViralEngine = false;

    try {
      if (!isCancelled?.()) {
        usedViralEngine = await renderViralMotionVideoOnly({
          experience,
          sceneSnapshots,
          sceneDurs,
          width,
          height,
          fps,
          bitrateKbps,
          locale,
          brandName: options.brandName,
          tempDir,
          destVideoPath: viralVideoPath,
          timeoutMs,
        });
      }
    } catch (viralErr) {
      console.warn(
        "[m89] Viral motion engine failed; falling back to FFmpeg lavfi:",
        viralErr instanceof Error ? viralErr.message : String(viralErr)
      );
      usedViralEngine = false;
    }

    if (!usedViralEngine) {
      let elapsedSec = 0;
      for (let i = 0; i < experience.scenes.length; i++) {
        if (isCancelled?.()) {
          throw new Error("EXPORT_CANCELLED: Video rendering cancelled before scene " + (i + 1));
        }
        const scene = experience.scenes[i]!;
        const dur = sceneDurs[i]!;
        const segPath = path.join(tempDir, `scene_${i}.mp4`);

        const snap = sceneSnapshots?.[i];
        const sceneMetrics: Array<[string, string]> = snap
          ? Object.entries(snap.outputs)
              .slice(0, 4)
              .map(([k, v]) => [k.replace(/_/g, " "), formatMetricValue(v)])
          : baseMetrics;

        const textfileDir = path.join(tempDir, `dt_scene_${i}`);
        const { lavfiSource, vf, safeZoneLayout } = buildSceneMotionGraphics({
          experience,
          scene,
          sceneIndex: i,
          totalScenes: experience.scenes.length,
          sceneDurationSec: dur,
          sceneStartOffsetSec: elapsedSec,
          totalDurationSec,
          width,
          height,
          fps,
          metrics: sceneMetrics,
          locale,
          textfileDir,
          simulationSnapshot: snap,
        });
        if (!safeZoneLayout.tiktokSafeZoneCompliant) {
          allSafeZoneCompliant = false;
        }

        const args = [
          "-y",
          "-f",
          "lavfi",
          "-i",
          lavfiSource,
          "-vf",
          vf,
          "-c:v",
          "libx264",
          "-preset",
          segmentPaths.length === 0 && experience.scenes.length === 1 ? "veryfast" : "ultrafast",
          "-profile:v",
          "high",
          "-level",
          fps > 30 ? "4.2" : "4.1",
          "-pix_fmt",
          "yuv420p",
          "-b:v",
          `${bitrateKbps}k`,
          "-maxrate",
          `${Math.round(bitrateKbps * 1.4)}k`,
          "-bufsize",
          `${bitrateKbps * 2}k`,
          "-an",
          "-movflags",
          "+faststart",
          segPath,
        ];

        await trackedExecFile(FFMPEG, args, { timeout: timeoutMs });
        segmentPaths.push(segPath);
        elapsedSec += dur;
      }

      if (isCancelled?.()) {
        throw new Error("EXPORT_CANCELLED: Video export cancelled before concatenation.");
      }

      const xfadeDur = segmentPaths.length > 1 ? 0.35 : 0;
      effectiveSceneDurs = sceneDurs.map((d, idx) =>
        idx < sceneDurs.length - 1 ? Number(Math.max(0.5, d - xfadeDur).toFixed(2)) : d
      );
      effectiveTotalDurationSec = Number(
        effectiveSceneDurs.reduce((a, b) => a + b, 0).toFixed(2)
      );
    }

    const buildVideoOnlyWithTransitions = async (destVideoPath: string): Promise<void> => {
      if (usedViralEngine) {
        fs.copyFileSync(viralVideoPath, destVideoPath);
        return;
      }
      if (segmentPaths.length === 1) {
        fs.copyFileSync(segmentPaths[0]!, destVideoPath);
        return;
      }
      const xfadeDur = 0.35;
      const xfadeInputs: string[] = [];
      for (const p of segmentPaths) {
        xfadeInputs.push("-i", p);
      }
      const filterParts: string[] = [];
      let prevLabel = "[0:v]";
      let accOffset = 0;
      for (let i = 1; i < segmentPaths.length; i++) {
        accOffset += sceneDurs[i - 1]! - xfadeDur;
        const outLabel = i === segmentPaths.length - 1 ? "[vout]" : `[vx${i}]`;
        const transition = i % 2 === 1 ? "smoothleft" : "fade";
        filterParts.push(
          `${prevLabel}[${i}:v]xfade=transition=${transition}:duration=${xfadeDur.toFixed(2)}:offset=${accOffset.toFixed(2)}${outLabel}`
        );
        prevLabel = outLabel;
      }
      await trackedExecFile(
        FFMPEG,
        [
          "-y",
          ...xfadeInputs,
          "-filter_complex",
          filterParts.join(";"),
          "-map",
          "[vout]",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-profile:v",
          "high",
          "-level",
          fps > 30 ? "4.2" : "4.1",
          "-pix_fmt",
          "yuv420p",
          "-b:v",
          `${bitrateKbps}k`,
          "-maxrate",
          `${Math.round(bitrateKbps * 1.4)}k`,
          "-bufsize",
          `${bitrateKbps * 2}k`,
          "-an",
          "-movflags",
          "+faststart",
          destVideoPath,
        ],
        { timeout: timeoutMs }
      );
    };

    const audioMode: M89AudioMode = options.audioMode ?? "music_only";
    let effectiveAudioMode: M89AudioMode = audioMode;
    let voiceUsed = false;
    const mp4Path = path.join(outputDir, "experience.mp4");
    let musicTrackTitle: string | undefined;
    let musicProvider: string | undefined;
    let musicAuthor: string | undefined;
    let musicLicense: string | undefined;
    let musicLicenseUrl: string | undefined;
    let musicSourceUrl: string | undefined;
    let loudnormApplied = false;

    if (options.includeAudio !== false) {
      const videoOnlyPath = path.join(tempDir, "video_only.mp4");
      await buildVideoOnlyWithTransitions(videoOnlyPath);

      // Background music bed: prefers local royalty-free Pixabay/epic tracks,
      // rotates away from recently used tracks, and falls back to procedural epic_trend music.
      const musicBedPath = path.join(tempDir, "music_bed.mp3");
      const musicHistoryPath = resolveRecentMusicHistoryPath(recentMusicHistoryPath);
      const mergedExcludeTracks = mergeExcludeMusicTracks(
        options.excludeMusicTracks,
        loadRecentMusicTracks(musicHistoryPath, RECENT_MUSIC_HISTORY_LIMIT),
        RECENT_MUSIC_HISTORY_LIMIT
      );
      let musicRes;
      try {
        musicRes = await resolveTrendEpicMusic(musicBedPath, effectiveTotalDurationSec, {
          excludeTracks: mergedExcludeTracks,
          seed: experience.experienceId,
        });
      } catch {
        musicRes = await renderMoodMusic(musicBedPath, "epic_trend", effectiveTotalDurationSec);
      }
      musicTrackTitle = musicRes.attribution?.title || path.basename(musicRes.localPath);
      musicProvider = musicRes.provider;
      musicAuthor = musicRes.attribution?.author;
      musicLicense = musicRes.attribution?.license;
      musicLicenseUrl = musicRes.attribution?.licenseUrl;
      musicSourceUrl = musicRes.attribution?.sourceUrl;
      if (musicTrackTitle && musicProvider !== "ffmpeg_local") {
        recordRecentMusicTrack(musicTrackTitle, musicHistoryPath, RECENT_MUSIC_HISTORY_LIMIT);
      }

      // Optional free Edge Neural TTS voiceover when audioMode === "voice_and_music"
      let voicePath: string | null = null;
      const viralFormatForAudio = findCuratedStemSpec(experience.topic || experience.title)?.contentFormat;
      if (audioMode === "voice_and_music") {
        const voiceText = buildSceneVoiceoverText(experience, locale);
        if (voiceText.length >= 4) {
          const candidateVoicePath = path.join(tempDir, "voiceover_edge.mp3");
          try {
            const ttsRes = await edgeTtsSynthesize(voiceText, candidateVoicePath, locale, {
              ratePercent: resolveViralTtsRatePercent(viralFormatForAudio),
              writeSubtitles: false,
            });
            if (fs.existsSync(ttsRes.localPath) && fs.statSync(ttsRes.localPath).size > 512) {
              voicePath = ttsRes.localPath;
              voiceUsed = true;
            }
          } catch (ttsErr) {
            console.warn(
              "[m89] Edge TTS unavailable; falling back cleanly to music_only:",
              ttsErr instanceof Error ? ttsErr.message : String(ttsErr)
            );
            voicePath = null;
            voiceUsed = false;
            effectiveAudioMode = "music_only";
          }
        } else {
          effectiveAudioMode = "music_only";
        }
      }

      // M14-aligned loudness normalization (-14 LUFS, -1.5 dBTP) + smooth fade-in / fade-out + apad so short beds never truncate video
      const fadeOutDur = Math.min(0.8, Math.max(0.2, effectiveTotalDurationSec * 0.12));
      const fadeOutSt = Math.max(0.1, Number((effectiveTotalDurationSec - fadeOutDur).toFixed(2)));
      const viralFormat = viralFormatForAudio;
      const sfxFilter = buildTransitionSfxFilter(effectiveSceneDurs, { contentFormat: viralFormat });

      if (voicePath) {
        const bgmDuck = resolveViralBgmDuckVolume(viralFormat);
        const filterParts: string[] = [
          `[1:a]volume=${bgmDuck.toFixed(2)},afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=${fadeOutDur.toFixed(2)},apad=whole_dur=${effectiveTotalDurationSec.toFixed(3)}[bgm]`,
          `[2:a]volume=1.0,apad=whole_dur=${effectiveTotalDurationSec.toFixed(3)}[vo]`,
        ];
        let mixInputs = "[bgm][vo]";
        let mixCount = 2;
        if (sfxFilter) {
          filterParts.push(sfxFilter);
          mixInputs += "[sfx]";
          mixCount = 3;
        }
        filterParts.push(
          `${mixInputs}amix=inputs=${mixCount}:duration=first:dropout_transition=0:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[aout]`
        );
        await trackedExecFile(
          FFMPEG,
          [
            "-y",
            "-i",
            videoOnlyPath,
            "-i",
            musicRes.localPath,
            "-i",
            voicePath,
            "-filter_complex",
            filterParts.join(";"),
            "-map",
            "0:v:0",
            "-map",
            "[aout]",
            "-c:v",
            "copy",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            "-movflags",
            "+faststart",
            mp4Path,
          ],
          { timeout: timeoutMs }
        );
      } else {
        const audioFilter = `loudnorm=I=-14:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=${fadeOutDur.toFixed(2)},apad=whole_dur=${effectiveTotalDurationSec.toFixed(3)}`;
        await trackedExecFile(
          FFMPEG,
          [
            "-y",
            "-i",
            videoOnlyPath,
            "-i",
            musicRes.localPath,
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-af",
            audioFilter,
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            "-movflags",
            "+faststart",
            mp4Path,
          ],
          { timeout: timeoutMs }
        );
      }
      loudnormApplied = true;
    } else {
      await buildVideoOnlyWithTransitions(mp4Path);
    }

    let srtPath: string | undefined;
    if (options.includeSubtitles !== false) {
      srtPath = path.join(outputDir, "subtitles.srt");
      fs.writeFileSync(srtPath, buildExperienceSrt(experience, locale, effectiveSceneDurs), "utf8");
    }

    // Extract a real representative decoded frame to verify full video decodability
    const framePreviewPath = path.join(outputDir, "frame_preview.png");
    await trackedExecFile(
      FFMPEG,
      ["-y", "-ss", "0.5", "-i", mp4Path, "-frames:v", "1", framePreviewPath],
      { timeout: timeoutMs }
    );

    const st = fs.statSync(mp4Path);
    assertSizeWithinLimit(st.size, maxBytes);

    return {
      mp4Path,
      srtPath,
      framePreviewPath,
      expectedDurationSec: effectiveTotalDurationSec,
      width,
      height,
      fps,
      audioMode: effectiveAudioMode,
      voiceUsed,
      musicTrackTitle,
      musicProvider,
      musicAuthor,
      musicLicense,
      musicLicenseUrl,
      musicSourceUrl,
      loudnormApplied,
      loudnormTargetLufs: loudnormApplied ? -14 : undefined,
      tiktokSafeZoneCompliant: allSafeZoneCompliant,
    };
  } finally {
    // Always clean up temporary scene segment files
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      /* best effort cleanup */
    }
  }
}

/**
 * Independently probes and validates an exported MP4 via real FFprobe + frame inspection.
 */
export async function validateExportedMp4(params: {
  mp4Path: string;
  srtPath?: string;
  framePreviewPath?: string;
  expectedWidth: number;
  expectedHeight: number;
  expectedDurationSec: number;
  expectAudio: boolean;
  audioMode?: M89AudioMode;
  voiceUsed?: boolean;
  musicTrackTitle?: string;
  musicProvider?: string;
  musicAuthor?: string;
  musicLicense?: string;
  musicLicenseUrl?: string;
  musicSourceUrl?: string;
  loudnormApplied?: boolean;
  loudnormTargetLufs?: number;
  tiktokSafeZoneCompliant?: boolean;
}): Promise<M89ExportValidationResult> {
  const checksPassed: string[] = [];
  const checksFailed: string[] = [];
  const warnings: string[] = [];
  const metadata: Record<string, unknown> = {};

  if (!fs.existsSync(params.mp4Path)) {
    return {
      valid: false,
      formatId: "video_mp4",
      validatedAt: new Date().toISOString(),
      checksPassed,
      checksFailed: ["MP4 file does not exist on disk"],
      warnings,
      metadata,
    };
  }

  const probe = await trackedExecFile(
    FFPROBE,
    ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", params.mp4Path],
    { timeout: 20_000 }
  );
  const info = JSON.parse(probe.stdout) as {
    format?: { duration?: string; size?: string; format_name?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      pix_fmt?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      channels?: number;
    }>;
  };

  const vStream = (info.streams ?? []).find((s) => s.codec_type === "video");
  const aStream = (info.streams ?? []).find((s) => s.codec_type === "audio");
  const durationSec = Number(info.format?.duration ?? 0);

  let parsedFps: number | null = null;
  if (vStream?.r_frame_rate) {
    const parts = vStream.r_frame_rate.split("/");
    const num = Number(parts[0]);
    const den = Number(parts[1] ?? 1);
    if (Number.isFinite(num) && Number.isFinite(den) && den > 0) {
      parsedFps = Number((num / den).toFixed(2));
    }
  }

  metadata.formatName = info.format?.format_name;
  metadata.sizeBytes = Number(info.format?.size ?? 0);
  metadata.durationSec = durationSec;
  metadata.videoCodec = vStream?.codec_name ?? null;
  metadata.pixFmt = vStream?.pix_fmt ?? null;
  metadata.width = vStream?.width ?? null;
  metadata.height = vStream?.height ?? null;
  metadata.rFrameRate = vStream?.r_frame_rate ?? null;
  metadata.fps = parsedFps;
  metadata.audioCodec = aStream?.codec_name ?? null;
  metadata.audioMode = params.audioMode ?? "music_only";
  metadata.voiceUsed = Boolean(params.voiceUsed);
  if (params.musicTrackTitle) metadata.musicTrackTitle = params.musicTrackTitle;
  if (params.musicProvider) metadata.musicProvider = params.musicProvider;
  if (params.musicAuthor) metadata.musicAuthor = params.musicAuthor;
  if (params.musicLicense) metadata.musicLicense = params.musicLicense;
  if (params.musicLicenseUrl) metadata.musicLicenseUrl = params.musicLicenseUrl;
  if (params.musicSourceUrl) metadata.musicSourceUrl = params.musicSourceUrl;
  if (params.loudnormApplied !== undefined) metadata.loudnormApplied = params.loudnormApplied;
  if (params.loudnormTargetLufs !== undefined) metadata.loudnormTargetLufs = params.loudnormTargetLufs;
  if (params.tiktokSafeZoneCompliant !== undefined) metadata.tiktokSafeZoneCompliant = params.tiktokSafeZoneCompliant;

  if (vStream && vStream.width === params.expectedWidth && vStream.height === params.expectedHeight) {
    checksPassed.push(`FFprobe verified video stream ${vStream.codec_name} at ${vStream.width}x${vStream.height} (${vStream.r_frame_rate})`);
  } else {
    checksFailed.push(`Video stream dimensions mismatch: expected ${params.expectedWidth}x${params.expectedHeight}, got ${vStream?.width}x${vStream?.height}`);
  }

  if (vStream?.codec_name === "h264") {
    checksPassed.push("FFprobe verified video codec h264");
  } else {
    checksFailed.push(`Video codec mismatch: expected h264, got ${vStream?.codec_name ?? "missing"}`);
  }

  if (vStream?.pix_fmt === "yuv420p") {
    checksPassed.push("FFprobe verified pixel format yuv420p");
  } else {
    checksFailed.push(`Video pixel format mismatch: expected yuv420p, got ${vStream?.pix_fmt ?? "missing"}`);
  }

  if (Number.isFinite(durationSec) && Math.abs(durationSec - params.expectedDurationSec) <= 1.2) {
    checksPassed.push(`FFprobe verified duration ${durationSec.toFixed(2)}s matches expected ${params.expectedDurationSec.toFixed(2)}s`);
  } else {
    checksFailed.push(`Duration drift: expected ~${params.expectedDurationSec}s, probed ${durationSec}s`);
  }

  if (params.expectAudio) {
    if (aStream && aStream.codec_name) {
      const trackLabel = params.musicTrackTitle ? ` · music-only "${params.musicTrackTitle}" (${params.musicProvider ?? "local"})` : "";
      checksPassed.push(`FFprobe verified audio stream ${aStream.codec_name} (${aStream.channels ?? 2}ch${trackLabel})`);
    } else {
      checksFailed.push("Expected audio stream missing from MP4");
    }
  }

  if (params.framePreviewPath && fs.existsSync(params.framePreviewPath) && fs.statSync(params.framePreviewPath).size > 200) {
    checksPassed.push("Decoded representative PNG video frame verified non-empty");
  } else {
    checksFailed.push("Representative decoded video frame missing or empty");
  }

  if (params.srtPath) {
    if (fs.existsSync(params.srtPath) && fs.readFileSync(params.srtPath, "utf8").includes("-->")) {
      checksPassed.push("Companion SRT subtitle track verified with valid timecodes");
    } else {
      checksFailed.push("Companion SRT subtitle file missing or malformed");
    }
  }

  warnings.push("Video MP4 is a rendered recording; interactive controls are not preserved in MP4 format.");

  return {
    valid: checksFailed.length === 0,
    formatId: "video_mp4",
    validatedAt: new Date().toISOString(),
    checksPassed,
    checksFailed,
    warnings,
    metadata,
  };
}
