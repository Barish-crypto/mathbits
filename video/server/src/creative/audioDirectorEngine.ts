/**
 * AudioDirectorEngine — creative audio plan executable by M14 AudioIntelligenceEngine.
 * Owned by VideoGeneratorAgent + AudioIntelligenceEngine (VoiceEditor is legacy, outside catalog).
 */
import { planVoice } from "../audio/voicePlanner.js";
import type { AudioDirectionPlan, CreativeBrief, NarrativePlan, EmotionalPacingPlan } from "./types.js";

/** Rough WPM from edge-tts ratePercent (0 ≈ 150–160 WPM). */
function wpmFromRate(ratePercent: number): number {
  const r = Number.isFinite(ratePercent) ? ratePercent : 0;
  return Math.round(155 + r * 1.2);
}

export class AudioDirectorEngine {
  build(
    brief: CreativeBrief,
    narrative: NarrativePlan,
    pacing: EmotionalPacingPlan
  ): AudioDirectionPlan {
    const voice = planVoice({
      topic: brief.topic,
      script: narrative.spokenScript,
      language: brief.language,
      styleHint: brief.tone,
      category: brief.genre,
    });

    const musicMood =
      brief.genre === "futuristic"
        ? "pulse_soft_synth"
        : brief.genre === "nature"
          ? "ambient_organic"
          : brief.genre === "product"
            ? "clean_minimal"
            : brief.genre === "educational"
              ? "light_focus"
              : voice.mood || "neutral_bed";

    return {
      voiceStyle: `${voice.persona}/${voice.voiceId} (${voice.mood})`,
      paceWpm: wpmFromRate(voice.ratePercent),
      musicMood,
      ducking: true,
      silenceBudgetSec: Math.min(1.2, Math.max(0.3, brief.durationTargetSec * 0.04)),
      beatSyncHints: [
        `peak emotion near ${pacing.peakSec}s — keep music under VO`,
        ...voice.emphasisHints.slice(0, 3).map((h) => `emphasis: ${h}`),
        ...pacing.curve
          .filter((c) => c.intensity >= 0.8)
          .slice(0, 3)
          .map((c) => `accent near ${c.atSec}s (${c.label})`),
      ],
      executableEngine: "AudioIntelligenceEngine",
    };
  }
}
