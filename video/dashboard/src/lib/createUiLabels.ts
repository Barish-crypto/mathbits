/** Create-page audio pill: viral STEM defaults to voice+music. */
export function formatCreateAudioLabel(params: {
  audioMode?: string | null;
  voiceUsed?: boolean | null;
  trackTitle?: string | null;
  provider?: string | null;
}): string {
  const mode = (params.audioMode || "").trim();
  const voice =
    params.voiceUsed === true || mode === "voice_and_music" || mode === "VOICE_AND_MUSIC";
  const base = voice ? "Voice + Music" : "Music Only · No Voice";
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
