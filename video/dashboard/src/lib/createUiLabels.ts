/** Create-page audio pill: Valid 9:16 CREATE defaults to voice+music. */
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
    ? "Valid 9:16 CREATE Voice fallback · Music Only"
    : voice
      ? "Valid 9:16 CREATE Voice + Music"
      : "Valid 9:16 CREATE Music Only · No Voice";
  const title = (params.trackTitle || "").trim();
  const provider = (params.provider || "").trim();
  if (title && provider) return `${base} — ${title} (${provider})`;
  if (title) return `${base} — ${title}`;
  if (provider) return `${base} (${provider})`;
  return base;
}

/** Human label for curated Valid 9:16 CREATE formats (myth / quiz / number). */
export function formatCreateContentFormatLabel(
  format?: string | null
): string | null {
  if (format === "myth_vs_fact") return "Valid 9:16 CREATE Myth vs Fact";
  if (format === "quiz_reveal") return "Valid 9:16 CREATE Quiz Reveal";
  if (format === "surprising_number") return "Valid 9:16 CREATE Surprising Number";
  if (format === "explainer") return "Valid 9:16 CREATE Explainer";
  return null;
}

/** Compact Create mix label for myth / quiz / number pool composition. */
export function formatCreateViralFormatMixLabel(
  counts?: {
    myth_vs_fact?: number;
    quiz_reveal?: number;
    surprising_number?: number;
  } | null,
  remaining?: {
    myth_vs_fact?: number;
    quiz_reveal?: number;
    surprising_number?: number;
  } | null
): string | null {
  if (!counts) return null;
  const myth = Number(counts.myth_vs_fact) || 0;
  const quiz = Number(counts.quiz_reveal) || 0;
  const number = Number(counts.surprising_number) || 0;
  if (myth + quiz + number <= 0) return null;
  if (remaining) {
    const rm = Number(remaining.myth_vs_fact) || 0;
    const rq = Number(remaining.quiz_reveal) || 0;
    const rn = Number(remaining.surprising_number) || 0;
    return `Valid 9:16 CREATE mix · ${rm}/${myth} myth · ${rq}/${quiz} quiz · ${rn}/${number} number`;
  }
  return `Valid 9:16 CREATE mix · ${myth} myth · ${quiz} quiz · ${number} number`;
}

/** Idle Create Valid 9:16 CREATE pool pill: remaining vs total, with rotation honesty at 0. */
export function formatCreateViralPoolLabel(params: {
  viralTopicsCount: number;
  viralRemainingTopicsCount?: number | null;
  viralPoolMode?: "curated_rotate" | "catalog_exhaust" | string | null;
}): string {
  const total =
    typeof params.viralTopicsCount === "number" && Number.isFinite(params.viralTopicsCount)
      ? Math.max(0, Math.floor(params.viralTopicsCount))
      : 0;
  const curatedRotate = params.viralPoolMode === "curated_rotate";
  if (typeof params.viralRemainingTopicsCount === "number" && Number.isFinite(params.viralRemainingTopicsCount)) {
    const left = Math.max(0, Math.floor(params.viralRemainingTopicsCount));
    if (left <= 0) {
      return curatedRotate
        ? `Valid 9:16 CREATE pool · 0/${total} left · curated rotate`
        : `Valid 9:16 CREATE pool · 0/${total} left · rotating`;
    }
    if (left <= 3) return `Valid 9:16 CREATE pool · ${left}/${total} left · low`;
    return curatedRotate
      ? `Valid 9:16 CREATE pool · ${left}/${total} left · curated`
      : `Valid 9:16 CREATE pool · ${left}/${total} left`;
  }
  return curatedRotate
    ? `Valid 9:16 CREATE pool · ${total} topics · curated rotate`
    : `Valid 9:16 CREATE pool · ${total} topics`;
}

/** Title/tooltip for Create Valid 9:16 CREATE pool pill (API viralPoolMode honesty). */
export function formatCreateViralPoolTitle(params: {
  viralPoolMode?: "curated_rotate" | "catalog_exhaust" | string | null;
}): string {
  if (params.viralPoolMode === "curated_rotate") {
    return "Valid 9:16 CREATE stays in the curated myth/quiz/number pool and rotates when remaining hits 0.";
  }
  if (params.viralPoolMode === "catalog_exhaust") {
    return "Valid 9:16 CREATE uses the broader catalog and fails loudly when topics are exhausted (no silent rotate).";
  }
  return "Valid 9:16 CREATE topic pool for one-click CREATE jobs.";
}

/** Amber tone when Create Valid 9:16 CREATE pool is low or rotating. */
export function isCreateViralPoolLow(remaining?: number | null): boolean {
  return typeof remaining === "number" && Number.isFinite(remaining) && remaining <= 3;
}

/** Amber tone when any Valid 9:16 CREATE format lane has 0 remaining. */
export function isCreateViralMixLaneEmpty(remaining?: {
  myth_vs_fact?: number;
  quiz_reveal?: number;
  surprising_number?: number;
} | null): boolean {
  if (!remaining) return false;
  return (
    (Number(remaining.myth_vs_fact) || 0) <= 0 ||
    (Number(remaining.quiz_reveal) || 0) <= 0 ||
    (Number(remaining.surprising_number) || 0) <= 0
  );
}

/** Human Valid 9:16 CREATE pipeline stage label for Create progress / error meta. */
export function formatCreatePipelineStageLabel(stage?: string | null): string | null {
  const id = String(stage || "").trim();
  if (!id) return null;
  switch (id) {
    case "QUEUED":
      return "Valid 9:16 CREATE queue";
    case "SELECTING_TOPIC":
      return "Valid 9:16 CREATE pick topic";
    case "RESEARCHING":
      return "Valid 9:16 CREATE research & fact-check";
    case "PLANNING":
      return "Valid 9:16 CREATE script & skills";
    case "GENERATING":
      return "Valid 9:16 CREATE simulate & graphics";
    case "COMPOSING":
      return "Valid 9:16 CREATE compose";
    case "VALIDATING":
      return "Valid 9:16 CREATE M8.8 quality gate";
    case "REPAIRING":
      return "Valid 9:16 CREATE auto-repair";
    case "RENDERING":
      return "Valid 9:16 CREATE render · 60 FPS · CREATE Voice+Music";
    case "EXPORTING":
      return "Valid 9:16 CREATE package";
    case "SAVING":
      return "Valid 9:16 CREATE frame QA & knowledge";
    case "COMPLETED":
      return "Valid 9:16 CREATE complete";
    case "FAILED":
      return "Valid 9:16 CREATE failed";
    case "CANCELLED":
      return "Valid 9:16 CREATE cancelled";
    default:
      return `Valid 9:16 CREATE ${id.replace(/_/g, " ").toLowerCase()}`;
  }
}

/** Compact Create job.state label for pills (no Valid 9:16 prefix — UI already has it). */
export function formatCreateJobStateLabel(state?: string | null): string | null {
  const id = String(state || "").trim().toUpperCase();
  if (!id) return null;
  switch (id) {
    case "IDLE":
      return "CREATE idle";
    case "QUEUED":
      return "CREATE queued";
    case "SELECTING_TOPIC":
      return "CREATE selecting topic";
    case "RESEARCHING":
      return "CREATE researching";
    case "PLANNING":
      return "CREATE planning";
    case "GENERATING":
      return "CREATE generating";
    case "COMPOSING":
      return "CREATE composing";
    case "VALIDATING":
      return "CREATE validating";
    case "REPAIRING":
      return "CREATE repairing";
    case "RENDERING":
      return "CREATE rendering";
    case "EXPORTING":
      return "CREATE exporting";
    case "SAVING":
      return "CREATE saving";
    case "COMPLETED":
      return "CREATE completed";
    case "FAILED":
      return "CREATE failed";
    case "CANCELLED":
      return "CREATE cancelled";
    default:
      return `CREATE ${id.replace(/_/g, " ").toLowerCase()}`;
  }
}

/** Humanize artifact validationStatus for Create download honesty. */
export function formatCreateValidationStatusLabel(
  status?: string | null
): string | null {
  const raw = String(status || "").trim().toUpperCase();
  if (!raw) return null;
  if (raw === "VALID") return "Valid CREATE artifact";
  if (raw === "INVALID") return "Invalid CREATE — not downloadable";
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase()}`;
}

/** Humanize Create singularity config.profile for the Create strip. */
export function formatCreateSingularityProfileLabel(
  profile?: string | null
): string | null {
  const raw = String(profile || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "safe_fast") return "CREATE Safe Fast";
  if (key === "safe_dense") return "CREATE Safe Dense";
  if (key === "singularity_real") return "CREATE Singularity Real";
  if (key === "maintenance") return "CREATE Maintenance";
  return `CREATE ${raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Humanize Create singularity latestPlan.selectedTarget ids. */
export function formatCreateSingularityTargetLabel(
  target?: string | null
): string | null {
  const raw = String(target || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "revenue_mode_1_plus_3") return "CREATE Revenue Mode 1+3";
  if (key === "viral_formats_myth_quiz_number") {
    return "CREATE formats (myth / quiz / number)";
  }
  if (key === "free_local_qa_layout") return "CREATE free local QA layout";
  if (key === "agent_suite_reliability") return "CREATE agent suite reliability";
  if (key === "skill_15_docs_registry") return "CREATE skill docs registry";
  if (key === "cost_control_grok_off") return "CREATE cost control (Grok off)";
  return `CREATE ${raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Humanize Create Vision QA finding.category codes. */
export function formatCreateVisionFindingCategoryLabel(
  category?: string | null
): string | null {
  const raw = String(category || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "subtitle" || key === "subtitles" || key === "caption") {
    return "CREATE Subtitle";
  }
  if (key === "diagram" || key === "chart") return "CREATE Diagram";
  if (key === "localization" || key === "i18n" || key === "language") {
    return "CREATE Localization";
  }
  if (key === "numeric" || key === "number" || key === "math") return "CREATE Numeric";
  if (key === "layout" || key === "composition" || key === "framing") {
    return "CREATE Layout";
  }
  if (key === "other" || key === "misc" || key === "general") return "CREATE Other";
  return `CREATE ${raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Compact Create musicAttribution.license for pills (keep link for full text). */
export function formatCreateMusicLicenseLabel(
  license?: string | null
): string | null {
  const raw = String(license || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (/pixabay content license/i.test(key)) return "CREATE Pixabay Content License";
  if (/^cc0\b|public domain/i.test(key)) return "CREATE CC0 Public Domain";
  if (/cc by 4\.0|creative commons attribution 4\.0/i.test(key)) {
    return "CREATE CC BY 4.0";
  }
  if (/cc by-sa 4\.0|attribution-sharealike 4\.0/i.test(key)) {
    return "CREATE CC BY-SA 4.0";
  }
  if (/cc by 3\.0/i.test(key)) return "CREATE CC BY 3.0";
  if (/generated locally|ffmpeg lavfi|project-owned/i.test(key)) {
    return "CREATE Local FFmpeg (project-owned)";
  }
  if (/user-supplied local track/i.test(key)) return "CREATE user-supplied local track";
  if (/epidemic/i.test(key)) return "CREATE Epidemic Sound license";
  if (raw.length > 64) return `CREATE ${raw.slice(0, 54)}…`;
  return `CREATE ${raw}`;
}

/** Humanize Create musicAttribution.provider / media musicProvider codes. */
export function formatCreateMusicProviderLabel(
  provider?: string | null
): string | null {
  const raw = String(provider || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "pixabay") return "CREATE Pixabay";
  if (key === "incompetech") return "CREATE Incompetech";
  if (key === "freepd" || key === "free_pd") return "CREATE FreePD";
  if (key === "freesound") return "CREATE Freesound";
  if (key === "jamendo") return "CREATE Jamendo";
  if (key === "ffmpeg_local" || key === "local" || key === "local_ffmpeg") {
    return "CREATE Local FFmpeg";
  }
  if (key === "epidemic" || key === "epidemic_sound") return "CREATE Epidemic Sound";
  if (key === "youtube_audio_library" || key === "yt_audio_library") {
    return "CREATE YouTube Audio Library";
  }
  return `CREATE ${raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}
/** Humanize Create media video/audio codec codes for MP4 honesty. */
export function formatCreateCodecLabel(codec?: string | null): string | null {
  const raw = String(codec || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "h264" || key === "avc" || key === "avc1" || key === "libx264") {
    return "CREATE H.264";
  }
  if (key === "h265" || key === "hevc" || key === "hvc1" || key === "libx265") {
    return "CREATE H.265";
  }
  if (key === "vp9" || key === "vp09") return "CREATE VP9";
  if (key === "av1" || key === "av01") return "CREATE AV1";
  if (key === "prores") return "CREATE ProRes";
  if (key === "aac" || key === "mp4a") return "CREATE AAC";
  if (key === "mp3" || key === "mpeg" || key === "mpeg_audio") return "CREATE MP3";
  if (key === "opus") return "CREATE Opus";
  if (key === "flac") return "CREATE FLAC";
  if (key === "pcm" || key === "pcm_s16le" || key === "pcm_s24le") return "CREATE PCM";
  if (key === "none" || key === "unknown" || key === "n_a" || key === "na") return null;
  return `CREATE ${raw.toUpperCase()}`;
}

/** Humanize Create artifact mimeType for Valid artifact lists. */
export function formatCreateMimeTypeLabel(mimeType?: string | null): string | null {
  const raw = String(mimeType || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (key === "video/mp4" || key === "video/mpeg4") return "CREATE MP4";
  if (key === "image/png") return "CREATE PNG";
  if (key === "image/jpeg" || key === "image/jpg") return "CREATE JPEG";
  if (key === "image/webp") return "CREATE WebP";
  if (key === "text/vtt" || key === "text/vtt; charset=utf-8") return "CREATE VTT";
  if (key === "application/x-subrip" || key === "text/srt") return "CREATE SRT";
  if (key === "audio/mpeg" || key === "audio/mp3") return "CREATE MP3";
  if (key === "audio/wav" || key === "audio/x-wav") return "CREATE WAV";
  if (key === "application/json") return "CREATE JSON";
  if (key === "application/zip" || key === "application/x-zip-compressed") {
    return "CREATE ZIP";
  }
  if (key.includes("/")) {
    const subtype = key.split("/")[1]?.split(";")[0]?.trim();
    if (subtype) return `CREATE ${subtype.toUpperCase()}`;
  }
  return `CREATE ${raw}`;
}

/** Humanize Create artifact kind codes for Valid artifact lists. */
export function formatCreateArtifactKindLabel(kind?: string | null): string | null {
  const raw = String(kind || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (key === "video_mp4") return "CREATE MP4 video";
  if (key === "cover_image" || key === "cover_png") return "CREATE Cover PNG";
  if (key === "subtitle_vtt" || key === "subtitles_vtt") return "CREATE Subtitles (VTT)";
  if (key === "subtitle_srt" || key === "subtitles_srt") return "CREATE Subtitles (SRT)";
  if (key === "audio_mix" || key === "audio_track") return "CREATE Audio mix";
  if (key === "quality_report" || key === "qa_report") return "CREATE Quality report";
  if (key === "offline_package" || key === "export_package") return "CREATE Offline package";
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase()}`;
}

/** Humanize M8.8 quality.releaseDecision for Create pills. */
export function formatCreateReleaseDecisionLabel(
  decision?: string | null
): string | null {
  const raw = String(decision || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase().replace(/\s+/g, "_");
  if (key === "APPROVED") return "Approved for CREATE release";
  if (key === "APPROVED_WITH_WARNINGS") return "Approved for CREATE release · warnings";
  if (key === "BLOCKED" || key === "REJECTED" || key === "FAILED") {
    return "Blocked for CREATE release";
  }
  if (key === "HOLD" || key === "REVIEW") return "Hold for CREATE review";
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase()}`;
}

/** Humanize Create providerPolicy codes for status/performance honesty. */
export function formatCreateProviderPolicyLabel(
  policy?: string | null
): string | null {
  const raw = String(policy || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase().replace(/\s+/g, "_");
  if (key === "LOCAL_FREE_PREFERRED_NO_PAID_SWITCH") {
    return "local/free preferred · $0 CREATE paid switch";
  }
  if (key === "LOCAL_FREE_ONLY") return "local/free only · no CREATE paid APIs";
  if (key === "PAID_ALLOWED" || key === "PAID_ENABLED") {
    return "CREATE paid APIs allowed";
  }
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase()}`;
}

/** Humanize Create topic domain/subdomain codes for pills and history. */
export function formatCreateDomainLabel(domain?: string | null): string | null {
  const raw = String(domain || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "cs" || key === "computer_science") return "CREATE Computer Science";
  if (key === "ai" || key === "artificial_intelligence") return "CREATE AI";
  if (key === "ml" || key === "machine_learning") return "CREATE Machine Learning";
  if (key === "math" || key === "mathematics") return "CREATE Mathematics";
  if (key === "physics") return "CREATE Physics";
  if (key === "biology" || key === "bio") return "CREATE Biology";
  if (key === "chemistry" || key === "chem") return "CREATE Chemistry";
  if (key === "astronomy" || key === "astro" || key === "astrophysics") {
    return "CREATE Astronomy";
  }
  if (key === "algorithms" || key === "algorithm") return "CREATE Algorithms";
  if (key === "cryptography" || key === "crypto") return "CREATE Cryptography";
  if (key === "geometry") return "CREATE Geometry";
  if (key === "calculus") return "CREATE Calculus";
  if (key === "statistics" || key === "stats") return "CREATE Statistics";
  if (key === "probability") return "CREATE Probability";
  if (key === "number_theory") return "CREATE Number Theory";
  if (key === "linear_algebra") return "CREATE Linear Algebra";
  if (key === "data_structures") return "CREATE Data Structures";
  if (key === "networking" || key === "computer_networks") return "CREATE Networking";
  if (key === "quantum" || key === "quantum_mechanics") return "CREATE Quantum";
  return `CREATE ${raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Humanize Create modelsExecuted.engine codes for result/history strips. */
export function formatCreateModelEngineLabel(engine?: string | null): string | null {
  const raw = String(engine || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/[\s-]+/g, "_");
  if (key === "local_llm" || key === "local") return "CREATE Local LLM";
  if (key === "openai" || key === "open_ai") return "CREATE OpenAI";
  if (key === "anthropic" || key === "claude") return "CREATE Anthropic";
  if (key === "grok" || key === "xai" || key === "x_ai") return "CREATE Grok";
  if (key === "gemini" || key === "google") return "CREATE Gemini";
  if (key === "ffmpeg" || key === "render") return "CREATE FFmpeg";
  if (key === "remotion") return "CREATE Remotion";
  if (key === "tts" || key === "local_tts") return "CREATE TTS";
  return `CREATE ${raw.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Humanize Create topic/script language codes for honesty pills. */
export function formatCreateLanguageLabel(language?: string | null): string | null {
  const raw = String(language || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/_/g, "-");
  if (key === "en" || key === "en-us" || key === "english") return "CREATE English";
  if (key === "vi" || key === "vi-vn" || key === "vietnamese") return "CREATE Vietnamese";
  if (key === "zh" || key === "zh-cn" || key === "zh-hans") return "CREATE Chinese";
  if (key === "ja" || key === "ja-jp" || key === "japanese") return "CREATE Japanese";
  if (key === "ko" || key === "ko-kr" || key === "korean") return "CREATE Korean";
  if (key === "es" || key === "es-es" || key === "spanish") return "CREATE Spanish";
  if (key === "fr" || key === "fr-fr" || key === "french") return "CREATE French";
  if (key === "de" || key === "de-de" || key === "german") return "CREATE German";
  if (raw.length <= 5 && /^[a-z]{2}(-[a-z]{2})?$/i.test(raw)) {
    return `CREATE ${raw.toUpperCase()}`;
  }
  return `CREATE ${raw}`;
}
/** Humanize Create skillRouting.selectedSkillId for result/history strips. */
export function formatCreateSkillIdLabel(skillId?: string | null): string | null {
  const raw = String(skillId || "").trim();
  if (!raw) return null;
  const spaced = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!spaced) return null;
  return `CREATE ${spaced.replace(/\b\w/g, (c) => c.toUpperCase())}`;
}


/** Humanize Create skillRouting.requiredCapability for honesty titles. */
export function formatCreateCapabilityLabel(capability?: string | null): string | null {
  const raw = String(capability || "").trim();
  if (!raw) return null;
  if (/\bCREATE\b/i.test(raw) || /Valid 9:16 CREATE/i.test(raw)) return raw;
  const spaced = raw.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!spaced) return null;
  return `CREATE ${spaced.replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Humanize unifiedVerification.layersRun codes for Create verifier honesty. */
export function formatCreateVerifierLayerLabel(layer?: string | null): string | null {
  const raw = String(layer || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase().replace(/\s+/g, "_");
  if (/GROK_VISION|VISION_QA|VISION/.test(key)) return "CREATE Vision QA";
  if (/FRAME_QA|VISUAL_FRAME|FRAME/.test(key)) return "CREATE Frame QA";
  if (/UNIFIED|CONTENT_VERIFIER|CONTENT/.test(key)) return "CREATE Content verifier";
  if (/LOGIC_AUDIT|LOGIC/.test(key)) return "CREATE Logic audit";
  if (/M8\.?8|QUALITY_GATE|QUALITY/.test(key)) return "CREATE M8.8 quality gate";
  if (/SUBTITLE/.test(key)) return "CREATE Subtitles";
  if (/AUDIO/.test(key)) return "CREATE Audio";
  if (/TIKTOK|PUBLISH/.test(key)) return "CREATE TikTok publish";
  return `CREATE ${raw.replace(/_/g, " ")}`;
}

/** Humanize Create QA / verifier status codes (PASS, PASSED, WARN, BLOCKED…). */
export function formatCreateQaStatusLabel(status?: string | null): string | null {
  const raw = String(status || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase();
  if (key === "PASS" || key === "PASSED") return "CREATE QA passed";
  if (key === "WARN" || key === "WARNING") return "CREATE QA warning";
  if (key === "BLOCKED" || key === "BLOCK" || key === "FAIL" || key === "FAILED") {
    return "CREATE QA blocked";
  }
  if (key === "SKIPPED" || key === "SKIP") return "CREATE QA skipped";
  if (key === "PENDING" || key === "IN_PROGRESS" || key === "RUNNING") {
    return "CREATE QA in progress";
  }
  if (key === "N/A" || key === "NA" || key === "NONE") return "CREATE QA N/A";
  return `CREATE ${raw.replace(/_/g, " ")}`;
}

/** Humanize TikTok privacyLevel codes for Create publish honesty. */
export function formatCreateTikTokPrivacyLabel(level?: string | null): string | null {
  const raw = String(level || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase().replace(/\s+/g, "_");
  if (key === "PUBLIC_TO_EVERYONE" || key === "PUBLIC") {
    return "CREATE public to everyone";
  }
  if (key === "MUTUAL_FOLLOW_FRIENDS" || key === "FRIENDS") {
    return "CREATE friends only";
  }
  if (key === "FOLLOWER_OF_CREATOR" || key === "FOLLOWERS") {
    return "CREATE followers only";
  }
  if (key === "SELF_ONLY" || key === "PRIVATE") {
    return "CREATE private (self only)";
  }
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}`;
}

/** Compact Create audioMode code → human label (MP4 meta / history). */
export function formatCreateAudioModeLabel(mode?: string | null): string | null {
  const m = String(mode || "").trim();
  if (!m) return null;
  const key = m.toLowerCase();
  if (key === "voice_and_music") return "CREATE Voice + Music";
  if (key === "music_only") return "CREATE Music Only";
  if (key === "voice_only") return "CREATE Voice Only";
  return `CREATE ${m.replace(/_/g, " ")}`;
}

/** Humanize Create audioSubtitleStatus.status codes for result/history strips. */
export function formatCreateAudioStatusLabel(status?: string | null): string | null {
  const s = String(status || "").trim();
  if (!s) return null;
  if (s === "DEGRADED_OPTIONAL_AUDIO") {
    return "CREATE Voice fallback · Music Only";
  }
  if (s === "OK" || s === "READY" || s === "COMPLETE") {
    return "CREATE audio ready";
  }
  if (s === "PENDING" || s === "PROCESSING") {
    return "CREATE audio processing";
  }
  if (s === "MISSING" || s === "UNAVAILABLE") {
    return "CREATE audio unavailable";
  }
  return `CREATE ${s.replace(/_/g, " ").toLowerCase()}`;
}

/** Humanize CREATE/status/job-poll HTTP and catch failures for notice strip. */
export function formatCreateHttpNotice(params: {
  context: "create" | "status" | "job_poll";
  status?: number | null;
  raw?: string | null;
}): string | null {
  const ctx = params.context;
  const status = typeof params.status === "number" ? params.status : null;
  const raw = String(params.raw || "").trim();
  if (status === 429) {
    if (ctx === "status") {
      return "Valid 9:16 CREATE status is rate-limited — pausing CREATE status polls for a few seconds.";
    }
    if (ctx === "job_poll") {
      return "Valid 9:16 CREATE poll is rate-limited — pausing polls for this CREATE job for a few seconds.";
    }
    return "CREATE is rate-limited — wait a few seconds, then try CREATE again for a fresh Valid 9:16 CREATE job.";
  }
  if (status === 401 || status === 403) {
    if (ctx === "status") {
      return "Valid 9:16 CREATE status requires sign-in — refresh the session, then reload /create to resume CREATE status.";
    }
    if (ctx === "job_poll") {
      return "Valid 9:16 CREATE poll requires sign-in — refresh the session, then reload /create to resume this CREATE job.";
    }
    return "Valid 9:16 CREATE requires sign-in — refresh the session, then press CREATE for a fresh job.";
  }
  if (status === 502 || status === 503 || status === 504) {
    if (ctx === "status") {
      return `Valid 9:16 CREATE status API is temporarily unavailable (HTTP ${status}) — CREATE status will retry shortly.`;
    }
    if (ctx === "job_poll") {
      return `Valid 9:16 CREATE poll API is temporarily unavailable (HTTP ${status}) — retrying this CREATE job shortly.`;
    }
    return `Valid 9:16 CREATE API is temporarily unavailable (HTTP ${status}). Retry CREATE for a fresh job shortly.`;
  }
  if (/Failed to fetch|NetworkError|Load failed|ECONNREFUSED|network/i.test(raw)) {
    if (ctx === "status") {
      return "Cannot reach Valid 9:16 CREATE status — check the local server is running to resume CREATE status.";
    }
    if (ctx === "job_poll") {
      return "Cannot reach Valid 9:16 CREATE poll — check the local server is running; CREATE will keep retrying this job.";
    }
    return "Cannot reach Valid 9:16 CREATE API — check the local server is running, then press CREATE for a fresh job.";
  }
  if (/Unexpected token|is not valid JSON|non-JSON response/i.test(raw)) {
    if (raw) return raw;
    if (ctx === "status") {
      return "Valid 9:16 CREATE status returned a non-JSON response — retry CREATE status in a moment.";
    }
    if (ctx === "job_poll") {
      return "Valid 9:16 CREATE poll returned a non-JSON response — retrying this CREATE job shortly.";
    }
    return "Valid 9:16 CREATE returned an unexpected response — retry CREATE in a moment.";
  }
  if (/PERMISSION_DENIED|Viewers cannot trigger/i.test(raw)) {
    return "This account can view Valid 9:16 CREATE but cannot press CREATE — sign in as owner/admin.";
  }
  if (/RESOURCE_UNAVAILABLE|maintenance/i.test(raw)) {
    return "Valid 9:16 CREATE is paused for maintenance — one-click CREATE stays locked; C ignored until the system is back.";
  }
  return null;
}

/** Humanize CREATE response dedupe reasons for the one-button notice strip. */
export function formatCreateDedupeNotice(reason?: string | null): string {
  const r = String(reason || "").trim().toUpperCase();
  if (r === "ACTIVE_LOCK_DEDUP") {
    return "A Valid 9:16 CREATE job is already running — continuing that CREATE job (no duplicate CREATE started).";
  }
  if (r === "IDEMPOTENCY_REPLAY") {
    return "Replayed the same CREATE request — showing the existing Valid 9:16 CREATE job.";
  }
  if (!r) return "Valid 9:16 CREATE deduplicated (existing CREATE job).";
  return `Valid 9:16 CREATE deduplicated (${r}).`;
}

/** Humanize CREATE started notice (topic known or still selecting). */
export function formatCreateStartedNotice(selectedTopic?: string | null): string {
  const topic = String(selectedTopic || "").trim();
  if (topic) return `Valid 9:16 CREATE started — working on "${topic}".`;
  return "Valid 9:16 CREATE started — CREATE selecting topic, then CREATE research → CREATE render.";
}

/** Humanize Create job error messages for history cards and notices. */
export function formatCreateJobErrorMessage(
  message?: string | null,
  preferViralFormats?: boolean | null,
  code?: string | null
): string {
  const raw = String(message || "").trim();
  const c = String(code || "").trim().toUpperCase();
  const hay = `${c} ${raw}`;
  if (/TOPIC_POOL_EXHAUSTED/i.test(hay)) {
    if (preferViralFormats !== false) {
      return "Valid 9:16 CREATE pool needed rotation — curated myth / quiz / number topics were already produced for this job.";
    }
    return "Valid 9:16 CREATE topic pool exhausted — add topics to USER_TOPIC_QUEUE before the next CREATE.";
  }
  if (/QUALITY_GATE_BLOCKED/i.test(hay) || /MISSING_QUALITY_REPORT/i.test(hay)) {
    return "Valid 9:16 CREATE M8.8 quality gate blocked this job's release — no Invalid CREATE MP4 was published.";
  }
  if (/SUBTITLE_COMPOUND_UNRESOLVED/i.test(hay)) {
    return "Valid 9:16 CREATE subtitle compound issue could not be auto-repaired — this job stopped before release.";
  }
  if (/VIDEO_RENDER_FAILED/i.test(hay) || /MP4 render\/validation failed/i.test(raw)) {
    return "Valid 9:16 CREATE MP4 render/validation failed — press CREATE to retry this job with Voice + Music.";
  }
  if (/GROK_VISION_QA_BLOCKED/i.test(hay) || /Grok Vision QA BLOCKED/i.test(raw)) {
    return "Valid 9:16 CREATE visual QA blocked this job — review findings, then press CREATE for a fresh job.";
  }
  if (/RECOVERY_BACKEND_RESTART/i.test(hay)) {
    return "Valid 9:16 CREATE recovered after a backend restart — press CREATE to start a fresh job.";
  }
  if (/AUTONOMOUS_EXECUTION_FAILED/i.test(hay)) {
    return raw
      ? `Valid 9:16 CREATE failed: ${raw}`
      : "Valid 9:16 CREATE failed during pipeline execution — press CREATE to retry.";
  }
  if (/M811_TENANT_LOCK_BUSY|TENANT_LOCK_BUSY/i.test(hay)) {
    return "Another Valid 9:16 CREATE job is already running for this account — wait for it to finish, then press CREATE.";
  }
  if (/M811_RETRY_LIMIT_EXCEEDED|RETRY_LIMIT_EXCEEDED/i.test(hay)) {
    return "Valid 9:16 CREATE retry limit reached — press CREATE for a fresh job instead of retrying this one.";
  }
  if (/M811_RETRY_NOT_ALLOWED|RETRY_NOT_ALLOWED/i.test(hay)) {
    return "This Valid 9:16 CREATE job cannot be retried from its current state — press CREATE for a new job.";
  }
  if (/CORE_GENERATION_FAILED/i.test(hay)) {
    return "Valid 9:16 CREATE core generation failed — press CREATE to retry this job with Voice + Music.";
  }
  if (/M811_JOB_NOT_FOUND|JOB_NOT_FOUND/i.test(hay)) {
    return "Valid 9:16 CREATE job was not found — it may have been removed; press CREATE for a new job.";
  }
  if (
    /M811_ARTIFACT_NOT_FOUND|M811_ARTIFACT_INVALID|M811_ARTIFACT_INVALID_OR_MISSING|M811_VIDEO_NOT_AVAILABLE/i.test(
      hay
    )
  ) {
    return "Valid 9:16 CREATE artifact is missing or Invalid CREATE — press CREATE for a fresh job.";
  }
  if (/UNIFIED_VERIFICATION_BLOCKED|CONTENT_VERIFIER_BLOCKED/i.test(hay)) {
    return "Valid 9:16 CREATE Content Verifier blocked release — review verifier issues, then press CREATE for a fresh job.";
  }
  if (/EXPORT_PACKAGE_FAILED|OFFLINE_PACKAGE_FAILED/i.test(hay)) {
    return "Valid 9:16 CREATE export packaging failed — Valid CREATE MP4 preview may still be available; press CREATE to retry this job.";
  }
  if (/CANCELLED_BY_REQUEST|JOB_CANCELLED/i.test(hay) || /^cancelled by request/i.test(raw)) {
    return "Valid 9:16 CREATE was cancelled — press CREATE when ready for a new job.";
  }
  if (!raw) return raw;
  return raw;
}

/** Short human label for Create error.code in meta strips (keep codes readable, not raw SCREAMING). */
export function formatCreateErrorCodeLabel(code?: string | null): string | null {
  const raw = String(code || "").trim();
  if (!raw) return null;
  const key = raw.toUpperCase().replace(/\s+/g, "_");
  if (key === "TOPIC_POOL_EXHAUSTED") return "CREATE topic pool exhausted";
  if (key === "QUALITY_GATE_BLOCKED" || key === "MISSING_QUALITY_REPORT") {
    return "CREATE quality gate blocked";
  }
  if (key === "SUBTITLE_COMPOUND_UNRESOLVED") return "CREATE subtitle repair failed";
  if (key === "VIDEO_RENDER_FAILED") return "CREATE MP4 render failed";
  if (key === "GROK_VISION_QA_BLOCKED") return "CREATE Vision QA blocked";
  if (key === "RECOVERY_BACKEND_RESTART") return "CREATE backend restart recovery";
  if (key === "AUTONOMOUS_EXECUTION_FAILED") return "CREATE pipeline execution failed";
  if (key === "M811_TENANT_LOCK_BUSY" || key === "TENANT_LOCK_BUSY") {
    return "CREATE job already running";
  }
  if (key === "M811_RETRY_LIMIT_EXCEEDED" || key === "RETRY_LIMIT_EXCEEDED") {
    return "CREATE retry limit reached";
  }
  if (key === "M811_RETRY_NOT_ALLOWED" || key === "RETRY_NOT_ALLOWED") {
    return "CREATE retry not allowed";
  }
  if (key === "CORE_GENERATION_FAILED") return "CREATE core generation failed";
  if (key === "M811_JOB_NOT_FOUND" || key === "JOB_NOT_FOUND") return "CREATE job not found";
  if (
    key === "M811_ARTIFACT_NOT_FOUND" ||
    key === "M811_ARTIFACT_INVALID" ||
    key === "M811_ARTIFACT_INVALID_OR_MISSING" ||
    key === "M811_VIDEO_NOT_AVAILABLE"
  ) {
    return "CREATE artifact missing/invalid";
  }
  if (key === "UNIFIED_VERIFICATION_BLOCKED" || key === "CONTENT_VERIFIER_BLOCKED") {
    return "CREATE content verifier blocked";
  }
  if (key === "EXPORT_PACKAGE_FAILED" || key === "OFFLINE_PACKAGE_FAILED") {
    return "CREATE export package failed";
  }
  if (key === "CANCELLED_BY_REQUEST" || key === "JOB_CANCELLED") return "CREATE cancelled";
  if (key === "TIKTOK_PUBLISH_FAILED" || key === "TIKTOK_AUTO_PUBLISH_FAILED") {
    return "CREATE TikTok publish failed";
  }
  if (key === "FRAME_QA_BLOCKED" || key === "VISUAL_FRAME_QA_BLOCKED") {
    return "CREATE Frame QA blocked";
  }
  if (key === "AUDIO_MIX_FAILED" || key === "NARRATION_FAILED") {
    return "CREATE audio mix failed";
  }
  return `CREATE ${raw.replace(/_/g, " ").toLowerCase()}`;
}

/** Human label for Create topic source priority (hide internal queue codes). */
export function formatCreateTopicSourceLabel(source?: string | null): string | null {
  const s = String(source || "").trim();
  if (!s) return null;
  if (s === "CONFIGURED_SERIES") return "Valid 9:16 CREATE curated";
  if (s === "AUTONOMOUS_CURATED_CATALOG") return "Valid 9:16 CREATE catalog";
  if (s === "USER_TOPIC_QUEUE") return "CREATE user topic queue";
  if (s === "SAVED_BACKLOG") return "CREATE saved backlog";
  if (s === "BRAND_NICHE_CANDIDATES") return "CREATE brand niche";
  return `CREATE ${s.replace(/_/g, " ").toLowerCase()}`;
}

/**
 * Live label for the single CREATE button.
 * Always starts with CREATE (one-button contract); appends compact state so the
 * hero control itself shows progress without adding a second button.
 */
export function formatCreateButtonLabel(params: {
  isMaintenance?: boolean;
  loadingStatus?: boolean;
  submitting?: boolean;
  isRunning?: boolean;
  stageLabel?: string | null;
  elapsed?: string | null;
}): string {
  if (params.isMaintenance) return "CREATE · PAUSED";
  if (params.loadingStatus) return "CREATE · …";
  if (params.submitting) return "CREATE · STARTING";
  if (params.isRunning) {
    const raw = String(params.stageLabel || "RUNNING").trim();
    const stage = raw
      .replace(/^Valid 9:16 CREATE\s*/i, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase()
      .slice(0, 18);
    const elapsed = String(params.elapsed || "").trim();
    const stageBit = stage || "RUNNING";
    return elapsed ? `CREATE · ${stageBit} ${elapsed}` : `CREATE · ${stageBit}`;
  }
  return "CREATE";
}

/** Humanize Create pipeline warnings for the one-button UI strip. */
export function formatCreateWarningLabel(warning: string): string {
  const w = String(warning || "").trim();
  if (!w) return w;
  if (/create_voice_fallback/i.test(w)) {
    return "This Valid 9:16 CREATE requested Voice + Music, but finished Music Only (no usable narration track).";
  }
  if (/viral_scene_count_mismatch/i.test(w)) {
    return "Valid 9:16 CREATE scene count drifted from the expected 3-beat board.";
  }
  if (/Subtitle auto-repair/i.test(w)) {
    return "Valid 9:16 CREATE subtitles were auto-repaired so captions stay readable.";
  }
  if (/QA frame extraction/i.test(w)) {
    return "Valid 9:16 CREATE frame extraction for visual QA had a soft warning (job continued).";
  }
  if (/Grok Vision QA/i.test(w)) {
    return w.replace(/^Grok Vision QA\s*/i, "Valid 9:16 CREATE visual QA: ");
  }
  if (/Grok auto-repair subtitle/i.test(w)) {
    return "Valid 9:16 CREATE subtitle cues were auto-repaired after visual QA.";
  }
  if (/Standalone offline package export skipped/i.test(w)) {
    return "Valid 9:16 CREATE offline package export skipped — Valid CREATE MP4 preview is still available.";
  }
  if (/TikTok Auto-Publish/i.test(w) || /M31 TikTok/i.test(w)) {
    return "Valid 9:16 CREATE TikTok publish warned — finished without requiring publish.";
  }
  if (/M8\.11 dynamic QA learner/i.test(w)) {
    return "Valid 9:16 CREATE QA learner saved new checks from this job.";
  }
  if (/voice_track_missing|narration_track_missing/i.test(w)) {
    return "Valid 9:16 CREATE narration track was missing — job finished with available audio only.";
  }
  if (/music_track_missing|no_music_selected/i.test(w)) {
    return "Valid 9:16 CREATE music track was unavailable — this job continued without a licensed bed.";
  }
  if (/scene_duration_drift|timing_drift/i.test(w)) {
    return "Valid 9:16 CREATE scene timing drifted slightly from the planned board (job continued).";
  }
  if (/Valid 9:16 CREATE|\bCREATE\b/i.test(w)) return w;
  return `Valid 9:16 CREATE warning: ${w}`;
}
