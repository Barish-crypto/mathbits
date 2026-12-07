/**
 * Voice selection by content mood/language + pacing plan (M14).
 */
import { prepareTtsText } from "./pronunciation.js";
import type { ContentAudioMood, VoicePersona, VoicePlan } from "./types.js";
import { FREELLM_TTS_MAX_CHARS } from "../providers/adapters/freeLlmApiAdapter.js";

export interface PlanVoiceInput {
  topic: string;
  script: string;
  language?: string;
  styleHint?: string;
  category?: string;
}

function detectMood(input: PlanVoiceInput): ContentAudioMood {
  const blob = `${input.category || ""} ${input.styleHint || ""} ${input.topic} ${input.script}`
    .toLowerCase();
  if (/tech|wasm|code|api|developer|devtools|javascript|typescript/.test(blob)) return "tech_focus";
  if (/product|tool|showcase|demo|cursor|workflow/.test(blob)) return "product_bright";
  if (/fact|science|sleep|learn|education|educational/.test(blob)) return "curious_learn";
  if (/hook|energ|fast|viral/.test(blob)) return "energetic_hook";
  return "calm_facts";
}

function personaFor(mood: ContentAudioMood, language: string): VoicePersona {
  if (!language.startsWith("vi") && !language.startsWith("en")) return "neutral";
  if (mood === "tech_focus") return "clear_male";
  if (mood === "energetic_hook") return "warm_female";
  if (mood === "product_bright") return "warm_female";
  return "warm_female";
}

/** Map persona → free edge-tts / FreeLLM voice ids. */
export function resolveVoiceId(persona: VoicePersona, language: string): string {
  const vi = language.startsWith("vi");
  if (vi) {
    if (persona === "clear_male") return process.env.EDGE_TTS_VOICE_VI_MALE || "vi-VN-NamMinhNeural";
    return process.env.EDGE_TTS_VOICE_VI || "vi-VN-HoaiMyNeural";
  }
  if (persona === "clear_male") return process.env.EDGE_TTS_VOICE_EN_MALE || "en-US-GuyNeural";
  return process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural";
}

/** VP-90: bias slower so short reels are readable (was +8/+3 → rushed/squashed). */
function rateFor(mood: ContentAudioMood): number {
  switch (mood) {
    case "energetic_hook":
      return -4;
    case "tech_focus":
      return -10;
    case "curious_learn":
      return -12;
    case "product_bright":
      return -8;
    default:
      return -8;
  }
}

function emphasisHints(script: string, language: string): string[] {
  const words = script
    .replace(/[^\p{L}\p{N}\s%]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  const stop = new Set(
    language.startsWith("vi")
      ? ["bạn", "những", "được", "không", "trong", "với", "này", "của", "một", "các"]
      : ["that", "this", "with", "from", "your", "have", "will", "about", "just"]
  );
  return [...new Set(words.filter((w) => !stop.has(w.toLowerCase())))].slice(0, 6);
}

export function planVoice(input: PlanVoiceInput): VoicePlan {
  const language = (input.language || "vi").toLowerCase();
  const mood = detectMood(input);
  const persona = personaFor(mood, language);
  const voiceId = resolveVoiceId(persona, language);
  const spokenText = (input.script || "").replace(/\s+/g, " ").trim();
  const ttsText = prepareTtsText(spokenText, language, { insertPauses: true });

  // FreeLLM speech hard-caps ~500 chars; prefer SAPI after edge for longer (60–90s) copy.
  const providerPreference =
    ttsText.length > FREELLM_TTS_MAX_CHARS
      ? (["edge_tts", "sapi_tts", "freellmapi"] as const)
      : (["edge_tts", "freellmapi", "sapi_tts"] as const);

  return {
    language,
    persona,
    voiceId,
    providerPreference: [...providerPreference],
    ratePercent: rateFor(mood),
    mood,
    insertPauses: true,
    emphasisHints: emphasisHints(spokenText, language),
    spokenText,
    ttsText,
  };
}

export function musicMoodFromVoice(mood: ContentAudioMood): ContentAudioMood {
  return mood;
}
