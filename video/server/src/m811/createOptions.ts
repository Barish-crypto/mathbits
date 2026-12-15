/**
 * M8.11 production create options.
 *
 * Keeps the existing zero-config defaults while making duration, language, scene count,
 * audio mode and viral preference explicit and validated. Unknown values fail loudly;
 * they are never silently replaced by defaults.
 */
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { isViralContentFormat } from "../agents/manager.js";
import {
  normalizeOverlayCues,
  type M89TextOverlayCue,
} from "../m89/textOverlay.js";
import { parseGhiTopicPackage, type GhiTopicPackage } from "./ghiTopicAdapter.js";

export type M811AudioMode = "voice_and_music" | "music_only" | "voice_only";
export type M811Language = "vi" | "en";

export const M811_DEFAULT_DURATION_TARGET_SEC = 90;
export const M811_MIN_DURATION_TARGET_SEC = 8;
export const M811_MAX_DURATION_TARGET_SEC = 120;
export const M811_DEFAULT_SCENE_COUNT = 15;
export const M811_MAX_SCENE_COUNT = 24;
export const M811_MIN_SCENE_SEC = 1.5;

export interface NormalizedM811CreateOptions {
  durationTargetSec: number;
  /** True when the caller set duration explicitly; otherwise DesignPlan format duration drives render. */
  durationExplicit: boolean;
  language: M811Language;
  sceneCount: number;
  /** True when the caller set sceneCount explicitly; otherwise DesignPlan scene count drives compose. */
  sceneCountExplicit: boolean;
  audioMode?: M811AudioMode;
  preferViralFormats?: boolean;
  /** Disable near-duplicate topic redirect (controlled format experiments). */
  allowTopicRepeat?: boolean;
  /** Format B timeline text overlay cues burned into the MP4. */
  textOverlay?: M89TextOverlayCue[];
  /** Gói chủ đề GHI đã parse/validate (ghi-topic-package.v1), khi caller gửi kèm. */
  ghiPackage?: GhiTopicPackage;
}

export interface M811CreateOptionInput {
  durationTargetSec?: number | string | null;
  language?: string | null;
  sceneCount?: number | string | null;
  audioMode?: string | null;
  preferViralFormats?: boolean | string | null;
  allowTopicRepeat?: boolean | string | null;
  textOverlay?: unknown;
  /** Gói chủ đề GHI (unknown JSON) — parse/validate fail-loud, cấp defaults language/duration/scene. */
  ghiPackage?: unknown;
}

function parseInteger(
  value: number | string | null | undefined,
  name: string,
  fallback: number,
  min: number,
  max: number
): number {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    throw new Error(`M811_INVALID_${name}: expected an integer, got "${String(value)}"`);
  }
  if (parsed < min || parsed > max) {
    throw new Error(`M811_INVALID_${name}: expected ${min}..${max}, got ${parsed}`);
  }
  return parsed;
}

function parseLanguage(value: string | null | undefined): M811Language {
  if (value === undefined || value === null || value.trim() === "") return "vi";
  const normalized = value.trim().toLowerCase();
  if (["vi", "vie", "vietnamese", "tiếng việt", "tieng viet"].includes(normalized)) return "vi";
  if (["en", "eng", "english"].includes(normalized)) return "en";
  throw new Error(`M811_INVALID_LANGUAGE: expected "vi" or "en", got "${value}"`);
}

function parseBoolean(
  value: boolean | string | null | undefined,
  name: string,
  fallback?: boolean
): boolean | undefined {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "boolean") return value;
  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`M811_INVALID_${name}: expected boolean, got "${String(value)}"`);
}

export function parseAudioMode(value: string | null | undefined): M811AudioMode | undefined {
  if (value === undefined || value === null || value.trim() === "") return undefined;
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (
    normalized === "voice-and-music" ||
    normalized === "voiceandmusic" ||
    normalized === "voice+music"
  ) {
    return "voice_and_music";
  }
  if (normalized === "music-only" || normalized === "musiconly") return "music_only";
  if (normalized === "voice-only" || normalized === "voiceonly") return "voice_only";
  throw new Error(`M811_INVALID_AUDIO_MODE: expected voice_and_music, music_only or voice_only, got "${value}"`);
}

/**
 * Validate and normalize production CREATE options.
 *
 * - durationTargetSec defaults to 90s (Abigail 2026-12-15), language to vi, sceneCount to 15.
 * - sceneCount and duration must satisfy sceneDuration >= 1.5s.
 * - invalid values throw; callers/API map the message to a validation error.
 */
export function normalizeM811CreateOptions(input: M811CreateOptionInput = {}): NormalizedM811CreateOptions {
  // Gói GHI validate trước mọi default: gói sai dừng ngay với
  // GHI_PACKAGE_INVALID, không tạo job/trừ credit. Caller set tường minh
  // language/duration/scene vẫn thắng defaults của gói.
  const ghiPackage = input.ghiPackage !== undefined ? parseGhiTopicPackage(input.ghiPackage) : undefined;
  const durationTargetSec = parseInteger(
    input.durationTargetSec,
    "DURATION_TARGET_SEC",
    ghiPackage?.durationTargetSec ?? M811_DEFAULT_DURATION_TARGET_SEC,
    M811_MIN_DURATION_TARGET_SEC,
    M811_MAX_DURATION_TARGET_SEC
  );
  const language = input.language === undefined || input.language === null || String(input.language).trim() === ""
    ? (ghiPackage?.language ?? parseLanguage(input.language))
    : parseLanguage(input.language);
  const sceneCountExplicit =
    (input.sceneCount !== undefined && input.sceneCount !== null && input.sceneCount !== "") ||
    ghiPackage?.sceneCount !== undefined;
  // Explicit short duration without explicit scenes must not inherit the
  // 90s/15-scene default and then fail its own constraint (12s/15 scenes).
  const derivedSceneCount = ghiPackage?.sceneCount ?? Math.max(
    1,
    Math.min(M811_MAX_SCENE_COUNT, Math.round(durationTargetSec / 6)),
  );
  const sceneCount = parseInteger(
    input.sceneCount,
    "SCENE_COUNT",
    derivedSceneCount,
    1,
    M811_MAX_SCENE_COUNT
  );
  if (durationTargetSec / sceneCount < M811_MIN_SCENE_SEC) {
    throw new Error(
      `M811_SCENE_DURATION_CONSTRAINT: ${durationTargetSec}s / ${sceneCount} scenes is below ${M811_MIN_SCENE_SEC}s per scene`
    );
  }
  const audioMode = parseAudioMode(input.audioMode);
  const preferViralFormats = parseBoolean(input.preferViralFormats, "PREFER_VIRAL_FORMATS");
  const allowTopicRepeat = parseBoolean(input.allowTopicRepeat, "ALLOW_TOPIC_REPEAT");
  const textOverlay =
    input.textOverlay === undefined ? undefined : normalizeOverlayCues(input.textOverlay);
  return {
    durationTargetSec,
    durationExplicit:
      (input.durationTargetSec !== undefined && input.durationTargetSec !== null && input.durationTargetSec !== "") ||
      ghiPackage?.durationTargetSec !== undefined,
    language,
    sceneCount,
    sceneCountExplicit,
    ...(audioMode ? { audioMode } : {}),
    ...(preferViralFormats !== undefined ? { preferViralFormats } : {}),
    ...(allowTopicRepeat !== undefined ? { allowTopicRepeat } : {}),
    ...(textOverlay && textOverlay.length > 0 ? { textOverlay } : {}),
    ...(ghiPackage ? { ghiPackage } : {}),
  };
}

/**
 * True when a curated topic is a myth/quiz/number viral format.
 * Exposed here so option defaults and M811 audio selection share one rule.
 */
export function isViralCuratedTopic(topic: string | undefined): boolean {
  if (!topic) return false;
  return isViralContentFormat(findCuratedStemSpec(topic)?.contentFormat);
}