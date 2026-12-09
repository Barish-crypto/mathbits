/**
 * Audio Intelligence Engine — plan voice/music, synthesize free TTS, timestamps, gates.
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { planVoice } from "./voicePlanner.js";
import {
  renderMoodMusic,
  bedVolumeForMood,
  musicLeadVolume,
  resolveTrendEpicMusic,
  resolveFreeAudioMode,
} from "./musicLibrary.js";
import type { FreeAudioMode } from "./types.js";
import {
  buildSyncedSubtitleCues,
  phrasesFromWords,
  proportionalWordTimestamps,
} from "./wordTimestamps.js";
import { runAudioGates, probeDurationSec } from "./audioScore.js";
import { parsePositiveDurationSec } from "../utils/finiteNumber.js";
import type {
  AudioJobReport,
  MusicRenderResult,
  PhraseTimestamp,
  VoicePlan,
  VoiceRenderResult,
  WordTimestamp,
} from "./types.js";
import { ProviderManager } from "../providers/providerManager.js";
import {
  edgeTtsSynthesize,
  edgeTtsHealth,
  isEdgeTtsCircuitOpen,
  cooldownMsForEdgeError,
} from "../providers/adapters/edgeTtsAdapter.js";
import {
  freeLlmSpeech,
  freeLlmSpeechFits,
  isFreeLlmConfigured,
} from "../providers/adapters/freeLlmApiAdapter.js";
import { sapiTtsSynthesize } from "../providers/adapters/sapiTtsAdapter.js";
import { QuotaStore } from "../providers/quotaStore.js";
import { getFFprobeCommand } from "../utils/platform.js";
import { logger } from "../utils/logger.js";
import { sanitizeSpokenScript } from "../pipeline/subtitleTiming.js";
import { assertCostAllowed } from "../providers/costPolicy.js";
import { PROVIDER_CATALOG } from "../providers/providerCatalog.js";
import { buildAdvancedVoiceMusicMix } from "./audioMixEngine.js";

export interface ResolveAudioInput {
  jobId: string;
  topic: string;
  script: string;
  language?: string;
  styleHint?: string;
  category?: string;
  workDir: string;
  dbPath?: string;
  videoDurationSec?: number;
  /** Default music_only — no TTS; trending epic bed is the lead audio. */
  audioMode?: FreeAudioMode;
  /** Recently used music track basenames/titles to avoid repeating. */
  excludeMusicTracks?: string[];
}

export class AudioIntelligenceEngine {
  private managers: ProviderManager;
  private quotas: QuotaStore;

  constructor(opts?: { dbPath?: string }) {
    const db = opts?.dbPath || process.env.DATABASE_PATH || "./data/reel_factory.db";
    this.managers = new ProviderManager(db);
    this.quotas = new QuotaStore(db);
  }

  plan(input: ResolveAudioInput): VoicePlan {
    return planVoice({
      topic: input.topic,
      script: sanitizeSpokenScript(input.script) || input.script,
      language: input.language,
      styleHint: input.styleHint,
      category: input.category,
    });
  }

  private probe(p: string): number {
    try {
      const out = execFileSync(
        getFFprobeCommand(),
        ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", p],
        { encoding: "utf8" }
      ).trim();
      return parsePositiveDurationSec(out);
    } catch {
      return 0;
    }
  }

  private async synthesizeVoice(
    plan: VoicePlan,
    outPath: string
  ): Promise<VoiceRenderResult> {
    // Prefer local SAPI over FreeLLM when script exceeds FreeLLM's hard ~500-char speech cap.
    const defaultOrder = freeLlmSpeechFits(plan.ttsText)
      ? ["edge_tts", "freellmapi", "sapi_tts"]
      : ["edge_tts", "sapi_tts", "freellmapi"];
    const order = plan.providerPreference.length ? plan.providerPreference : defaultOrder;
    let lastErr: unknown;

    for (const id of order) {
      try {
        const entry = PROVIDER_CATALOG.find((p) => p.id === id);
        if (!entry) continue;
        assertCostAllowed(id, entry.costTier, this.managers.costMode);
        if (this.quotas.isInCooldown(id, "tts") || this.quotas.isExhausted(id, "tts")) continue;

        if (id === "edge_tts") {
          if (isEdgeTtsCircuitOpen()) {
            logger.info("skip edge_tts — IP/rate circuit open; prefer local SAPI");
            continue;
          }
          const h = await edgeTtsHealth();
          if (!h.ok) continue;
          const r = await edgeTtsSynthesize(plan.ttsText, outPath, plan.language, {
            voice: plan.voiceId,
            ratePercent: plan.ratePercent,
            writeSubtitles: true,
          });
          this.quotas.recordSuccess(id, "tts");
          const durationSec = this.probe(r.localPath);
          let phrases = r.phrases || [];
          let words: WordTimestamp[] = [];
          if (!phrases.length) {
            words = proportionalWordTimestamps(plan.spokenText, durationSec);
            phrases = phrasesFromWords(words);
          } else {
            words = phrases.flatMap((p) =>
              (p.text || "")
                .split(/\s+/)
                .filter(Boolean)
                .map((word, i, arr) => {
                  const start =
                    typeof p.startSec === "number" && Number.isFinite(p.startSec) ? p.startSec : 0;
                  const end =
                    typeof p.endSec === "number" && Number.isFinite(p.endSec) && p.endSec > start
                      ? p.endSec
                      : start + 0.05 * arr.length;
                  const span = Math.max(0.05, (end - start) / arr.length);
                  return {
                    word,
                    startSec: start + i * span,
                    endSec: start + (i + 1) * span,
                  };
                })
            );
          }
          return {
            localPath: r.localPath,
            provider: id,
            voiceId: r.voice,
            durationSec,
            phrases,
            words,
            attribution: {
              provider: "edge_tts",
              title: r.voice,
              license: "Microsoft Edge read-aloud via edge-tts (verify ToS for commercial publish)",
              licenseUrl: "https://github.com/rany2/edge-tts",
              commercialUse: false, // conservative — local free gen OK; publish review needed
              fetchedAt: new Date().toISOString(),
            },
          };
        }

        if (id === "freellmapi" && isFreeLlmConfigured()) {
          if (!freeLlmSpeechFits(plan.ttsText)) {
            logger.info("skip freellmapi TTS — text exceeds hard speech cap", {
              len: plan.ttsText.length,
            });
            continue;
          }
          const r = await freeLlmSpeech(plan.ttsText, outPath);
          this.quotas.recordSuccess(id, "tts");
          const durationSec = this.probe(r.localPath);
          const words = proportionalWordTimestamps(plan.spokenText, durationSec);
          return {
            localPath: r.localPath,
            provider: id,
            voiceId: process.env.FREELLM_TTS_VOICE || "alloy",
            durationSec,
            phrases: phrasesFromWords(words),
            words,
            attribution: {
              provider: "freellmapi",
              license: "Upstream FreeLLM TTS ToS — verify before commercial publish",
              commercialUse: false,
              fetchedAt: new Date().toISOString(),
            },
          };
        }

        if (id === "sapi_tts") {
          if (process.platform !== "win32") continue;
          const r = await sapiTtsSynthesize(plan.ttsText, outPath);
          this.quotas.recordSuccess(id, "tts");
          const durationSec = this.probe(r.localPath);
          const words = proportionalWordTimestamps(plan.spokenText, durationSec);
          return {
            localPath: r.localPath,
            provider: id,
            voiceId: "windows-sapi",
            durationSec,
            phrases: phrasesFromWords(words),
            words,
            attribution: {
              provider: "sapi_tts",
              license: "Windows SAPI local — OS component",
              commercialUse: true,
              fetchedAt: new Date().toISOString(),
            },
          };
        }
      } catch (e) {
        lastErr = e;
        const msg = e instanceof Error ? e.message : String(e);
        const cool =
          id === "edge_tts"
            ? cooldownMsForEdgeError(e)
            : /ConnectionClosedBeforeAudio|close code 1006|websocket|try again later/i.test(msg)
              ? 15_000
              : 60_000;
        this.quotas.recordFailure(id, "tts", msg, cool);
        logger.warn("audio TTS provider failed", {
          id,
          error: msg.slice(0, 180),
          cooldownMs: cool,
        });
      }
    }

    // Last resort: ProviderManager chain (may still throw)
    try {
      const r = await this.managers.generateVoice(plan.ttsText, outPath, plan.language);
      const durationSec = this.probe(r.localPath);
      const words = proportionalWordTimestamps(plan.spokenText, durationSec);
      return {
        localPath: r.localPath,
        provider: r.provider,
        voiceId: plan.voiceId,
        durationSec,
        phrases: phrasesFromWords(words),
        words,
        attribution: {
          provider: r.provider,
          license: "Provider-specific — see catalog",
          commercialUse: r.provider === "sapi_tts",
          fetchedAt: new Date().toISOString(),
        },
      };
    } catch (e) {
      throw lastErr instanceof Error
        ? lastErr
        : e instanceof Error
          ? e
          : new Error("All TTS providers failed");
    }
  }

  async resolveMusicOnly(input: ResolveAudioInput): Promise<AudioJobReport> {
    fs.mkdirSync(input.workDir, { recursive: true });
    const musicPath = path.join(input.workDir, "bed.mp3");
    const targetDur =
      typeof input.videoDurationSec === "number" &&
      Number.isFinite(input.videoDurationSec) &&
      input.videoDurationSec > 2
        ? input.videoDurationSec
        : 16;

    logger.info("audio plan music_only", {
      jobId: input.jobId,
      mood: "epic_trend",
      durationSec: targetDur,
    });

    const music = await resolveTrendEpicMusic(musicPath, targetDur + 0.4, {
      excludeTracks: input.excludeMusicTracks,
      seed: input.jobId,
    });
    const leadVol = musicLeadVolume(music.mood);
    const scored = await runAudioGates({
      musicPath: music.localPath,
      mixedPath: music.localPath,
      musicDurationSec: music.durationSec,
      videoDurationSec: targetDur,
      musicOnly: true,
    });

    const report: AudioJobReport = {
      jobId: input.jobId,
      music,
      mix: {
        ducked: false,
        loudnormApplied: true,
        limiterApplied: true,
        fadeInSec: 0.25,
        fadeOutSec: 1.0,
        targetLufs: -14,
      },
      gates: scored.gates,
      audioScore: scored.audioScore,
      audioPassed: scored.audioPassed,
      failReasons: scored.failReasons,
      attributions: [music.attribution],
    };

    fs.writeFileSync(path.join(input.workDir, "audio_report.json"), JSON.stringify(report, null, 2), "utf8");
    fs.writeFileSync(
      path.join(input.workDir, "audio_plan.json"),
      JSON.stringify(
        {
          audioMode: "music_only",
          mood: music.mood,
          musicVolume: leadVol,
          mix: report.mix,
        },
        null,
        2
      ),
      "utf8"
    );
    return report;
  }

  async resolveAll(input: ResolveAudioInput): Promise<AudioJobReport> {
    const mode = resolveFreeAudioMode(input.audioMode);
    if (mode === "music_only") return this.resolveMusicOnly(input);

    const plan = this.plan(input);
    fs.mkdirSync(input.workDir, { recursive: true });
    const voicePath = path.join(input.workDir, "voice.mp3");
    const musicPath = path.join(input.workDir, "bed.mp3");

    logger.info("audio plan", {
      jobId: input.jobId,
      voice: plan.voiceId,
      mood: plan.mood,
      rate: plan.ratePercent,
      providers: plan.providerPreference,
    });

    const voice = await this.synthesizeVoice(plan, voicePath);
    const voiceDurSec =
      typeof voice.durationSec === "number" && Number.isFinite(voice.durationSec) && voice.durationSec > 0
        ? voice.durationSec
        : 0;
    const music: MusicRenderResult = await renderMoodMusic(
      musicPath,
      plan.mood,
      Math.max(voiceDurSec + 1.5, 16)
    );

    const phrases: PhraseTimestamp[] =
      voice.phrases.length > 0
        ? voice.phrases
        : buildSyncedSubtitleCues(plan.spokenText, voiceDurSec, voice.words);

    const mixPlan = buildAdvancedVoiceMusicMix({
      musicVolume: bedVolumeForMood(plan.mood),
      duckUnderVoice: true,
      targetLufs: -14,
      fadeInSec: 0.12,
      fadeOutSec: 0.55,
      voiceDurationSec: voiceDurSec,
      limit: true,
    });

    const gatePath = voice.localPath;
    const scored = await runAudioGates({
      voicePath: voice.localPath,
      mixedPath: gatePath,
      voiceDurationSec: voiceDurSec,
      videoDurationSec: input.videoDurationSec,
      phrases,
    });

    const report: AudioJobReport = {
      jobId: input.jobId,
      voice: { ...voice, phrases, durationSec: voiceDurSec },
      music,
      mix: mixPlan.report,
      gates: scored.gates,
      audioScore: scored.audioScore,
      audioPassed: scored.audioPassed,
      failReasons: scored.failReasons,
      attributions: [voice.attribution, music.attribution],
    };

    fs.writeFileSync(path.join(input.workDir, "audio_report.json"), JSON.stringify(report, null, 2), "utf8");
    fs.writeFileSync(
      path.join(input.workDir, "audio_plan.json"),
      JSON.stringify({ voicePlan: plan, mix: mixPlan.report, bedVolume: bedVolumeForMood(plan.mood) }, null, 2),
      "utf8"
    );

    return report;
  }

  /** Expose mix filter string for renderer (voice-first + loudnorm, or music lead). */
  static mixFilterFor(report: AudioJobReport): {
    filterComplex: string;
    musicVolume: number;
    duckUnderVoice: boolean;
  } {
    const mood = report.music?.mood || "calm_facts";
    if (!report.voice) {
      return {
        filterComplex: "",
        musicVolume: musicLeadVolume(mood),
        duckUnderVoice: false,
      };
    }
    const built = buildAdvancedVoiceMusicMix({
      musicVolume: bedVolumeForMood(mood),
      duckUnderVoice: true,
      targetLufs: report.mix?.targetLufs ?? -14,
      fadeInSec: report.mix?.fadeInSec ?? 0.12,
      fadeOutSec: report.mix?.fadeOutSec ?? 0.55,
      voiceDurationSec: report.voice?.durationSec,
      limit: true,
    });
    return {
      filterComplex: built.filterComplex,
      musicVolume: bedVolumeForMood(mood),
      duckUnderVoice: true,
    };
  }
}

export { probeDurationSec };
