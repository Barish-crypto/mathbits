/** Create-page audio pill: viral STEM defaults to voice+music. */
export function formatCreateAudioLabel(params: {
  audioMode?: string | null;
  voiceUsed?: boolean | null;
  trackTitle?: string | null;
  provider?: string | null;
  /** When Create requested voice but render fell back to music-only. */
  status?: string | null;
  requestedAudioMode?: string | null;
}): string {
  const mode = (params.audioMode || "").trim();
  const requested = (params.requestedAudioMode || "").trim();
  const status = (params.status || "").trim();
  const voiceFellBack =
    status === "DEGRADED_OPTIONAL_AUDIO" ||
    (requested === "voice_and_music" &&
      mode !== "voice_and_music" &&
      mode !== "VOICE_AND_MUSIC" &&
      params.voiceUsed !== true);
  const voice =
    !voiceFellBack &&
    (params.voiceUsed === true || mode === "voice_and_music" || mode === "VOICE_AND_MUSIC");
  const base = voiceFellBack
    ? "Voice fallback · Music Only"
    : voice
      ? "Voice + Music"
      : "Music Only · No Voice";
  const title = (params.trackTitle || "").trim();
  const provider = (params.provider || "").trim();
  if (title && provider) return `${base} — ${title} (${provider})`;
  if (title) return `${base} — ${title}`;
  if (provider) return `${base} (${provider})`;
  return base;
}

/** Human label for curated viral Create formats. */
export function formatCreateContentFormatLabel(
  format?: string | null
): string | null {
  if (format === "myth_vs_fact") return "Myth vs Fact";
  if (format === "quiz_reveal") return "Quiz Reveal";
  if (format === "surprising_number") return "Surprising Number";
  return null;
}

/** Humanize Create pipeline warnings for the one-button UI strip. */
export function formatCreateWarningLabel(warning: string): string {
  const w = String(warning || "").trim();
  if (!w) return w;
  if (/create_voice_fallback/i.test(w)) {
    return "Voice was requested, but this run finished Music Only (no usable narration track).";
  }
  if (/viral_scene_count_mismatch/i.test(w)) {
    return "Viral STEM scene count drifted from the expected 3-beat board.";
  }
  return w;
}
