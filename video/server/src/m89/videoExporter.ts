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
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import { findCuratedStemSpec, type CuratedContentFormat } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";
import type { M89AudioMode, M89ExportOptions, M89ExportValidationResult } from "./types.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { trackedExecFile } from "../utils/trackedExec.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";
import {
  buildCaptionCuesSrt,
  parseLoudnormAnalysis,
  resolveExportSceneDurations,
  type LoudnessMeasurement,
  scaleCaptionCuesToDuration,
} from "./renderBindingHelpers.js";
export {
  buildCaptionCuesSrt,
  parseLoudnormAnalysis,
  resampleSceneDurationProfile,
  resolveExportSceneDurations,
  type LoudnessMeasurement,
} from "./renderBindingHelpers.js";
import { renderMoodMusic, resolveTrendEpicMusic } from "../audio/musicLibrary.js";
import {
  buildCaptionCuesFromVisualEvents,
  buildDuckedVoiceMusicFilter,
  renderProceduralCalmMusicBed,
} from "../audio/musicBed.js";
import { ensureVieneuProvisioned, vieneuTtsSynthesize } from "../providers/adapters/vieneuTtsAdapter.js";
import { windowsSapiSynthesize } from "../providers/adapters/windowsSapiAdapter.js";
import { piperTtsSynthesize } from "../providers/adapters/piperTtsAdapter.js";
import { prepareTtsText } from "../audio/pronunciation.js";
import { assertCaptionDisplayCues } from "../audio/captionPhrase.js";
import { synthesizeNarrationSegments, type VoicePublishGateDecision, type VoiceTimingManifest } from "../audio/voiceOrchestrator.js";
import {
  buildLoudnessReport,
  buildLoudnormFilter,
  planLoudnessCorrection,
  type LoudnessReport,
  type LoudnessSample,
} from "../audio/loudness.js";
import { assertSizeWithinLimit, DEFAULT_EXPORT_TIMEOUT_MS, DEFAULT_MAX_ARTIFACT_BYTES } from "./security.js";
import { buildSceneMotionGraphics } from "./motionGraphics.js";
import { buildP1CreativeFiltersDetailed } from "./p1CreativeFilters.js";
import { buildP1ExecutionReports } from "./p1ExecutionContract.js";
import {
  renderReferenceRaw,
  verifyP1Frames,
  type P1ReferenceFrame,
  type P1SceneRenderInfo,
  type P1VerificationSummary,
} from "./p1FrameVerification.js";
import { buildSceneSimulationSnapshots } from "./sceneSimulationStates.js";
import { renderViralMotionVideoOnly } from "./viralMotionBridge.js";
import { buildOverlayFilter, normalizeOverlayCues, scaleOverlayCuesToDuration } from "./textOverlay.js";
import {
  DEFAULT_M89_VIDEO_LOCALE,
  localizeSceneContent,
  type M89VideoLocale,
} from "./videoLocalization.js";

const FFMPEG = getFFmpegCommand();
const FFPROBE = getFFprobeCommand();

/** Keep the last 12 tracks so all 13 real epic tracks (3 Pixabay + 10 Incompetech) rotate without repeats. */
export const RECENT_MUSIC_HISTORY_LIMIT = 12;


/** x264 preset for full-frame re-encode passes; env override for slow CI runners. */
export function resolveX264Preset(env: NodeJS.ProcessEnv = process.env): string {
  const allowed = ["ultrafast", "superfast", "veryfast", "faster", "fast", "medium"];
  const raw = String(env.M89_X264_PRESET ?? "").trim().toLowerCase();
  return allowed.includes(raw) ? raw : "veryfast";
}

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
  locale: M89VideoLocale = DEFAULT_M89_VIDEO_LOCALE,
  narrationOverride?: string | null
): string {
  const override = (narrationOverride ?? "").replace(/\s+/g, " ").trim();
  if (override.length >= 4) return override;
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

/**
 * Nhịp giọng nam bình tĩnh Abigail chốt 2026-12-15 cho explainer/COFER:
 * chậm hơn 12% so với nhịp gốc (mẫu COFER speaker 55: 12,50s -> 13,81s).
 * Format viral giữ nhịp nhanh riêng; không áp -12% lên hook/quiz.
 */
export const CALM_EXPLAINER_TTS_RATE_PERCENT = -12;

/** Viral STEM shorts đọc nhanh; explainer/COFER đọc nam bình tĩnh -12%. */
export function resolveViralTtsRatePercent(contentFormat?: CuratedContentFormat): number {
  if (contentFormat === "quiz_reveal") return 20; // punchy bet/reveal VO
  if (contentFormat === "surprising_number") return 18;
  if (contentFormat === "myth_vs_fact") return 16; // clearer myth-bust diction
  if (isViralContentFormat(contentFormat)) return 18;
  return CALM_EXPLAINER_TTS_RATE_PERCENT;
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
    requestedAudioMode?: M89AudioMode;
    voiceUsed?: boolean;
    voiceAvailable?: boolean;
    musicAvailable?: boolean;
    fallbackReason?: string | null;
    voiceTimingManifestPath?: string;
    voiceTimingManifest?: VoiceTimingManifest;
    /** Publish/commercial gate on the voice provider actually used. */
    voicePublishGate?: VoicePublishGateDecision;
    musicTrackTitle?: string;
    musicProvider?: string;
    musicAuthor?: string;
    musicLicense?: string;
    musicLicenseUrl?: string;
    musicSourceUrl?: string;
    loudnormApplied?: boolean;
    loudnormTargetLufs?: number;
    /** Measured loudness of the delivered file (never just the target). */
    loudnessReport?: LoudnessReport;
    loudnessManifestPath?: string;
    sceneDurationsSec?: number[];
    narrationSource?: "design_plan" | "curated_or_subtitle";
    captionSource?: "design_plan" | "experience" | "voice_timing_manifest";
    renderBinding?: string;
    /** True when Format B text overlay cues were burned into the MP4. */
    textOverlayApplied?: boolean;
    textOverlayCueCount?: number;
    tiktokSafeZoneCompliant?: boolean;
    audioValidation?: {
          requestedMode: M89AudioMode;
          actualMode: M89AudioMode;
          voiceUsed: boolean;
          voiceAvailable: boolean;
          musicAvailable: boolean;
          narrationTracks: number;
          musicTracks: number;
          satisfied: boolean;
          degraded: boolean;
          fallbackReason: string | null;
        };
        /** Internal P1.2 execution report sidecar path; present only for P1-directed renders. */
                p1ExecutionReportPath?: string;
                /** P1.3 frame verification summary (light or deep mode); present only for P1-directed renders. */
                p1VerificationSummary?: P1VerificationSummary;
                /** Verification mode used for this render ("light" default, "deep" for leave-one-out evidence). */
                p1VerificationMode?: "light" | "deep";
            }

/**
 * Test-only injection points for P1.3 failure-integrity tests. Production calls
 * leave both undefined, so the default path is byte-for-byte the prior behavior.
 */
export interface P1ExportTestHooks {
  /** Test-only: rewrite scene segment FFmpeg args (or throw) to inject filter/process failures. */
  sceneSegmentArgs?: (args: string[], context: { sceneIndex: number; scenePath: string }) => string[];
  /** Test-only: rewrite the P1-free fallback args (or throw) to test hard-failure paths. */
  sceneFallbackArgs?: (args: string[], context: { sceneIndex: number; scenePath: string }) => string[];
  /** Test-only: replace sidecar writing to inject sidecar write failures. */
  writeExecutionReport?: (reportPath: string, report: unknown) => void;
}

function localMidTime(durationSec: number): number {
  return durationSec <= 1 ? durationSec / 2 : Math.min(2, Math.max(0.5, durationSec / 2));
}

/**
 * Builds P1-free and (deep mode) leave-one-out reference frames by rendering a
 * single raw RGB frame from the same lavfi source/filter graph. These are the
 * baselines used by export-level verification; they are not full re-renders.
 */
async function buildP1ReferenceFrames(input: {
  experience: M87ComposedExperience;
  scene: M87ComposedScene;
  sceneIndex: number;
  totalScenes: number;
  sceneDurationSec: number;
  sceneStartOffsetSec: number;
  totalDurationSec: number;
  width: number;
  height: number;
  fps: number;
  metrics: Array<[string, string]>;
  locale: M89VideoLocale;
  simulationSnapshot?: Parameters<typeof buildSceneMotionGraphics>[0]["simulationSnapshot"];
  tempDir: string;
  mode: "light" | "deep";
}): Promise<P1ReferenceFrame[]> {
  const localTime = localMidTime(input.sceneDurationSec);
  const variants: Array<{
    variant: P1ReferenceFrame["variant"];
    channels: Partial<Record<"camera" | "lighting" | "medium", boolean>>;
  }> = [{ variant: "base", channels: { camera: false, lighting: false, medium: false } }];
  if (input.mode === "deep") {
    variants.push(
      { variant: "noCamera", channels: { camera: false } },
      { variant: "noLighting", channels: { lighting: false } },
      { variant: "noMedium", channels: { medium: false } }
    );
  }

  // Clamp below the scene end: a candidate exactly at sceneDurationSec has
  // no frame (lavfi d=duration ends there) and extraction returns 0 bytes.
  const lastFrameTime = Math.max(0, input.sceneDurationSec - 1 / Math.max(1, input.fps));
  const candidateTimes = [localTime - 0.4, localTime - 0.2, localTime, localTime + 0.2, localTime + 0.4]
    .map((t) => Number(Math.max(0, Math.min(lastFrameTime, t)).toFixed(3)));

  const refs: P1ReferenceFrame[] = [];
  for (const variant of variants) {
    const graph = buildSceneMotionGraphics({
      experience: input.experience,
      scene: input.scene,
      sceneIndex: input.sceneIndex,
      totalScenes: input.totalScenes,
      sceneDurationSec: input.sceneDurationSec,
      sceneStartOffsetSec: input.sceneStartOffsetSec,
      totalDurationSec: input.totalDurationSec,
      width: input.width,
      height: input.height,
      fps: input.fps,
      metrics: input.metrics,
      locale: input.locale,
      textfileDir: path.join(input.tempDir, `ref_dt_${input.sceneIndex}_${variant.variant}`),
      simulationSnapshot: input.simulationSnapshot,
      p1Channels: variant.channels,
    });

    const candidateFiles: string[] = [];
    for (const candidateTime of candidateTimes) {
      const buffer = renderReferenceRaw({
        lavfiSource: graph.lavfiSource,
        vf: graph.vf,
        localTimeSec: candidateTime,
        width: input.width,
        height: input.height,
        fps: input.fps,
      });
      const filePath = path.join(input.tempDir, `ref_${input.sceneIndex}_${variant.variant}_${candidateFiles.length}.rgb`);
      fs.writeFileSync(filePath, buffer);
      candidateFiles.push(filePath);
    }

    refs.push({
      sceneIndex: input.sceneIndex,
      variant: variant.variant,
      localTimeSec: localTime,
      width: input.width,
      height: input.height,
      filePath: candidateFiles[1] ?? candidateFiles[0]!,
      candidateFiles,
      candidateTimes,
    });
  }
  return refs;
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
    /** AbortSignal xuyên suốt ffmpeg/python: cancel/timeout giết tiến trình con. */
    signal?: AbortSignal;
    /** Test-only failure injection hooks (undefined in production). */
    testHooks?: P1ExportTestHooks;
    /** P1.3 verification mode: "light" (default) or "deep" leave-one-out evidence. */
    p1VerificationMode?: "light" | "deep";
  }): Promise<VideoExportOutput> {
    const { experience, outputDir, options, recentMusicHistoryPath, testHooks, p1VerificationMode, signal } = params;
    const isCancelled = () => Boolean(signal?.aborted) || Boolean(params.isCancelled?.());
  fs.mkdirSync(outputDir, { recursive: true });

  const width = Number(options.width ?? 1920);
  const height = Number(options.height ?? 1080);
  const fps = Number(options.fps ?? 60);
  const bitrateKbps = Number(options.bitrateKbps ?? 5500);
  const locale: M89VideoLocale = options.locale ?? DEFAULT_M89_VIDEO_LOCALE;
  const maxBytes = Number(options.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_BYTES);

  // Scene durations follow authored proportions; optional targetDurationSec scales the full experience.
  const sceneDurs = resolveExportSceneDurations(experience, options);
  const totalDurationSec = Number(sceneDurs.reduce((a, b) => a + b, 0).toFixed(2));
  // Gate G11 (Paul 2026-12-16, gói 0acf4788): cụm caption HIỂN THỊ
  // trên frame tối đa 7 từ, một cụm tại một thời điểm. Chặn ngay
  // đầu exporter, trước render/CREATE, thay vì để QA bắt trên MP4.
  // Renderer karaoke hiện cả câu cũng vi phạm dù spec cue <=7 từ —
  // display cue đưa vào đây phải là cụm hiển thị thật.
  assertCaptionDisplayCues(
    (options.captionCues ?? []).filter(
      (c) => c.text.trim().length > 0 && c.endSec > c.startSec
    )
  );
  // Timeout mỗi lệnh ffmpeg phải scale theo thời lượng video: cap cố
  // định 120s giết render 60s 1080x1920/60fps trên máy chậm/CI không
  // numpy (fallback lavfi) và cả vòng repair re-render, biến video tốt
  // thành FAILED/BLOCKED. Explicit timeoutMs vẫn thắng; trần 15 phút
  // giữ tính chất chống treo.
  const timeoutMs = Number(
    options.timeoutMs ??
      Math.min(900_000, Math.max(DEFAULT_EXPORT_TIMEOUT_MS, Math.ceil(totalDurationSec * 10_000)))
  );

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
        const sceneStartOffsets = sceneDurs.map((_, i) =>
          i === 0 ? 0 : sceneDurs.slice(0, i).reduce((sum, d) => sum + d - 0.35, 0)
        );
        const sceneRenderInfo: P1SceneRenderInfo[] = [];
        const allReferences: P1ReferenceFrame[] = [];
        const verificationMode: "light" | "deep" = p1VerificationMode ?? "light";

    try {
      // P1-directed experiences must run the M8.9 lavfi path so the scene-level creative
          // filters are actually applied. The viral shortcut is a different renderer and
          // ignores P1 creative direction, so bypass it only when a P1 direction exists.
          const useP1CreativePath = Boolean(experience.creativeDirection);
          if (!useP1CreativePath && !isCancelled?.()) {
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
              visualGrammar: options.visualGrammar,
              visualGrammars: options.visualGrammars,
              visualLabels: options.visualLabels,
              visualLayouts: options.visualLayouts,
              visualEvents: options.visualEvents,
              eyePath: options.eyePath,
              tempDir,
              destVideoPath: viralVideoPath,
              timeoutMs,
              signal,
            });
          }
    } catch (viralErr) {
      if (signal?.aborted) throw viralErr;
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
        // EyePath plan (mọi chủ đề) resample theo tỉ lệ scene khi số scene compose khác plan.
        const planEye = options.eyePath?.length
          ? options.eyePath[Math.min(options.eyePath.length - 1, Math.floor((i / Math.max(1, experience.scenes.length)) * options.eyePath.length))]
          : undefined;
        // Layout/events plan resample cùng tỉ lệ: fallback lavfi cũng phải
        // đổi bố cục + reveal nhãn theo nhịp, không khung cứng.
        const planSceneIdx = (len: number) =>
          Math.min(len - 1, Math.floor((i / Math.max(1, experience.scenes.length)) * len));
        const planLayout = options.visualLayouts?.length
          ? options.visualLayouts[planSceneIdx(options.visualLayouts.length)]
          : undefined;
        const planEvents = options.visualEvents?.length
          ? options.visualEvents[planSceneIdx(options.visualEvents.length)]
          : undefined;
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
                  eyePath: planEye,
                  visualLayout: planLayout,
                  visualEvents: planEvents,
                });
                if (!safeZoneLayout.tiktokSafeZoneCompliant) {
                  allSafeZoneCompliant = false;
                }

                if (experience.creativeDirection) {
                          try {
                            allReferences.push(
                              ...(await buildP1ReferenceFrames({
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
                                simulationSnapshot: snap,
                                tempDir,
                                mode: verificationMode,
                              }))
                            );
                          } catch (refErr) {
                            // Verification must never fail a good export because a reference frame
                            // could not be produced; verifyP1Frames will report UNAVAILABLE instead.
                            console.warn("[m89] P1 reference frame unavailable; verification will report UNAVAILABLE:", refErr);
                          }
                        }

                const baseArgs = [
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
                const args = testHooks?.sceneSegmentArgs
                  ? testHooks.sceneSegmentArgs(baseArgs, { sceneIndex: i, scenePath: segPath })
                  : baseArgs;

                try {
                  await trackedExecFile(FFMPEG, args, { timeout: timeoutMs, signal });
                } catch (primaryErr) {
                  const primaryMessage = primaryErr instanceof Error ? primaryErr.message : String(primaryErr);
                  if (!experience.creativeDirection) throw primaryErr;
                  // Fallback: retry the same scene without P1 creative filters. The final
                  // export can still succeed, but the sidecar must report that P1 was not
                  // applied for this scene (PRIMARY_RENDER_FAILED / FALLBACK_RENDER_SUCCEEDED).
                  const fallbackGraph = buildSceneMotionGraphics({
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
                    textfileDir: path.join(tempDir, `fallback_dt_${i}`),
                    simulationSnapshot: snap,
                    eyePath: planEye,
                    visualLayout: planLayout,
                    visualEvents: planEvents,
                    p1Channels: { camera: false, lighting: false, medium: false },
                  });
                  // Rebuild the fallback args explicitly: keep the input, insert -vf,
                  // and drop the original filter so the fallback cannot inherit it.
                  const fallbackArgsBase = [
                    ...baseArgs.slice(0, 5),
                    "-vf",
                    fallbackGraph.vf,
                    ...baseArgs.slice(7),
                  ];
                  const fallbackArgs = testHooks?.sceneFallbackArgs
                    ? testHooks.sceneFallbackArgs(fallbackArgsBase, { sceneIndex: i, scenePath: segPath })
                    : fallbackArgsBase;
                  try {
                    await trackedExecFile(FFMPEG, fallbackArgs, { timeout: timeoutMs, signal });
                    sceneRenderInfo.push({
                      sceneIndex: i,
                      renderPath: "fallback",
                      primaryRenderFailed: primaryMessage,
                      fallbackRenderSucceeded: true,
                    });
                  } catch (fallbackErr) {
                    const fallbackMessage = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
                    throw new Error(
                      `SCENE_RENDER_FAILED: scene ${i} primary render failed (${primaryMessage}); fallback render also failed (${fallbackMessage})`
                    );
                  }
                  segmentPaths.push(segPath);
                  elapsedSec += dur;
                  continue;
                }

                sceneRenderInfo.push({ sceneIndex: i, renderPath: "primary" });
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
          resolveX264Preset(),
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
        { timeout: timeoutMs, signal }
      );
    };

    const audioMode: M89AudioMode = options.audioMode ?? "music_only";
        const requestedAudioMode = audioMode;
        let effectiveAudioMode: M89AudioMode = audioMode;
        let voiceUsed = false;
        let voiceAvailable = false;
        let musicAvailable = false;
        let fallbackReason: string | null = null;
    let voiceTimingManifest: VoiceTimingManifest | undefined;
    let voiceTimingManifestPath: string | undefined;
    const mp4Path = path.join(outputDir, "experience.mp4");
    let musicTrackTitle: string | undefined;
    let musicProvider: string | undefined;
    let musicAuthor: string | undefined;
    let musicLicense: string | undefined;
    let musicLicenseUrl: string | undefined;
    let musicSourceUrl: string | undefined;
    let loudnormApplied = false;
    let loudnormTargetLufsActual: number | undefined;
    let loudnessReport: LoudnessReport | undefined;
    let loudnessManifestPath: string | undefined;
    let audioValidation: VideoExportOutput["audioValidation"];

    // Cues are authored on the planned timeline; xfade transitions shorten
    // the real MP4, so scale cues onto the effective timeline before QA.
    const overlayCues = scaleOverlayCuesToDuration(
      normalizeOverlayCues(options.textOverlay),
      totalDurationSec,
      effectiveTotalDurationSec
    );
    // G11 chống chồng lớp chữ: caption không hiện cùng lúc overlay.
    // Takeaway layer (Amani 58b56a2a) nối cùng validator này khi
    // exporter nhận được timing của nó.
    const overlayTextLayers = overlayCues.map((cue) => ({
      layer: `overlay:${cue.role}`,
      startSec: cue.fromSec,
      endSec: cue.toSec,
      text: cue.text,
    }));
    assertCaptionDisplayCues(
      scaleCaptionCuesToDuration(
        (options.captionCues ?? []).filter(
          (c) => c.text.trim().length > 0 && c.endSec > c.startSec
        ),
        totalDurationSec,
        effectiveTotalDurationSec
      ),
      overlayTextLayers
    );
    const applyTextOverlay = async (srcPath: string, destPath: string): Promise<void> => {
      const filter = buildOverlayFilter({
        cues: overlayCues,
        width,
        height,
        durationSec: effectiveTotalDurationSec,
        textfileDir: path.join(tempDir, "overlay_text"),
      });
      await trackedExecFile(
        FFMPEG,
        [
          "-y",
          "-i",
          srcPath,
          "-vf",
          filter,
          "-c:v",
          "libx264",
          "-preset",
          resolveX264Preset(),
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
          destPath,
        ],
        { timeout: timeoutMs, signal }
      );
    };

    if (options.includeAudio !== false) {
      // Preflight giọng (Abigail: không làm thủ công): job cần giọng thì
      // VieNeu primary (Abigail 2026-12-16, gói 16883a74): provision
      // trước render và fail rõ nếu chưa ready — không rơi Piper lặng lẽ
      // như bản b442987 (thiếu ghim tokenizers<1 làm infer vỡ venv sạch).
      if (audioMode === "voice_and_music" || audioMode === "voice_only") {
        const vieneuStatus = await ensureVieneuProvisioned();
        console.warn("[m89] voice preflight vieneu:", vieneuStatus.state, vieneuStatus.detail);
        if (vieneuStatus.state !== "ready") {
          throw new Error(
            `AUDIO_MODE_UNSATISFIABLE: VieNeu primary not ready (${vieneuStatus.state}: ${vieneuStatus.detail}); fallback Piper bị tắt theo chuẩn Abigail`
          );
        }
      }
      const rawVideoOnlyPath = path.join(tempDir, "video_only_raw.mp4");
      await buildVideoOnlyWithTransitions(rawVideoOnlyPath);
      const videoOnlyPath =
        overlayCues.length > 0 ? path.join(tempDir, "video_only.mp4") : rawVideoOnlyPath;
      if (overlayCues.length > 0) {
        await applyTextOverlay(rawVideoOnlyPath, videoOnlyPath);
      }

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
      const bedFormat = findCuratedStemSpec(experience.topic || experience.title)?.contentFormat;
      if (!isViralContentFormat(bedFormat)) {
        // Explainer chuan 3Blue1Brown (hub 16883a74): pad am tu dung,
        // khong ban quyen, luon co mat — ban b442987 khong nghe thay nhac.
        musicRes = await renderProceduralCalmMusicBed(musicBedPath, effectiveTotalDurationSec);
      } else {
        try {
          musicRes = await resolveTrendEpicMusic(musicBedPath, effectiveTotalDurationSec, {
            excludeTracks: mergedExcludeTracks,
            seed: experience.experienceId,
          });
        } catch {
          try {
            musicRes = await renderMoodMusic(musicBedPath, "epic_trend", effectiveTotalDurationSec);
          } catch {
            musicRes = await renderProceduralCalmMusicBed(musicBedPath, effectiveTotalDurationSec);
          }
        }
      }
      const musicResAny = musicRes as any;
      musicTrackTitle =
        musicResAny.attribution?.title || musicResAny.title || path.basename(musicRes.localPath);
      musicProvider = musicRes.provider;
      musicAuthor = musicResAny.attribution?.author;
      musicLicense = musicResAny.attribution?.license || musicResAny.license;
      musicLicenseUrl = musicResAny.attribution?.licenseUrl;
      musicSourceUrl = musicResAny.attribution?.sourceUrl;
      if (musicTrackTitle && musicProvider !== "ffmpeg_local") {
        recordRecentMusicTrack(musicTrackTitle, musicHistoryPath, RECENT_MUSIC_HISTORY_LIMIT);
      }

      // Optional free Edge Neural TTS voiceover when a voice mode was requested.
                  let voicePath: string | null = null;
                  const viralFormatForAudio = findCuratedStemSpec(experience.topic || experience.title)?.contentFormat;
                  const simulateTtsUnavailable = Boolean((options as { _testTtsUnavailable?: boolean })._testTtsUnavailable);
                  if (audioMode === "voice_and_music" || audioMode === "voice_only") {
                    if (simulateTtsUnavailable) {
                      // Test-only deterministic path: never call an external TTS service.
                      throw new Error("AUDIO_MODE_UNSATISFIABLE: voice requested but TTS was simulated as unavailable (không lặng lẽ music_only)");
                    } else {
                      const rawSegments = (options.narrationSegments ?? [])
                        .filter((seg) => seg.text.trim().length > 0)
                        .map((seg, index) => ({
                          id: `segment-${index + 1}`,
                          sceneId: seg.sceneId,
                          text: seg.text.trim(),
                          spokenText: prepareTtsText(seg.text.trim(), locale),
                          claimIds: seg.claimIds,
                        }));
                      const fallbackText = buildSceneVoiceoverText(
                        experience,
                        locale,
                        options.narrationText
                      );
                      const segments = rawSegments.length
                        ? rawSegments
                        : fallbackText
                            .split(/(?<=[.!?])\s+/)
                            .map((text) => text.trim())
                            .filter((text) => text.length >= 4)
                            .map((text, index) => ({
                              id: `segment-${index + 1}`,
                              text,
                              spokenText: prepareTtsText(text, locale),
                              claimIds: [] as string[],
                            }));
                      if (!segments.length) {
                        throw new Error("AUDIO_MODE_UNSATISFIABLE: voice requested but no narration text was available (không lặng lẽ music_only)");
                      }
                      const ratePercent = resolveViralTtsRatePercent(viralFormatForAudio);
                      const orchestrated = await synthesizeNarrationSegments({
                        // Abigail 2026-12-16: VieNeu qua that, khong fallback Piper.
                        requireProvider: "vieneu_tts",
                        segments,
                        outputDir: outputDir,
                        language: locale,
                        ratePercent,
                        cacheDir: path.join(tempDir, "voice-cache"),
                        synthesize: {
                          // VieNeu primary (chốt 2026-12-16); Edge đã bỏ đường chính.
                          vieneu_tts: async ({ spokenText, outPath, language }) => {
                            const result = await vieneuTtsSynthesize(spokenText, outPath, language);
                            return { localPath: result.localPath, voice: result.voice };
                          },
                          windows_sapi: async ({ spokenText, outPath, language }) => {
                            const result = await windowsSapiSynthesize(spokenText, outPath, language);
                            return { localPath: result.localPath, voice: result.voice };
                          },
                          piper_tts: async ({ spokenText, outPath, language, ratePercent: rate }) => {
                            const result = await piperTtsSynthesize(spokenText, outPath, language, {
                              ratePercent: rate,
                            });
                            return { localPath: result.localPath, voice: result.voice };
                          },
                        },
                      });
                      voicePath = orchestrated.voicePath;
                      voiceUsed = orchestrated.voiceUsed;
                      voiceAvailable = true;
                      fallbackReason = orchestrated.fallbackReason;
                      voiceTimingManifest = orchestrated.manifest;
                      voiceTimingManifestPath = path.join(outputDir, "voice-timing-manifest.json");
                      // G11 trên caption bám thoại thật: cụm hiển thị
                      // 5-7 từ, không chồng nhau, không chồng overlay.
                      // Chặn trước mux/SRT, không giao artifact vi phạm.
                      assertCaptionDisplayCues(
                        buildCaptionCuesFromVisualEvents(
                          orchestrated.manifest.visualEvents
                        ),
                        overlayTextLayers
                      );
                    }
                  }

      // M14-aligned loudness normalization (-14 LUFS, -1.5 dBTP) + smooth fade-in / fade-out + apad so short beds never truncate video
      const loudnessTargetLufs = Number.isFinite(options.loudnessTargetLufs)
        ? Math.max(-17, Math.min(-11, Number(options.loudnessTargetLufs)))
        : -14;
      loudnormTargetLufsActual = loudnessTargetLufs;
      const fadeOutDur = Math.min(0.8, Math.max(0.2, effectiveTotalDurationSec * 0.12));
      const fadeOutSt = Math.max(0.1, Number((effectiveTotalDurationSec - fadeOutDur).toFixed(2)));
      const viralFormat = viralFormatForAudio;
      const sfxFilter = buildTransitionSfxFilter(effectiveSceneDurs, { contentFormat: viralFormat });

      if (voicePath && audioMode === "voice_only") {
        const voiceOnlyFilter = `[1:a]volume=1.0,afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=${fadeOutDur.toFixed(2)},apad=whole_dur=${effectiveTotalDurationSec.toFixed(3)},${buildLoudnormFilter(loudnessTargetLufs)}[aout]`;
        await trackedExecFile(
          FFMPEG,
          [
            "-y",
            "-i",
            videoOnlyPath,
            "-i",
            voicePath,
            "-filter_complex",
            voiceOnlyFilter,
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
          { timeout: timeoutMs, signal }
        );
      } else if (voicePath) {
        const duckFilter = buildDuckedVoiceMusicFilter({
          musicInputIndex: 1,
          voiceInputIndex: 2,
          durationSec: effectiveTotalDurationSec,
          loudnormFilter: buildLoudnormFilter(loudnessTargetLufs),
          // Bed procedural da o muc nen; track library can ha truoc ducking.
          musicBaseVolume:
            musicProvider === "ffmpeg_local_procedural"
              ? 1.5
              : resolveViralBgmDuckVolume(viralFormat) * 2,
          sfxFilter,
        });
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
            duckFilter,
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
          { timeout: timeoutMs, signal }
        );
      } else {
        const audioFilter = `${buildLoudnormFilter(loudnessTargetLufs)},afade=t=in:st=0:d=0.35,afade=t=out:st=${fadeOutSt}:d=${fadeOutDur.toFixed(2)},apad=whole_dur=${effectiveTotalDurationSec.toFixed(3)}`;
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
          { timeout: timeoutMs, signal }
        );
      }
      if (audioMode === "voice_only") {
        // VOICE_ONLY must not carry a music bed in the final file, even if a bed was generated.
        musicTrackTitle = undefined;
        musicProvider = undefined;
        musicAuthor = undefined;
        musicLicense = undefined;
        musicLicenseUrl = undefined;
        musicSourceUrl = undefined;
        musicAvailable = false;
      } else {
        musicAvailable = Boolean(musicTrackTitle || musicProvider) || effectiveAudioMode === "voice_and_music";
      }
      voiceAvailable = voiceUsed;
      audioValidation = {
        requestedMode: requestedAudioMode,
        actualMode: effectiveAudioMode,
        voiceUsed,
        voiceAvailable,
        musicAvailable,
        narrationTracks: voiceUsed ? 1 : 0,
        musicTracks: audioMode === "voice_only" ? 0 : 1,
        satisfied:
                  effectiveAudioMode === requestedAudioMode ||
                  (requestedAudioMode === "voice_and_music" && effectiveAudioMode === "music_only"),
        degraded: effectiveAudioMode !== requestedAudioMode,
        fallbackReason,
      };
      loudnormApplied = true;
    } else if (overlayCues.length > 0) {
      const rawMp4Path = path.join(tempDir, "video_only_raw.mp4");
      await buildVideoOnlyWithTransitions(rawMp4Path);
      await applyTextOverlay(rawMp4Path, mp4Path);
    } else {
      await buildVideoOnlyWithTransitions(mp4Path);
    }

    // Loudness honesty gate: a single dynamic loudnorm pass can miss its
    // target by several LU (QA measured -17.70 LUFS on a sample declared
    // -14), and targeting TP=-1.5 in the filter shipped an MP4 measuring
    // -1.23 dBTP (Paul re-QA) because dynamic loudnorm is not a hard
    // limiter and AAC encode overshoots. Measure the rendered file, then
    // apply bounded correction passes planned from that measurement —
    // loudnorm (TP target -2.0, 0.5 dB margin) while LUFS is outside
    // target ±1, an exact true-peak trim or limiter when only the peak
    // exceeds the -1.5 dBTP ceiling — re-measuring the final encoded
    // artifact after every pass, and ship the measurements, never the
    // declared target alone, in loudness-manifest.json.
    if (loudnormApplied && loudnormTargetLufsActual != null) {
      const history: LoudnessSample[] = [];
      const correctionKinds: string[] = [];
      let correctionPasses = 0;
      let measured = await measureMp4Loudness(mp4Path, timeoutMs);
      if (measured) history.push(measured);
      let plan = measured
        ? planLoudnessCorrection(measured, loudnormTargetLufsActual, correctionPasses)
        : null;
      while (measured && plan) {
        const correctedPath = path.join(tempDir, `loudness_corrected_${correctionPasses}.mp4`);
        await trackedExecFile(
          FFMPEG,
          [
            "-y",
            "-i",
            mp4Path,
            "-map",
            "0:v:0",
            "-map",
            "0:a:0",
            "-c:v",
            "copy",
            "-af",
            plan.filter,
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-movflags",
            "+faststart",
            correctedPath,
          ],
          { timeout: timeoutMs, signal }
        );
        fs.renameSync(correctedPath, mp4Path);
        correctionKinds.push(plan.kind);
        correctionPasses += 1;
        // Re-measure the delivered artifact after encode, never an
        // intermediate: encode overshoot is exactly what broke the
        // true-peak ceiling last time.
        measured = await measureMp4Loudness(mp4Path, timeoutMs);
        if (measured) history.push(measured);
        plan = measured
          ? planLoudnessCorrection(measured, loudnormTargetLufsActual, correctionPasses)
          : null;
      }
      loudnessReport = buildLoudnessReport({
        targetLufs: loudnormTargetLufsActual,
        history,
        correctionPasses,
        correctionKinds,
        // Every history entry was measured on mp4Path itself (AAC in
        // MP4), re-measured after each correction encode. The manifest
        // must say so: stacked MP3->AAC encode overshoot (Paul sim:
        // TP -2.22 -> -0.76 dBTP) makes pre-encode numbers worthless.
        measuredArtifact:
          "experience.mp4 (final encoded MP4/AAC artifact, re-measured after every correction pass)",
      });
      loudnessManifestPath = path.join(outputDir, "loudness-manifest.json");
      fs.writeFileSync(
        loudnessManifestPath,
        JSON.stringify({ schemaVersion: "loudness-manifest.v1", ...loudnessReport }, null, 2),
        "utf8"
      );
    }

    let srtPath: string | undefined;
    const designCaptionCues = scaleCaptionCuesToDuration(
      (options.captionCues ?? []).filter(
        (c) => c.text.trim().length > 0 && c.endSec > c.startSec
      ),
      totalDurationSec,
      effectiveTotalDurationSec
    );
    // Caption bám thoại thật (Paul G9 integrate2 d1c6364: lưới cảnh
    // 6,5s lệch trung vị 4,52s): khi đã synth giọng, SRT lấy mốc
    // câu/cụm từ voice timing manifest (segment đo thật) thay vì
    // captionCues lưới thiết kế. Không có giọng thì giữ đường cũ.
    const voiceCaptionCues = voiceTimingManifest
      ? buildCaptionCuesFromVisualEvents(voiceTimingManifest.visualEvents)
      : [];
    if (options.includeSubtitles !== false) {
      srtPath = path.join(outputDir, "subtitles.srt");
      fs.writeFileSync(
        srtPath,
        voiceCaptionCues.length > 0
          ? buildCaptionCuesSrt(voiceCaptionCues)
          : designCaptionCues.length > 0
            ? buildCaptionCuesSrt(designCaptionCues)
            : buildExperienceSrt(experience, locale, effectiveSceneDurs),
        "utf8"
      );
    }

    // Extract a real representative decoded frame to verify full video decodability
    const framePreviewPath = path.join(outputDir, "frame_preview.png");
    await trackedExecFile(
      FFMPEG,
      ["-y", "-ss", "0.5", "-i", mp4Path, "-frames:v", "1", framePreviewPath],
      { timeout: timeoutMs, signal }
    );

    const st = fs.statSync(mp4Path);
        assertSizeWithinLimit(st.size, maxBytes);

        let p1ExecutionReportPath: string | undefined;
        let p1VerificationSummary: P1VerificationSummary | undefined;
        if (experience.creativeDirection) {
          const analyses = experience.scenes.map((scene, index) =>
            buildP1CreativeFiltersDetailed(scene, width, height, sceneDurs[index] ?? scene.durationSec, fps)
          );
          const verification = verifyP1Frames({
            mp4Path,
            sceneDurations: sceneDurs,
            sceneStartOffsets,
            fps,
            width,
            height,
            analyses,
            sceneHasDirection: experience.scenes.map((scene) => Boolean(scene.creativeDirection)),
            references: allReferences,
            sceneRenderInfo,
            mode: verificationMode,
            generatedAt: new Date().toISOString(),
          });
          p1VerificationSummary = verification;
          const executionReports = buildP1ExecutionReports(experience, sceneDurs, fps, width, height, {
            verifications: verification.scenes,
            summary: {
              overallStatus: verification.overallStatus,
              mode: verification.mode,
              scenes: verification.scenes,
            },
            renderPaths: sceneRenderInfo.map((r) => r.renderPath),
            primaryRenderFailed: sceneRenderInfo.map((r) => r.primaryRenderFailed),
            fallbackRenderSucceeded: sceneRenderInfo.map((r) => r.fallbackRenderSucceeded),
            timestamp: new Date().toISOString(),
          });
          p1ExecutionReportPath = path.join(outputDir, "p1_execution_report.json");
          const report = {
            schemaVersion: "p1.execution.report.v1",
            experienceId: experience.experienceId,
            generatedAt: new Date().toISOString(),
            sceneCount: executionReports.length,
            scenes: executionReports,
            verification: {
              schemaVersion: "p1.verification.v1",
              mode: verification.mode,
              overallStatus: verification.overallStatus,
              sceneCount: verification.sceneCount,
              passedFields: verification.passedFields,
              failedFields: verification.failedFields,
              unavailableFields: verification.unavailableFields,
              notApplicableFields: verification.notApplicableFields,
              scenes: verification.scenes,
            },
          };
          try {
            if (testHooks?.writeExecutionReport) testHooks.writeExecutionReport(p1ExecutionReportPath, report);
            else fs.writeFileSync(p1ExecutionReportPath, JSON.stringify(report, null, 2));
          } catch (err) {
            p1ExecutionReportPath = undefined;
            p1VerificationSummary = {
              ...verification,
              sidecarWriteFailed: true,
              sidecarWriteError: err instanceof Error ? err.message : String(err),
            };
          }
        }

        return {
          mp4Path,
          srtPath,
          framePreviewPath,
          expectedDurationSec: effectiveTotalDurationSec,
          width,
          height,
          fps,
          audioMode: effectiveAudioMode,
          requestedAudioMode,
          voiceUsed,
          voiceAvailable,
          musicAvailable,
          fallbackReason,
          voiceTimingManifestPath,
          voiceTimingManifest,
          voicePublishGate: voiceTimingManifest?.publishGate,
          musicTrackTitle,
          musicProvider,
          musicAuthor,
          musicLicense,
          musicLicenseUrl,
          musicSourceUrl,
          loudnormApplied,
          loudnormTargetLufs: loudnormApplied ? loudnormTargetLufsActual : undefined,
          loudnessReport,
          loudnessManifestPath,
          sceneDurationsSec: effectiveSceneDurs,
          narrationSource: (options.narrationText ?? "").trim().length >= 4
            ? "design_plan"
            : "curated_or_subtitle",
          captionSource:
            voiceCaptionCues.length > 0
              ? "voice_timing_manifest"
              : designCaptionCues.length > 0
                ? "design_plan"
                : "experience",
          renderBinding: options.renderBinding,
          textOverlayApplied: overlayCues.length > 0,
          textOverlayCueCount: overlayCues.length,
          tiktokSafeZoneCompliant: allSafeZoneCompliant,
          audioValidation,
                    p1ExecutionReportPath,
                    p1VerificationSummary,
                    p1VerificationMode: verificationMode,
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
 * Measure integrated loudness of a rendered MP4 with ffmpeg loudnorm analysis.
 * Returns null (never a fabricated value) when ffmpeg is unavailable, the file
 * has no audio, or the analysis output cannot be parsed.
 */
export async function measureMp4Loudness(
  mp4Path: string,
  timeoutMs = 60_000
): Promise<LoudnessMeasurement | null> {
  try {
    const res = await trackedExecFile(
      FFMPEG,
      ["-hide_banner", "-i", mp4Path, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
      { timeout: timeoutMs }
    );
    return parseLoudnormAnalysis(`${res.stderr}\n${res.stdout}`);
  } catch (err) {
    const e = err as { stderr?: string; stdout?: string; message?: string };
    return parseLoudnormAnalysis(`${e.stderr ?? ""}\n${e.stdout ?? ""}\n${e.message ?? ""}`);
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
    requestedAudioMode?: M89AudioMode;
    voiceUsed?: boolean;
    voiceAvailable?: boolean;
    musicAvailable?: boolean;
    fallbackReason?: string | null;
    audioValidation?: M89ExportValidationResult["audio"];
  musicTrackTitle?: string;
  musicProvider?: string;
  musicAuthor?: string;
  musicLicense?: string;
  musicLicenseUrl?: string;
  musicSourceUrl?: string;
  loudnormApplied?: boolean;
  loudnormTargetLufs?: number;
  tiktokSafeZoneCompliant?: boolean;
  p1VerificationSummary?: P1VerificationSummary;
  sceneDurationsSec?: number[];
  narrationSource?: string;
  captionSource?: string;
  renderBinding?: string;
  measureLoudness?: boolean;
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
    metadata.requestedAudioMode = params.requestedAudioMode ?? params.audioMode ?? "music_only";
    metadata.voiceUsed = Boolean(params.voiceUsed);
    metadata.voiceAvailable = params.voiceAvailable ?? Boolean(params.voiceUsed);
    metadata.musicAvailable = params.musicAvailable;
    metadata.fallbackReason = params.fallbackReason ?? null;
    if (params.musicTrackTitle) metadata.musicTrackTitle = params.musicTrackTitle;
    if (params.musicProvider) metadata.musicProvider = params.musicProvider;
    if (params.musicAuthor) metadata.musicAuthor = params.musicAuthor;
    if (params.musicLicense) metadata.musicLicense = params.musicLicense;
    if (params.musicLicenseUrl) metadata.musicLicenseUrl = params.musicLicenseUrl;
    if (params.musicSourceUrl) metadata.musicSourceUrl = params.musicSourceUrl;
    if (params.loudnormApplied !== undefined) metadata.loudnormApplied = params.loudnormApplied;
    if (params.loudnormTargetLufs !== undefined) metadata.loudnormTargetLufs = params.loudnormTargetLufs;
    if (params.tiktokSafeZoneCompliant !== undefined) metadata.tiktokSafeZoneCompliant = params.tiktokSafeZoneCompliant;
    metadata.audioValidation =
      params.audioValidation ?? {
        requestedMode: params.requestedAudioMode ?? params.audioMode ?? "music_only",
        actualMode: params.audioMode ?? "music_only",
        voiceUsed: Boolean(params.voiceUsed),
        voiceAvailable: params.voiceAvailable ?? Boolean(params.voiceUsed),
        musicAvailable: params.musicAvailable,
        narrationTracks: params.voiceUsed ? 1 : 0,
        musicTracks: params.musicAvailable ? 1 : 0,
        satisfied:
          (params.requestedAudioMode ?? params.audioMode ?? "music_only") === (params.audioMode ?? "music_only"),
        degraded: (params.requestedAudioMode ?? params.audioMode ?? "music_only") !== (params.audioMode ?? "music_only"),
        fallbackReason: params.fallbackReason ?? null,
      };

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

  if (params.p1VerificationSummary) {
    metadata.p1VerificationSummary = params.p1VerificationSummary;
    metadata.p1VerificationMode = params.p1VerificationSummary.mode;
  }
  if (params.sceneDurationsSec) metadata.sceneDurationsSec = params.sceneDurationsSec;
  if (params.narrationSource) metadata.narrationSource = params.narrationSource;
  if (params.captionSource) metadata.captionSource = params.captionSource;
  if (params.renderBinding) metadata.renderBinding = params.renderBinding;

  if (params.expectAudio && aStream && params.measureLoudness !== false) {
    const loudness = await measureMp4Loudness(params.mp4Path);
    if (loudness) {
      metadata.loudnessLufs = loudness.loudnessLufs;
      metadata.truePeakDbtp = loudness.truePeakDbtp;
      metadata.loudnessRangeLu = loudness.loudnessRangeLu;
      metadata.loudnessMeasured = true;
      if (loudness.loudnessLufs >= -15 && loudness.loudnessLufs <= -13 &&
          (loudness.truePeakDbtp == null || loudness.truePeakDbtp <= -1)) {
        checksPassed.push(
          `FFmpeg loudnorm analysis measured ${loudness.loudnessLufs} LUFS (target -14±1), true peak ${loudness.truePeakDbtp ?? "?"} dBTP`
        );
      } else {
        warnings.push(
          `Measured loudness ${loudness.loudnessLufs} LUFS / true peak ${loudness.truePeakDbtp ?? "?"} dBTP is outside -14±1 LUFS, <=-1 dBTP`
        );
      }
    } else {
      metadata.loudnessMeasured = false;
      warnings.push("Loudness measurement unavailable (ffmpeg loudnorm analysis produced no parseable result)");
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
        audio: metadata.audioValidation as M89ExportValidationResult["audio"],
      };
}
