/**
 * M8.7 — Audio, Narration & Subtitle Composition Layer
 *
 * Reuses existing infrastructure with ZERO duplication:
 *  - M7.8 voiceSelector (`probeAudioCapabilities`, `selectVoiceForRequest`)
 *  - Existing subtitle pipeline (`buildVoiceSyncedSubtitles`, `clampSubtitleCuesToMediaCap`, `sanitizeSpokenScript`)
 *
 * Never fabricates audio files; degrades cleanly to explicit text/caption fallback on failure or missing TTS keys.
 */
import { probeAudioCapabilities, selectVoiceForRequest } from "../m78/voiceSelector.js";
import {
  buildVoiceSyncedSubtitles,
  clampSubtitleCuesToMediaCap,
  sanitizeSpokenScript,
} from "../pipeline/subtitleTiming.js";
import type {
  M87AudioTrackConfig,
  M87NarrationSegment,
  M87SubsystemFailure,
  M87SubtitleCueRecord,
} from "./types.js";

export interface BuiltSceneAudioSubtitles {
  narrationSegments: M87NarrationSegment[];
  subtitleCues: M87SubtitleCueRecord[];
  failures: M87SubsystemFailure[];
}

export async function resolveM87AudioCapability(options?: {
  simulateAudioFailure?: boolean;
  domain?: string;
  language?: string;
}): Promise<{
  tracks: M87AudioTrackConfig[];
  selectedVoice: string;
  providerName: string;
  audioStatus: M87NarrationSegment["audioStatus"];
  fallbackReason?: string;
  failure?: M87SubsystemFailure;
}> {
  if (options?.simulateAudioFailure) {
    const failure: M87SubsystemFailure = {
      failureId: `m87-fail-audio-${Date.now().toString(36)}`,
      subsystem: "audio_narration",
      severity: "warning",
      code: "AUDIO_PROVIDER_FAILED_FALLBACK_ACTIVE",
      message: "Audio narration synthesis failed; continuing experience with synchronized captions and text transcript.",
      fallbackApplied: "text_caption_fallback",
      recoverable: true,
      timestamp: new Date().toISOString(),
    };
    return {
      tracks: [
        { trackId: "track-narration", kind: "narration", label: "Scene Narration", volume: 1.0, muted: false, providerStatus: "fallback_text_only", note: failure.message },
        { trackId: "track-bgm", kind: "background_ambient", label: "Subtle Ambient Bed", volume: 0.15, muted: true, providerStatus: "unavailable", note: "Muted while audio fallback is active." },
        { trackId: "track-sfx", kind: "sfx", label: "Interaction Cues", volume: 0.35, muted: false, providerStatus: "fallback_text_only", note: "Visual cue highlights active." },
      ],
      selectedVoice: "caption_fallback",
      providerName: "none",
      audioStatus: "failed_with_fallback",
      fallbackReason: failure.message,
      failure,
    };
  }

  try {
    const caps = await probeAudioCapabilities();
    const voice = selectVoiceForRequest(caps, {
      language: options?.language || "en",
      preferredProvider: "auto",
    });
    const hasRealProvider = Boolean(
      voice.selectedProvider && voice.selectedProvider !== "none" && voice.selectedVoice
    );
    const status: M87NarrationSegment["audioStatus"] = hasRealProvider ? "provider_ready" : "fallback_text_only";
    const voiceLabel = voice.selectedVoice?.voiceId || "default_explainer";
    const note = hasRealProvider
      ? `Reusing M7.8 audio provider "${voice.selectedProvider}" (${voiceLabel}); on-demand synthesis available without fabricating static audio files.`
      : "No local/API TTS provider active; experience runs cleanly with synchronized narration transcript & subtitles (no fabricated audio files).";

    const hasLocalSynthesis = caps.edgeTts.status === "AVAILABLE" || caps.sapiTts.status === "AVAILABLE";
    return {
      tracks: [
        { trackId: "track-narration", kind: "narration", label: "Scene Narration", volume: 0.95, muted: false, providerStatus: hasRealProvider ? "ready" : "fallback_text_only", note },
        { trackId: "track-bgm", kind: "background_ambient", label: "Ambient Educational Bed", volume: 0.18, muted: false, providerStatus: hasLocalSynthesis ? "ready" : "unavailable", note: "Optional procedural ambient bed via M7.8 FFmpeg." },
        { trackId: "track-sfx", kind: "sfx", label: "UI & Step Transition SFX", volume: 0.3, muted: false, providerStatus: hasLocalSynthesis ? "ready" : "unavailable", note: "Subtle step feedback cues." },
      ],
      selectedVoice: voiceLabel,
      providerName: voice.selectedProvider || "text_fallback",
      audioStatus: status,
      fallbackReason: hasRealProvider ? undefined : note,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const failure: M87SubsystemFailure = {
      failureId: `m87-fail-audio-${Date.now().toString(36)}`,
      subsystem: "audio_narration",
      severity: "warning",
      code: "AUDIO_PROBE_ERROR_FALLBACK",
      message: `Audio capability probe failed (${msg}); continuing with caption fallback.`,
      fallbackApplied: "text_caption_fallback",
      recoverable: true,
      timestamp: new Date().toISOString(),
    };
    return {
      tracks: [
        { trackId: "track-narration", kind: "narration", label: "Scene Narration", volume: 1.0, muted: false, providerStatus: "fallback_text_only", note: failure.message },
      ],
      selectedVoice: "caption_fallback",
      providerName: "none",
      audioStatus: "failed_with_fallback",
      fallbackReason: failure.message,
      failure,
    };
  }
}

/**
 * Build scene-aligned narration segments and strictly clamped, non-overlapping subtitle cues
 * reusing `pipeline/subtitleTiming.ts`.
 */
export function buildSceneNarrationAndSubtitles(params: {
  sceneId: string;
  scriptText: string;
  sceneDurationSec: number;
  voiceProfile: string;
  providerName: string;
  audioStatus: M87NarrationSegment["audioStatus"];
  fallbackReason?: string;
}): BuiltSceneAudioSubtitles {
  const failures: M87SubsystemFailure[] = [];
  const cleanScript = sanitizeSpokenScript(params.scriptText || "").trim();
  const safeDuration = Math.max(1.5, Number(params.sceneDurationSec) || 6);

  if (!cleanScript) {
    failures.push({
      failureId: `m87-fail-sub-${params.sceneId}`,
      subsystem: "subtitles",
      sceneId: params.sceneId,
      severity: "warning",
      code: "EMPTY_SCENE_NARRATION",
      message: `Scene "${params.sceneId}" had empty narration text.`,
      fallbackApplied: "skipped_empty_cues",
      recoverable: true,
      timestamp: new Date().toISOString(),
    });
    return { narrationSegments: [], subtitleCues: [], failures };
  }

  const segmentId = `${params.sceneId}-nar-1`;
  const narrationSegments: M87NarrationSegment[] = [
    {
      segmentId,
      sceneId: params.sceneId,
      order: 1,
      text: cleanScript,
      startSec: 0,
      endSec: safeDuration,
      voiceProfile: params.voiceProfile,
      audioStatus: params.audioStatus,
      providerName: params.providerName,
      audioFilePath: null, // Honest: never fabricate a non-existent audio file path
      fallbackReason: params.fallbackReason,
    },
  ];

  // Reuse canonical subtitle builder & media-cap clamper
  const rawCues = buildVoiceSyncedSubtitles(cleanScript, safeDuration, {
    maxChars: 46,
    minCueSec: 1.2,
    maxCueSec: 4.5,
  });
  const clamped = clampSubtitleCuesToMediaCap(rawCues, safeDuration);

  // Guarantee zero overlap & exact preservation of final cue within [0, safeDuration]
  const normalizedCues: M87SubtitleCueRecord[] = [];
  let prevEnd = 0;
  for (let i = 0; i < clamped.length; i++) {
    const c = clamped[i]!;
    const start = Number(Math.max(prevEnd, c.startSec).toFixed(3));
    const end = Number(Math.min(safeDuration, Math.max(start + 0.1, c.endSec)).toFixed(3));
    if (end <= start) continue;
    prevEnd = end;
    normalizedCues.push({
      cueId: `${params.sceneId}-cue-${i + 1}`,
      sceneId: params.sceneId,
      segmentId,
      text: c.text,
      startSec: start,
      endSec: end,
      safeZone: "bottom_center",
      preservesNotation: true,
    });
  }

  // Fallback safeguard if very short script produced 0 cues after clamping
  if (normalizedCues.length === 0) {
    normalizedCues.push({
      cueId: `${params.sceneId}-cue-1`,
      sceneId: params.sceneId,
      segmentId,
      text: cleanScript,
      startSec: 0,
      endSec: Number(safeDuration.toFixed(3)),
      safeZone: "bottom_center",
      preservesNotation: true,
    });
  }

  return { narrationSegments, subtitleCues: normalizedCues, failures };
}
