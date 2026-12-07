import { FREE_DURATION_MAX_SEC, FREE_DURATION_MIN_SEC } from "../pipeline/durationIntegrity.js";

export type VideoMode = "faceless" | "avatar" | "cinematic";
export type Language = "en" | "vi";
export type MediaType = "image" | "video" | "mixed";
export type Transition = "fade" | "none";
export type Platform = "tiktok" | "instagram" | "youtube";

export interface CreateVideoJobInput {
  topic: string;
  mode?: VideoMode;
  language?: Language;
  durationTarget?: number;
  userId?: string;
  projectId?: string;
}

export interface SceneInput {
  sceneNumber: number;
  type: MediaType;
  mediaPath: string;
  durationSec: number;
  transition?: Transition;
}

export interface AudioInput {
  voiceoverPath?: string;
  musicPath?: string;
  musicVolume?: number;
}

export interface SubtitleInput {
  text: string;
  startSec: number;
  endSec: number;
}

export interface CreateRenderJobInput {
  videoJobId: string;
  width?: number;
  height?: number;
  fps?: number;
  scenes: SceneInput[];
  audio?: AudioInput;
  subtitles?: SubtitleInput[];
  outputPath: string;
}

export interface PublishVideoInput {
  videoJobId: string;
  platform: Platform;
  title: string;
  description?: string;
  hashtags?: string[];
  thumbnailUrl?: string;
  /** When true, never call platform adapters / TikTok. */
  dryRun?: boolean;
}

function validateString(value: unknown, field: string, min = 1, max = 500): string {
  if (typeof value !== "string") throw new Error(`${field}: must be a string`);
  if (value.length < min || value.length > max) throw new Error(`${field}: length must be ${min}-${max}`);
  return value;
}

function validateNumber(value: unknown, field: string, min = 1, max = 300): number {
  if (typeof value !== "number" || !Number.isInteger(value)) throw new Error(`${field}: must be an integer`);
  if (value < min || value > max) throw new Error(`${field}: must be ${min}-${max}`);
  return value;
}

function validateNumberFloat(value: unknown, field: string, min = 0, max = 1): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${field}: must be a finite number`);
  }
  if (value < min || value > max) throw new Error(`${field}: must be ${min}-${max}`);
  return value;
}

function validateEnum<T extends string>(value: unknown, field: string, allowed: T[]): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new Error(`${field}: must be one of ${allowed.join(", ")}`);
  }
  return value as T;
}

function castEnum<T extends string>(value: unknown, field: string, allowed: T[]): T | undefined {
  if (value === undefined || value === null) return undefined;
  return validateEnum(value as string, field, allowed);
}

function validateAudio(obj: Record<string, unknown> | undefined): { voiceoverPath?: string; musicPath?: string; musicVolume?: number } | undefined {
  if (!obj) return undefined;
  return {
    voiceoverPath: obj.voiceoverPath ? validateString(obj.voiceoverPath, "voiceoverPath") : undefined,
    musicPath: obj.musicPath ? validateString(obj.musicPath, "musicPath") : undefined,
    musicVolume:
      typeof obj.musicVolume === "number" && Number.isFinite(obj.musicVolume)
        ? validateNumberFloat(obj.musicVolume, "musicVolume", 0, 1)
        : undefined,
  };
}

export function validateCreateVideoJob(data: unknown): CreateVideoJobInput {
  if (typeof data !== "object" || data === null) throw new Error("Body must be an object");
  const obj = data as Record<string, unknown>;
  return {
    topic: validateString(obj.topic, "topic"),
    mode: castEnum(obj.mode, "mode", ["faceless", "avatar", "cinematic"]),
    language: castEnum(obj.language, "language", ["en", "vi"]),
    durationTarget:
      obj.durationTarget == null || obj.durationTarget === ""
        ? undefined
        : typeof obj.durationTarget === "number" && !Number.isFinite(obj.durationTarget)
          ? undefined
          : validateNumber(
              obj.durationTarget,
              "durationTarget",
              FREE_DURATION_MIN_SEC,
              FREE_DURATION_MAX_SEC
            ),
    userId: obj.userId ? validateString(obj.userId, "userId") : undefined,
    projectId: obj.projectId ? validateString(obj.projectId, "projectId") : undefined,
  };
}

function optionalIntOr(
  raw: unknown,
  field: string,
  min: number,
  max: number,
  fallback: number
): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) ? Math.floor(fallback) : min;
  if (raw == null || raw === "") return fb;
  if (typeof raw === "number" && !Number.isFinite(raw)) return fb;
  return validateNumber(raw, field, min, max);
}

export function validateCreateRenderJob(data: unknown): CreateRenderJobInput {
  if (typeof data !== "object" || data === null) throw new Error("Body must be an object");
  const obj = data as Record<string, unknown>;
  return {
    videoJobId: validateString(obj.videoJobId, "videoJobId"),
    width: optionalIntOr(obj.width, "width", 1, 7680, 1080),
    height: optionalIntOr(obj.height, "height", 1, 4320, 1920),
    fps: optionalIntOr(obj.fps, "fps", 1, 120, 30),
    scenes: (obj.scenes as unknown[] || []).map((s, i) => {
      if (typeof s !== "object" || s === null) throw new Error(`scenes[${i}]: must be object`);
      const scene = s as Record<string, unknown>;
      return {
        sceneNumber: validateNumber(scene.sceneNumber, `scenes[${i}].sceneNumber`),
        type: validateEnum(scene.type as string, `scenes[${i}].type`, ["image", "video", "mixed"]),
        mediaPath: validateString(scene.mediaPath, `scenes[${i}].mediaPath`),
        durationSec: validateNumberFloat(
          scene.durationSec,
          `scenes[${i}].durationSec`,
          0.1,
          600
        ),
        transition: scene.transition ? castEnum(scene.transition, `scenes[${i}].transition`, ["fade", "none"]) : undefined,
      };
    }),
    audio: obj.audio ? validateAudio(obj.audio as Record<string, unknown>) : undefined,
    subtitles: (obj.subtitles as unknown[] || []).map((s, i) => {
      if (typeof s !== "object" || s === null) throw new Error(`subtitles[${i}]: must be object`);
      const sub = s as Record<string, unknown>;
      const startSec = validateNumberFloat(sub.startSec, `subtitles[${i}].startSec`, 0, 36_000);
      const endSec = validateNumberFloat(sub.endSec, `subtitles[${i}].endSec`, 0, 36_000);
      if (endSec < startSec) {
        throw new Error(`subtitles[${i}]: endSec must be >= startSec`);
      }
      return {
        text: validateString(sub.text, `subtitles[${i}].text`),
        startSec,
        endSec,
      };
    }),
    outputPath: validateString(obj.outputPath, "outputPath"),
  };
}

export function validatePublishVideo(data: unknown): {
  videoJobId: string;
  platform: Platform;
  title: string;
  description?: string;
  hashtags?: string[];
  thumbnailUrl?: string;
  dryRun?: boolean;
} {
  if (typeof data !== "object" || data === null) throw new Error("Body must be an object");
  const obj = data as Record<string, unknown>;
  return {
    videoJobId: validateString(obj.videoJobId, "videoJobId"),
    platform: validateEnum(obj.platform as string, "platform", ["tiktok", "instagram", "youtube"]),
    title: validateString(obj.title, "title", 1, 200),
    description: obj.description ? validateString(obj.description, "description", 0, 2000) : undefined,
    hashtags: (obj.hashtags as unknown[] || []).map((h) => validateString(h, "hashtag")),
    thumbnailUrl: obj.thumbnailUrl ? validateString(obj.thumbnailUrl, "thumbnailUrl") : undefined,
    dryRun: typeof obj.dryRun === "boolean" ? obj.dryRun : undefined,
  };
}
