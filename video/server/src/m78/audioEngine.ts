/**
 * M7.8 — Universal Adaptive Audio Intelligence Engine (`m7.8.v1`).
 * Orchestrates AudioDirectionPlan planning, capability-aware voice synthesis,
 * scientific pronunciation, adaptive pacing, licensed music/SFX/sonification,
 * real FFmpeg mixing, authoritative timeline sync, bounded refinement,
 * M6.2/M6.4/M6.5 provenance, SQLite persistence, and optional real MP4 muxing.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { formatSrtTimestamp } from "../utils/srtTime.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { buildPronunciationPlan } from "./pronunciationEngine.js";
import {
  probeAudioCapabilities,
  selectVoiceForRequest,
  synthesizeNarrationReal,
  type M78ProviderCapabilitiesReport,
} from "./voiceSelector.js";
import {
  buildMixingProfile,
  evaluateAudioQuality,
  evaluateSynchronization,
  generateProceduralMusicBed,
  generateProceduralSfxCue,
  measureAudioFileReal,
  mixAudioLayersReal,
  sha256File,
} from "./audioMixerSync.js";
import {
  M78_SCHEMA_VERSION,
  type M78AccessibilityProfile,
  type M78AudioDirectionPlan,
  type M78AudioExecutionResult,
  type M78AudioLayerSegment,
  type M78AudioRequest,
  type M78DecisionRecord,
  type M78DeliveryProfile,
  type M78MixingProfileId,
  type M78MusicDirection,
  type M78MusicProfile,
  type M78PacingProfile,
  type M78PacingSegment,
  type M78RefinementAttempt,
  type M78SoundCue,
  type M78SoundDesignDirection,
} from "./types.js";

const execFileAsync = promisify(execFile);

function inferDomain(topic: string, explicitDomain?: string): string {
  if (explicitDomain && explicitDomain.trim()) return explicitDomain.trim().toLowerCase();
  const t = topic.toLowerCase();
  if (/fourier|eigen|derivative|calculus|euler|prime|integral/.test(t)) return "mathematics";
  if (/spacetime|relativity|black hole|induction|faraday|electromagnetic|quantum|schr[oö]dinger/.test(t))
    return "physics";
  if (/photosynthesis|mitochondria|evolution|darwin|dna|cell|biology/.test(t)) return "biology";
  if (/orbital|molecule|nacl|h2o|chemistry|covalent|reaction/.test(t)) return "chemistry";
  if (/backprop|neural|transformer|gradient|machine learning/.test(t)) return "ai_ml";
  if (/merge sort|quicksort|dijkstra|bfs|dfs|binary search|algorithm/.test(t)) return "algorithms";
  return "general_science";
}

function chooseDeliveryProfile(
  topic: string,
  domain: string,
  audience: string,
  requested?: M78DeliveryProfile
): { profile: M78DeliveryProfile; reason: string; restraintEnforced: boolean } {
  const aud = audience.toLowerCase();
  const t = topic.toLowerCase();
  if (requested) {
    // Enforce scientific restraint: never use exaggerated dramatic delivery for serious mathematical/technical lectures
    if (
      requested === "dramatic_documentary" &&
      (domain === "mathematics" || domain === "chemistry" || /orbital|fourier|backprop/.test(t))
    ) {
      return {
        profile: "scientific_documentary",
        reason: "Downgraded dramatic_documentary to scientific_documentary to preserve scientific restraint",
        restraintEnforced: true,
      };
    }
    return { profile: requested, reason: "Explicitly selected by production request", restraintEnforced: true };
  }
  if (/child|kid|elementary/.test(aud)) {
    return {
      profile: "childrens_educational",
      reason: "Audience indicates younger learners requiring warm, clear instructional delivery",
      restraintEnforced: true,
    };
  }
  if (/induction|experiment|lab/.test(t)) {
    return {
      profile: "experimental_guide",
      reason: "Experiment-oriented physics topic suits structured experimental guide delivery",
      restraintEnforced: true,
    };
  }
  if (domain === "mathematics") {
    return {
      profile: "mathematical_explanation",
      reason: "Mathematical topic requires precise, unhurried symbol and derivation articulation",
      restraintEnforced: true,
    };
  }
  if (/spacetime|evolution|black hole/.test(t)) {
    return {
      profile: "scientific_documentary",
      reason: "Grand-scale scientific topic fits calm documentary tone without sensationalism",
      restraintEnforced: true,
    };
  }
  if (domain === "ai_ml" || domain === "algorithms") {
    return {
      profile: "technical_lecture",
      reason: "Step-by-step computational mechanism fits structured technical explanation",
      restraintEnforced: true,
    };
  }
  if (domain === "chemistry") {
    return {
      profile: "calm_instructional",
      reason: "Quantum/molecular chemistry requires careful terminology and model-limitation clarity",
      restraintEnforced: true,
    };
  }
  return {
    profile: "neutral_educational",
    reason: "Default clear educational delivery profile",
    restraintEnforced: true,
  };
}

function chooseMusicDirection(
  topic: string,
  domain: string,
  opts: {
    enabled?: boolean;
    requestedStyle?: M78MusicProfile;
    voiceOnlyMode?: boolean;
    durationSec: number;
  }
): M78MusicDirection {
  const t = topic.toLowerCase();
  if (opts.voiceOnlyMode || opts.enabled === false || opts.requestedStyle === "no_music") {
    return {
      profile: "no_music",
      enabled: false,
      deliberateNoMusic: true,
      reason: opts.voiceOnlyMode
        ? "Voice-only accessibility/focus mode requested"
        : "Deliberate NO_MUSIC selected to maximize speech intelligibility",
      assetProvider: "none",
      assetId: null,
      licenseStatus: "PROJECT_OWNED_GENERATED",
      distributionApproved: true,
      loopHandling: "none",
      fadeInSec: 0,
      fadeOutSec: 0,
      crossfadeSec: 0,
      baseVolumeDb: -60,
      duckUnderNarrationDb: -60,
    };
  }

  let profile: M78MusicProfile = opts.requestedStyle || "calm_educational";
  if (!opts.requestedStyle) {
    if (domain === "mathematics" || domain === "ai_ml" || domain === "algorithms") {
      profile = "scientific_technology";
    } else if (/spacetime|evolution/.test(t)) {
      profile = "documentary";
    } else if (/induction/.test(t)) {
      profile = "experimental";
    } else if (domain === "chemistry" || domain === "biology") {
      profile = "minimal_ambient";
    }
  }

  return {
    profile,
    enabled: true,
    deliberateNoMusic: false,
    reason: `Adaptive music profile '${profile}' chosen for ${domain} with speech-first ducking`,
    assetProvider: "ffmpeg_local",
    assetId: `m78-lavfi-bgm-${profile}`,
    licenseStatus: "PROJECT_OWNED_GENERATED",
    distributionApproved: true,
    loopHandling: "exact_duration_procedural",
    fadeInSec: 0.6,
    fadeOutSec: 1.0,
    crossfadeSec: 0.4,
    baseVolumeDb: -22,
    duckUnderNarrationDb: -18,
  };
}

function planSoundDesign(
  topic: string,
  domain: string,
  scenes: Array<{ sceneId: string; startSec: number; endSec: number; label: string }>,
  enabled: boolean
): M78SoundDesignDirection {
  if (!enabled) {
    return {
      enabled: false,
      cues: [],
      sonificationCount: 0,
      illustrativeCount: 0,
      literalRecordingCount: 0,
      scientificHonestyNote: "Sound effects disabled by request.",
    };
  }

  const t = topic.toLowerCase();
  const cues: M78SoundCue[] = [];
  const sceneTimes = scenes.length
    ? scenes.map((s) => s.startSec)
    : [1.5, 6.0, 11.0];

  if (/fourier/.test(t)) {
    const harmonics = [220, 440, 660];
    harmonics.forEach((hz, idx) => {
      const st = Math.max(0.5, (sceneTimes[idx] ?? idx * 4) + 0.4);
      cues.push({
        cueId: `sfx-fourier-h${idx + 1}`,
        category: "mathematical_transformation_cue",
        nature: "sonification",
        purpose: `Tonal sonification cue for harmonic component n=${idx + 1} (${hz} Hz)`,
        honestDisclosure: "Mathematical sonification mapping harmonic frequency to audible sine cue",
        triggerEvent: `harmonic_component_${idx + 1}_added`,
        startSec: Number(st.toFixed(2)),
        durationSec: 0.45,
        gainDb: -18,
        fadeInSec: 0.05,
        fadeOutSec: 0.15,
        frequencyHz: hz,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        distributionApproved: true,
      });
    });
  } else if (/spacetime|relativity/.test(t)) {
    // Deliberate scientific honesty: NO literal sound for gravity/spacetime curvature in vacuum
    cues.push({
      cueId: "sfx-spacetime-transition-1",
      category: "transition_sound",
      nature: "illustrative_non_literal",
      purpose: "Subtle chapter transition cue between analogy and geometric explanation",
      honestDisclosure: "Non-literal UI transition cue; spacetime curvature in vacuum produces no audible sound",
      triggerEvent: "scene_transition_analogy_to_geodesic",
      startSec: Number(Math.max(0.5, (sceneTimes[1] ?? 4.0)).toFixed(2)),
      durationSec: 0.35,
      gainDb: -22,
      fadeInSec: 0.08,
      fadeOutSec: 0.15,
      frequencyHz: 196,
      licenseStatus: "PROJECT_OWNED_GENERATED",
      distributionApproved: true,
    });
  } else if (/photosynthesis/.test(t)) {
    sceneTimes.slice(1, 3).forEach((st, idx) => {
      cues.push({
        cueId: `sfx-photo-stage-${idx + 1}`,
        category: "transition_sound",
        nature: "illustrative_non_literal",
        purpose: `Illustrative transition cue for photosynthesis stage ${idx + 1}`,
        honestDisclosure: "Illustrative editorial cue only — molecular reactions in chloroplasts do not emit audible sound",
        triggerEvent: `photosynthesis_stage_${idx + 1}`,
        startSec: Number(Math.max(0.5, st).toFixed(2)),
        durationSec: 0.32,
        gainDb: -20,
        fadeInSec: 0.05,
        fadeOutSec: 0.14,
        frequencyHz: 330 + idx * 110,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        distributionApproved: true,
      });
    });
  } else if (/backprop|neural/.test(t)) {
    const stages = [
      { name: "forward_pass", hz: 392 },
      { name: "loss_computed", hz: 293.66 },
      { name: "backward_gradient_update", hz: 523.25 },
    ];
    stages.forEach((stg, idx) => {
      cues.push({
        cueId: `sfx-nn-${stg.name}`,
        category: "data_visualization_event",
        nature: "sonification",
        purpose: `Synchronized computational cue for ${stg.name}`,
        honestDisclosure: "Computational stage sonification — neural network tensor operations are silent",
        triggerEvent: stg.name,
        startSec: Number(Math.max(0.5, (sceneTimes[idx] ?? idx * 4) + 0.3).toFixed(2)),
        durationSec: 0.3,
        gainDb: -18,
        fadeInSec: 0.03,
        fadeOutSec: 0.12,
        frequencyHz: stg.hz,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        distributionApproved: true,
      });
    });
  } else if (/induction|faraday|electromagnetic/.test(t)) {
    sceneTimes.slice(0, 3).forEach((st, idx) => {
      cues.push({
        cueId: `sfx-em-flux-${idx + 1}`,
        category: "scientific_mechanism",
        nature: "illustrative_non_literal",
        purpose: `Illustrative cue marking changing magnetic flux (dΦ/dt) event ${idx + 1}`,
        honestDisclosure: "Clearly labeled illustrative flux-change sonification; NOT a literal acoustic recording of magnetic fields",
        triggerEvent: `magnetic_flux_change_${idx + 1}`,
        startSec: Number(Math.max(0.5, st + 0.35).toFixed(2)),
        durationSec: 0.38,
        gainDb: -18,
        fadeInSec: 0.04,
        fadeOutSec: 0.14,
        frequencyHz: 261.63 + idx * 130,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        distributionApproved: true,
      });
    });
  } else if (/merge sort|sort|algorithm/.test(t)) {
    const events = [
      { ev: "divide_array", hz: 330 },
      { ev: "compare_elements", hz: 440 },
      { ev: "merge_sorted_subarray", hz: 587.33 },
    ];
    events.forEach((e, idx) => {
      cues.push({
        cueId: `sfx-sort-${e.ev}`,
        category: "data_visualization_event",
        nature: "sonification",
        purpose: `Algorithm event sonification for ${e.ev}`,
        honestDisclosure: "Algorithmic sonification mapping divide/compare/merge states to ascending tones",
        triggerEvent: e.ev,
        startSec: Number(Math.max(0.4, (sceneTimes[idx] ?? idx * 4) + 0.35).toFixed(2)),
        durationSec: 0.28,
        gainDb: -17,
        fadeInSec: 0.02,
        fadeOutSec: 0.1,
        frequencyHz: e.hz,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        distributionApproved: true,
      });
    });
  } else {
    cues.push({
      cueId: `sfx-${domain}-transition`,
      category: "transition_sound",
      nature: "illustrative_non_literal",
      purpose: `Subtle educational section transition cue for ${domain}`,
      honestDisclosure: "Editorial transition cue — not a literal recording of natural phenomena",
      triggerEvent: "scene_transition",
      startSec: Number(Math.max(0.5, sceneTimes[1] ?? 3.5).toFixed(2)),
      durationSec: 0.3,
      gainDb: -20,
      fadeInSec: 0.05,
      fadeOutSec: 0.12,
      frequencyHz: 329.63,
      licenseStatus: "PROJECT_OWNED_GENERATED",
      distributionApproved: true,
    });
  }

  return {
    enabled: true,
    cues,
    sonificationCount: cues.filter((c) => c.nature === "sonification").length,
    illustrativeCount: cues.filter((c) => c.nature === "illustrative_non_literal").length,
    literalRecordingCount: cues.filter((c) => c.nature === "literal_recording").length,
    scientificHonestyNote:
      "All cues are explicitly categorized as sonification or illustrative_non_literal; no synthetic cue is misrepresented as a real-world physical recording.",
  };
}

function buildPacingProfile(
  scenes: Array<{ sceneId: string; label: string; narration: string; startSec: number; durationSec: number }>,
  paceChoice: "slow" | "normal" | "brisk" | undefined,
  domain: string
): M78PacingProfile {
  const baseWpm = paceChoice === "slow" ? 125 : paceChoice === "brisk" ? 160 : domain === "mathematics" ? 132 : 142;
  const ratePercent = paceChoice === "slow" ? -10 : paceChoice === "brisk" ? 8 : domain === "mathematics" ? -6 : 0;
  const segments: M78PacingSegment[] = [];
  const warnings: string[] = [];
  let totalPause = 0;

  scenes.forEach((sc, idx) => {
    const words = sc.narration.trim().split(/\s+/).filter(Boolean);
    const wordCount = words.length;
    const hasFormula = /[=∑∫ΦΔπσψ\/]|sin\(|cos\(|O\(|H₂O|CO₂|NaCl/.test(sc.narration);
    const techTerms = (
      sc.narration.match(
        /\b(Fourier|Euler|Schr[oö]dinger|Eigenvalue|Derivative|Photosynthesis|Mitochondria|Backpropagation|Geodesic|Orbital|Faraday|Lenz|LCAO|NADPH|ATP)\b/gi
      ) || []
    ).length;

    const beatKind: M78PacingSegment["beatKind"] = hasFormula
      ? "formula_reading"
      : idx === scenes.length - 1
        ? "important_conclusion"
        : techTerms >= 2
          ? "slow_technical_explanation"
          : idx > 0
            ? "chapter_transition"
            : "normal_explanation";

    const prePauseSec = idx === 0 ? 0.2 : 0.35;
    const postPauseSec = hasFormula || techTerms >= 2 ? 0.55 : 0.35;
    totalPause += prePauseSec + postPauseSec;

    const segWpm = hasFormula ? Math.max(105, baseWpm - 20) : techTerms >= 2 ? Math.max(115, baseWpm - 12) : baseWpm;
    const estDur = Number(((wordCount / Math.max(80, segWpm)) * 60 + prePauseSec + postPauseSec).toFixed(2));
    if (estDur > sc.durationSec + 1.2) {
      warnings.push(
        `Scene ${sc.sceneId} estimated speech (${estDur}s) exceeds allocated slot (${sc.durationSec}s)`
      );
    }

    segments.push({
      segmentId: `seg-${sc.sceneId}`,
      beatIndex: idx,
      beatKind,
      text: sc.narration,
      wordCount,
      technicalTermCount: techTerms,
      hasFormula,
      targetRatePercent: hasFormula ? Math.min(ratePercent, -10) : ratePercent,
      prePauseSec,
      postPauseSec,
      estimatedDurationSec: estDur,
      measuredDurationSec: null,
      startSec: Number(sc.startSec.toFixed(2)),
      endSec: Number((sc.startSec + sc.durationSec).toFixed(2)),
    });
  });

  const totalWords = segments.reduce((s, x) => s + x.wordCount, 0);
  const totalDur = Math.max(1, scenes.reduce((s, x) => s + x.durationSec, 0));
  const effectiveWpm = Math.round((totalWords / totalDur) * 60);
  if (effectiveWpm > 185) {
    warnings.push(`Excessively fast narration density (${effectiveWpm} WPM)`);
  } else if (effectiveWpm < 60 && totalWords > 0) {
    warnings.push(`Unnaturally sparse narration density (${effectiveWpm} WPM)`);
  }

  return {
    baseWpm,
    effectiveWpm,
    ratePercent,
    comprehensionPauseTotalSec: Number(totalPause.toFixed(2)),
    segments,
    warnings,
  };
}

function writeSrtFile(
  cues: Array<{ index: number; startSec: number; endSec: number; text: string }>,
  outPath: string
): string {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const blocks = cues.map(
    (c) =>
      `${c.index}\n${formatSrtTimestamp(c.startSec)} --> ${formatSrtTimestamp(c.endSec)}\n${c.text.trim()}\n`
  );
  fs.writeFileSync(outPath, blocks.join("\n"), "utf8");
  return outPath;
}

export class AdaptiveAudioEngine {
  private readonly db: DatabaseSync;
  private activeTtsJobs = 0;
  private readonly maxConcurrentTtsJobs = 2;
  private readonly inFlightHashes = new Map<string, Promise<M78AudioExecutionResult>>();
  private readonly planTimelineHashes = new Map<string, string>();

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? new DatabaseSync(":memory:");
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m78_audio_plans (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        domain TEXT NOT NULL,
        language TEXT NOT NULL,
        status TEXT NOT NULL,
        plan_json TEXT NOT NULL,
        result_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
  }

  async getCapabilities(forceRefresh = false): Promise<M78ProviderCapabilitiesReport> {
    return probeAudioCapabilities({ forceRefresh });
  }

  /**
   * Plan an `AudioDirectionPlan` using actual probed capabilities, pronunciation analysis,
   * pacing analysis, licensed music & sound design, and authoritative timeline bounds.
   */
  async createPlan(req: M78AudioRequest): Promise<M78AudioDirectionPlan> {
    const caps = await probeAudioCapabilities();
    const controls = req.controls || {};
    const topic = (req.topic || "Educational Topic").trim();
    const domain = inferDomain(topic, req.domain);
    const audience = (req.audience || "general_learners").trim();
    const language = (controls.language || req.language || "en").toLowerCase().split("-")[0] || "en";
    const locale = language === "vi" ? "vi-VN" : "en-US";
    const narrationEnabled = controls.narrationEnabled !== false;
    const jobId = req.jobId || `m78-job-${crypto.randomBytes(4).toString("hex")}`;
    const topicId = req.topicId || topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48);

    // Build authoritative scene timeline
    const rawScenes =
      req.scenes && req.scenes.length > 0
        ? req.scenes
        : [
            {
              sceneId: "sc-1",
              label: "Introduction & Concept",
              narration:
                req.scriptText ||
                `Let us explore ${topic} carefully, focusing on the core scientific mechanism and clear visual evidence.`,
              durationSec: Math.max(6, Math.round((req.durationSec || 18) * 0.45)),
            },
            {
              sceneId: "sc-2",
              label: "Mechanism & Analysis",
              narration: `Notice how each step of ${topic} follows verifiable principles, and keep in mind the exact scope of our teaching model.`,
              durationSec: Math.max(6, Math.round((req.durationSec || 18) * 0.55)),
            },
          ];

    let cursor = 0;
    const normalizedScenes = rawScenes.map((s) => {
      const st = typeof s.startSec === "number" ? s.startSec : cursor;
      const dur = Math.max(2, s.durationSec);
      cursor = st + dur;
      return {
        sceneId: s.sceneId,
        label: s.label,
        narration: s.narration,
        startSec: Number(st.toFixed(2)),
        durationSec: Number(dur.toFixed(2)),
        endSec: Number((st + dur).toFixed(2)),
        visualEvent: s.visualEvent,
        simulationEvent: s.simulationEvent,
        audioDescription: s.audioDescription,
      };
    });
    const totalDurationSec = Number(Math.max(4, cursor).toFixed(2));

    const combinedScript = normalizedScenes.map((s) => s.narration).join(" ");
    const delivery = chooseDeliveryProfile(topic, domain, audience, controls.narrationStyle);

    // Voice selection against real probed providers
    const voiceSel = narrationEnabled
      ? selectVoiceForRequest(caps, {
          language,
          preferredProvider: controls.preferredProvider,
          voiceId: controls.voiceId,
        })
      : {
          selectedProvider: "none" as const,
          selectedVoice: null,
          fallbackChain: [],
          fallbackEvents: [],
          capabilityStatus: "AVAILABLE" as const,
        };

    const pronunciationProfile = buildPronunciationPlan(combinedScript, language, {
      providerSupportsOverrides: voiceSel.selectedProvider !== "none",
    });

    const pacingProfile = buildPacingProfile(normalizedScenes, controls.speechPace, domain);

    const voiceOnlyMode = Boolean(controls.voiceOnlyMode);
    const musicDirection = chooseMusicDirection(topic, domain, {
      enabled: controls.backgroundMusicEnabled,
      requestedStyle: controls.musicStyle,
      voiceOnlyMode,
      durationSec: totalDurationSec,
    });

    const sfxEnabled = !voiceOnlyMode && controls.soundEffectsEnabled !== false;
    const soundDesignDirection = planSoundDesign(topic, domain, normalizedScenes, sfxEnabled);

    const mixingProfileId: M78MixingProfileId =
      controls.audioQualityProfile ||
      (voiceOnlyMode
        ? "voice_only"
        : controls.audioDescriptionEnabled
          ? "accessibility_focused"
          : domain === "mathematics" || domain === "ai_ml"
            ? "technical_lecture"
            : delivery.profile === "scientific_documentary"
              ? "documentary"
              : "educational_standard");

    const mixingProfile = buildMixingProfile(mixingProfileId);

    const audioDescriptionCues = controls.audioDescriptionEnabled
      ? normalizedScenes
          .filter((s) => s.audioDescription || s.visualEvent)
          .map((s) => ({
            startSec: s.startSec,
            endSec: s.endSec,
            description: s.audioDescription || `Visual cue: ${s.visualEvent}`,
          }))
      : [];

    const accessibilityRequirements: M78AccessibilityProfile = {
      clearNarration: true,
      consistentVolume: true,
      speechFriendlyMix: mixingProfile.musicDuckingDb <= -14 || !musicDirection.enabled,
      subtitleAlignmentEnabled: true,
      audioDescriptionEnabled: Boolean(controls.audioDescriptionEnabled),
      audioDescriptionStatus: controls.audioDescriptionEnabled
        ? audioDescriptionCues.length > 0
          ? "AVAILABLE"
          : "NOT_CONFIGURED"
        : "NOT_CONFIGURED",
      audioDescriptionCues,
      reducedBackgroundEffects: mixingProfileId === "accessibility_focused" || voiceOnlyMode,
      voiceOnlyMode,
      fullAccessibilityComplianceClaimed: false,
      limitations: [
        "Full WCAG/ADA accessibility compliance requires human audit and is NOT claimed automatically",
        "Lip-sync validation is UNSUPPORTED",
      ],
    };

    const subtitleCues = normalizedScenes.map((s, i) => ({
      index: i + 1,
      startSec: s.startSec,
      endSec: s.endSec,
      text: s.narration,
    }));

    const audioLayers: M78AudioLayerSegment[] = [];
    if (narrationEnabled) {
      audioLayers.push({
        segmentId: "layer-primary-narration",
        layer: "primary_narration",
        assetRef: "pending:raw_narration",
        startSec: 0,
        endSec: totalDurationSec,
        durationSec: totalDurationSec,
        gainDb: 0,
        fadeInSec: 0.05,
        fadeOutSec: 0.08,
        pan: 0,
        duckingEnabled: false,
        triggerCondition: "timeline_start",
        provenance: `tts:${voiceSel.selectedProvider}:${voiceSel.selectedVoice?.voiceId || "none"}`,
        licenseStatus: "PROJECT_OWNED_GENERATED",
        validationStatus: "NOT_VERIFIED",
      });
    }
    if (musicDirection.enabled) {
      audioLayers.push({
        segmentId: "layer-background-music",
        layer: "background_music",
        assetRef: musicDirection.assetId || "pending:music",
        startSec: 0,
        endSec: totalDurationSec,
        durationSec: totalDurationSec,
        gainDb: musicDirection.baseVolumeDb,
        fadeInSec: musicDirection.fadeInSec,
        fadeOutSec: musicDirection.fadeOutSec,
        pan: 0,
        duckingEnabled: true,
        triggerCondition: "timeline_start_ducked_under_narration",
        provenance: "ffmpeg_local_procedural_bed",
        licenseStatus: musicDirection.licenseStatus,
        validationStatus: "NOT_VERIFIED",
      });
    }
    for (const cue of soundDesignDirection.cues) {
      audioLayers.push({
        segmentId: `layer-${cue.cueId}`,
        layer: cue.nature === "sonification" ? "simulation_sonification" : "sound_effects",
        assetRef: `pending:${cue.cueId}`,
        startSec: cue.startSec,
        endSec: Number((cue.startSec + cue.durationSec).toFixed(2)),
        durationSec: cue.durationSec,
        gainDb: cue.gainDb,
        fadeInSec: cue.fadeInSec,
        fadeOutSec: cue.fadeOutSec,
        pan: 0,
        duckingEnabled: false,
        triggerCondition: cue.triggerEvent,
        provenance: `ffmpeg_local_${cue.nature}`,
        licenseStatus: cue.licenseStatus,
        validationStatus: "NOT_VERIFIED",
      });
    }

    const decisions: M78DecisionRecord[] = [
      {
        key: "delivery_profile",
        choice: delivery.profile,
        reason: delivery.reason,
        capabilityStatus: "AVAILABLE",
      },
      {
        key: "voice_provider",
        choice: `${voiceSel.selectedProvider}/${voiceSel.selectedVoice?.voiceId || "none"}`,
        reason: voiceSel.error || "Selected from live-probed host TTS inventory",
        capabilityStatus: voiceSel.capabilityStatus,
      },
      {
        key: "music_direction",
        choice: musicDirection.profile,
        reason: musicDirection.reason,
        capabilityStatus: "AVAILABLE",
      },
      {
        key: "mixing_profile",
        choice: mixingProfile.profileId,
        reason: `Target ${mixingProfile.targetIntegratedLufs} LUFS, TP <= ${mixingProfile.maxTruePeakDbtp} dBTP`,
        capabilityStatus: "AVAILABLE",
      },
    ];

    const planId = `m78-plan-${crypto.randomBytes(5).toString("hex")}`;
    const blocked = narrationEnabled && voiceSel.capabilityStatus !== "AVAILABLE";

    const plan: M78AudioDirectionPlan = {
      id: planId,
      schemaVersion: M78_SCHEMA_VERSION,
      version: 1,
      jobId,
      topicId,
      topic,
      domain,
      narrativePlanId: req.narrativePlanId || null,
      targetAudience: audience,
      language,
      locale,
      durationSec: totalDurationSec,
      narrationEnabled,
      narrationStyle: delivery.profile,
      voicePersona: {
        role: delivery.profile === "technical_lecture" ? "instructor" : "science_narrator",
        tone: delivery.profile === "childrens_educational" ? "warm_curious" : "clear_measured",
        expressiveness: delivery.profile === "childrens_educational" ? "warm" : "measured",
        scientificRestraintEnforced: delivery.restraintEnforced,
      },
      deliveryStyle: `${delivery.profile} (${pacingProfile.baseWpm} WPM base, rate ${pacingProfile.ratePercent}%)`,
      pacingProfile,
      pronunciationProfile,
      musicDirection,
      soundDesignDirection,
      audioLayers,
      timelineReferences: {
        authoritativeTimelineSource: req.narrativePlanId ? "m77_narrative" : "m78_standalone_timeline",
        sceneCount: normalizedScenes.length,
        sceneBoundariesSec: normalizedScenes.map((s) => ({
          sceneId: s.sceneId,
          startSec: s.startSec,
          endSec: s.endSec,
          label: s.label,
        })),
        subtitleCues,
        visualEventCount: normalizedScenes.filter((s) => Boolean(s.visualEvent)).length,
        simulationEventCount: normalizedScenes.filter((s) => Boolean(s.simulationEvent)).length,
      },
      mixingProfile,
      masteringProfile: {
        loudnessStandard:
          mixingProfile.targetIntegratedLufs === -14
            ? "WEB_STEREO_MINUS_16_LUFS"
            : "EBU_R128_EDUCATIONAL",
        targetLufs: mixingProfile.targetIntegratedLufs,
        loudnessToleranceLu: 2.5,
        truePeakCeilingDbtp: mixingProfile.maxTruePeakDbtp,
        measuredComplianceRequired: true,
      },
      accessibilityRequirements,
      providerSelection: {
        requestedProvider: controls.preferredProvider || "auto",
        selectedProvider: voiceSel.selectedProvider,
        selectedVoice: voiceSel.selectedVoice,
        fallbackChain: voiceSel.fallbackChain,
        fallbackEvents: voiceSel.fallbackEvents,
        capabilityStatus: voiceSel.capabilityStatus,
      },
      resourceRequirements: {
        executionDevice: "cpu_local",
        gpuAccelerationClaimed: false,
        maxConcurrentTtsJobs: this.maxConcurrentTtsJobs,
        estimatedDiskMb: Math.max(2, Math.ceil(totalDurationSec * 0.45)),
      },
      validationRequirements: {
        ffprobeRequired: true,
        loudnessMeasurementRequired: true,
        clippingCheckRequired: true,
        silenceCheckRequired: true,
        timelineSyncRequired: true,
        humanListeningReviewRequiredForNaturalness: true,
        lipSyncValidationSupported: false,
      },
      decisions,
      confidence: blocked ? 0.25 : 0.86,
      limitations: [
        "Human listening review required to certify voice naturalness and pronunciation subtleties",
        "Local Whisper ASR is not installed on host — automated word-error-rate check is NOT_AVAILABLE",
        "Lip-sync validation is UNSUPPORTED",
        "M7.6 Simulation Engine is PARTIAL on disk (deterministic numerical solvers only)",
        ...(voiceSel.error ? [voiceSel.error] : []),
      ],
      status: blocked ? "BLOCKED" : "PLANNED",
      createdAt: new Date().toISOString(),
    };

    const timelineHash = crypto
      .createHash("sha256")
      .update(JSON.stringify(plan.timelineReferences.sceneBoundariesSec))
      .digest("hex")
      .slice(0, 16);
    this.planTimelineHashes.set(plan.id, timelineHash);

    this.savePlan(plan, null);
    return plan;
  }

  /**
   * Detect if a timeline update invalidated previously synthesized audio for a plan.
   */
  isAudioInvalidatedByTimeline(
    planId: string,
    newSceneBoundaries: Array<{ sceneId: string; startSec: number; endSec: number; label: string }>
  ): boolean {
    const prev = this.planTimelineHashes.get(planId);
    if (!prev) return false;
    const next = crypto
      .createHash("sha256")
      .update(JSON.stringify(newSceneBoundaries))
      .digest("hex")
      .slice(0, 16);
    return prev !== next;
  }

  /**
   * Execute real audio synthesis, music/SFX generation, FFmpeg adaptive mixing,
   * FFprobe/ebur128 measurement, authoritative sync check, bounded refinement loop,
   * optional real MP4 muxing, and M6.4/M6.5 provenance registration.
   */
  async executePlan(
    plan: M78AudioDirectionPlan,
    opts?: {
      outDir?: string;
      videoInputPath?: string;
      maxRefinementRetries?: number;
      timeoutMs?: number;
      signal?: AbortSignal;
      dedupeKey?: string;
    }
  ): Promise<M78AudioExecutionResult> {
    const dedupeKey = opts?.dedupeKey || `${plan.id}:${opts?.videoInputPath || "audio_only"}`;
    const existing = this.inFlightHashes.get(dedupeKey);
    if (existing) return existing;

    const runPromise = this.runExecutionInternal(plan, opts);
    this.inFlightHashes.set(dedupeKey, runPromise);
    try {
      return await runPromise;
    } finally {
      this.inFlightHashes.delete(dedupeKey);
    }
  }

  private async runExecutionInternal(
    plan: M78AudioDirectionPlan,
    opts?: {
      outDir?: string;
      videoInputPath?: string;
      maxRefinementRetries?: number;
      timeoutMs?: number;
      signal?: AbortSignal;
    }
  ): Promise<M78AudioExecutionResult> {
    const outDir =
      opts?.outDir ||
      path.resolve(process.cwd(), "data", "m78_audio", plan.id);
    fs.mkdirSync(outDir, { recursive: true });

    const failSync = evaluateSynchronization({
      plan,
      rawNarrationDurationSec: 0,
      mixedAudioDurationSec: 0,
      measuredVideoDurationSec: null,
      silenceRatio: 1,
    });
    const emptyMetrics = await measureAudioFileReal("");

    if (opts?.signal?.aborted) {
      return {
        plan: { ...plan, status: "FAILED" },
        artifacts: {
          rawNarrationPath: null,
          musicPath: null,
          sfxPaths: [],
          mixedAudioPath: null,
          srtPath: null,
          muxedMp4Path: null,
        },
        rawNarrationMetrics: null,
        mixedAudioMetrics: null,
        muxedMp4Metrics: null,
        syncReport: failSync,
        qualityReport: evaluateAudioQuality({ plan, metrics: emptyMetrics, sync: failSync }),
        refinementHistory: [],
        m64ArtifactIds: [],
        status: "CANCELLED",
        error: "Cancelled before synthesis started",
      };
    }

    if (plan.status === "BLOCKED" || (plan.narrationEnabled && plan.providerSelection.selectedProvider === "none")) {
      const blockedRes: M78AudioExecutionResult = {
        plan: { ...plan, status: "BLOCKED" },
        artifacts: {
          rawNarrationPath: null,
          musicPath: null,
          sfxPaths: [],
          mixedAudioPath: null,
          srtPath: null,
          muxedMp4Path: null,
        },
        rawNarrationMetrics: null,
        mixedAudioMetrics: null,
        muxedMp4Metrics: null,
        syncReport: failSync,
        qualityReport: evaluateAudioQuality({ plan, metrics: emptyMetrics, sync: failSync }),
        refinementHistory: [],
        m64ArtifactIds: [],
        status: "BLOCKED",
        error: "TTS provider unavailable or unsupported language — generation BLOCKED",
      };
      this.savePlan(blockedRes.plan, blockedRes);
      return blockedRes;
    }

    // Check license gating before synthesizing
    if (
      (plan.musicDirection.enabled && !plan.musicDirection.distributionApproved) ||
      plan.soundDesignDirection.cues.some((c) => !c.distributionApproved)
    ) {
      const blockedRes: M78AudioExecutionResult = {
        plan: { ...plan, status: "BLOCKED" },
        artifacts: {
          rawNarrationPath: null,
          musicPath: null,
          sfxPaths: [],
          mixedAudioPath: null,
          srtPath: null,
          muxedMp4Path: null,
        },
        rawNarrationMetrics: null,
        mixedAudioMetrics: null,
        muxedMp4Metrics: null,
        syncReport: failSync,
        qualityReport: evaluateAudioQuality({ plan, metrics: emptyMetrics, sync: failSync }),
        refinementHistory: [],
        m64ArtifactIds: [],
        status: "BLOCKED",
        error: "LICENSE_UNKNOWN audio asset rejected before production",
      };
      this.savePlan(blockedRes.plan, blockedRes);
      return blockedRes;
    }

    // Bounded TTS concurrency gate
    while (this.activeTtsJobs >= this.maxConcurrentTtsJobs) {
      await new Promise((r) => setTimeout(r, 80));
    }

    const rawNarrationPath = path.join(outDir, "narration_raw.mp3");
    let synthOk = true;
    let synthErr: string | undefined;

    if (plan.narrationEnabled) {
      this.activeTtsJobs++;
      try {
        const ttsRes = await synthesizeNarrationReal({
          text: plan.pronunciationProfile.transformedPreviewText,
          language: plan.language,
          outMp3Path: rawNarrationPath,
          selectedProvider: plan.providerSelection.selectedProvider,
          voiceId: plan.providerSelection.selectedVoice?.voiceId,
          ratePercent: plan.pacingProfile.ratePercent,
          timeoutMs: opts?.timeoutMs,
          signal: opts?.signal,
        });
        plan.providerSelection.fallbackEvents.push(...ttsRes.fallbackEvents);
        if (ttsRes.providerUsed !== "none") {
          plan.providerSelection.selectedProvider = ttsRes.providerUsed;
          if (plan.providerSelection.selectedVoice) {
            plan.providerSelection.selectedVoice.measuredLatencyMs = ttsRes.measuredLatencyMs;
          }
        }
        synthOk = ttsRes.ok;
        synthErr = ttsRes.error;
      } finally {
        this.activeTtsJobs--;
      }
    }

    if (!synthOk) {
      const status = synthErr === "CANCELLED" ? "CANCELLED" : "FAILED";
      const failedRes: M78AudioExecutionResult = {
        plan: { ...plan, status: "FAILED" },
        artifacts: {
          rawNarrationPath: null,
          musicPath: null,
          sfxPaths: [],
          mixedAudioPath: null,
          srtPath: null,
          muxedMp4Path: null,
        },
        rawNarrationMetrics: null,
        mixedAudioMetrics: null,
        muxedMp4Metrics: null,
        syncReport: failSync,
        qualityReport: evaluateAudioQuality({ plan, metrics: emptyMetrics, sync: failSync }),
        refinementHistory: [],
        m64ArtifactIds: [],
        status,
        error: synthErr,
      };
      this.savePlan(failedRes.plan, failedRes);
      return failedRes;
    }

    const rawMetrics = await measureAudioFileReal(rawNarrationPath);

    // Refine authoritative timeline duration using measured TTS audio duration when narration is longer than initial estimate
    if (rawMetrics.durationSec > plan.durationSec) {
      const scale = (rawMetrics.durationSec + 0.8) / Math.max(1, plan.durationSec);
      plan.durationSec = Number((rawMetrics.durationSec + 0.8).toFixed(2));
      plan.timelineReferences.sceneBoundariesSec = plan.timelineReferences.sceneBoundariesSec.map((b) => ({
        ...b,
        startSec: Number((b.startSec * scale).toFixed(2)),
        endSec: Number((b.endSec * scale).toFixed(2)),
      }));
      plan.timelineReferences.subtitleCues = plan.timelineReferences.subtitleCues.map((c) => ({
        ...c,
        startSec: Number((c.startSec * scale).toFixed(2)),
        endSec: Number((c.endSec * scale).toFixed(2)),
      }));
      const updatedTimelineHash = crypto
        .createHash("sha256")
        .update(JSON.stringify(plan.timelineReferences.sceneBoundariesSec))
        .digest("hex")
        .slice(0, 16);
      this.planTimelineHashes.set(plan.id, updatedTimelineHash);
      // Distribute measured duration proportionally across pacing segments
      const totalEst = Math.max(
        0.5,
        plan.pacingProfile.segments.reduce((s, x) => s + x.estimatedDurationSec, 0)
      );
      let segCur = 0;
      plan.pacingProfile.segments = plan.pacingProfile.segments.map((seg) => {
        const md = Number(((seg.estimatedDurationSec / totalEst) * rawMetrics.durationSec).toFixed(2));
        const st = Number(segCur.toFixed(2));
        segCur += md;
        return {
          ...seg,
          measuredDurationSec: md,
          startSec: st,
          endSec: Number(segCur.toFixed(2)),
        };
      });
    } else {
      const totalEst = Math.max(
        0.5,
        plan.pacingProfile.segments.reduce((s, x) => s + x.estimatedDurationSec, 0)
      );
      plan.pacingProfile.segments = plan.pacingProfile.segments.map((seg) => ({
        ...seg,
        measuredDurationSec: Number(((seg.estimatedDurationSec / totalEst) * rawMetrics.durationSec).toFixed(2)),
      }));
    }

    // Write authoritative synchronized SRT subtitles
    const srtPath = writeSrtFile(plan.timelineReferences.subtitleCues, path.join(outDir, "subtitles.srt"));

    // Generate licensed procedural music bed if enabled
    let musicPath: string | null = null;
    if (plan.musicDirection.enabled) {
      musicPath = await generateProceduralMusicBed({
        profile: plan.musicDirection.profile,
        durationSec: plan.durationSec,
        fadeInSec: plan.musicDirection.fadeInSec,
        fadeOutSec: plan.musicDirection.fadeOutSec,
        outWavPath: path.join(outDir, "music_bed.wav"),
      });
    }

    // Generate licensed procedural SFX / sonification cues if enabled
    const sfxPaths: string[] = [];
    const sfxInputs: Array<{ path: string; startSec: number }> = [];
    if (plan.soundDesignDirection.enabled) {
      for (const cue of plan.soundDesignDirection.cues) {
        if (cue.startSec + cue.durationSec > plan.durationSec) continue;
        const p = await generateProceduralSfxCue(cue, path.join(outDir, `${cue.cueId}.wav`));
        sfxPaths.push(p);
        sfxInputs.push({ path: p, startSec: cue.startSec });
      }
    }

    // Mix multi-layer audio with bounded adaptive refinement loop
    const ext = plan.mixingProfile.codec === "libmp3lame" ? "mp3" : plan.mixingProfile.codec === "pcm_s16le" ? "wav" : "m4a";
    let currentMixPath = path.join(outDir, `mixed_v1.${ext}`);
    await mixAudioLayersReal({
      narrationPath: rawNarrationPath,
      musicPath,
      sfxFiles: sfxInputs,
      mixingProfile: plan.mixingProfile,
      targetDurationSec: plan.durationSec,
      outAudioPath: currentMixPath,
    });

    let mixedMetrics = await measureAudioFileReal(currentMixPath);
    let measuredVideoDurationSec: number | null = null;
    if (opts?.videoInputPath && fs.existsSync(opts.videoInputPath)) {
      const vProbe = await measureVideoDuration(opts.videoInputPath);
      measuredVideoDurationSec = vProbe;
    }

    let syncReport = evaluateSynchronization({
      plan,
      rawNarrationDurationSec: rawMetrics.durationSec,
      mixedAudioDurationSec: mixedMetrics.durationSec,
      measuredVideoDurationSec,
      silenceRatio: mixedMetrics.silenceRatio,
    });
    let qualityReport = evaluateAudioQuality({ plan, metrics: mixedMetrics, sync: syncReport });

    const refinementHistory: M78RefinementAttempt[] = [];
    const maxRetries = Math.max(0, Math.min(3, opts?.maxRefinementRetries ?? 2));
    let extraMusicAtten = 0;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      if (qualityReport.overallAutomatedStatus === "PASS") break;
      const defects = [...qualityReport.defects, ...qualityReport.warnings];
      if (defects.length === 0) break;

      const repairPlan: string[] = [];
      if (mixedMetrics.clipped) {
        plan.mixingProfile.maxTruePeakDbtp = Math.min(plan.mixingProfile.maxTruePeakDbtp, -2.0);
        repairPlan.push("Lower true-peak limiter ceiling to -2.0 dBTP to eliminate clipping");
      }
      if (qualityReport.mix.musicInterferenceCheck === "FAIL" || qualityReport.technical.loudnessCheck !== "PASS") {
        extraMusicAtten -= 4;
        repairPlan.push("Attenuate background music by additional -4dB and re-run EBU R128 loudnorm");
      }
      if (repairPlan.length === 0) {
        repairPlan.push("Re-master with conservative headroom (-2.0 dBTP) and verified sample rate");
      }

      const prevPath = currentMixPath;
      const nextPath = path.join(outDir, `mixed_v${attempt + 1}.${ext}`);
      await mixAudioLayersReal({
        narrationPath: rawNarrationPath,
        musicPath,
        sfxFiles: sfxInputs,
        mixingProfile: plan.mixingProfile,
        targetDurationSec: plan.durationSec,
        outAudioPath: nextPath,
        extraMusicAttenuationDb: extraMusicAtten,
      });

      mixedMetrics = await measureAudioFileReal(nextPath);
      syncReport = evaluateSynchronization({
        plan,
        rawNarrationDurationSec: rawMetrics.durationSec,
        mixedAudioDurationSec: mixedMetrics.durationSec,
        measuredVideoDurationSec,
        silenceRatio: mixedMetrics.silenceRatio,
      });
      qualityReport = evaluateAudioQuality({ plan, metrics: mixedMetrics, sync: syncReport });
      currentMixPath = nextPath;

      refinementHistory.push({
        attempt,
        defectsDetected: defects,
        repairPlan,
        preservedPreviousPath: prevPath,
        newOutputPath: nextPath,
        newStatus: qualityReport.overallAutomatedStatus,
        scriptMeaningUnchanged: true,
      });
    }

    // Optional real MP4 muxing when a visual video input is provided
    let muxedMp4Path: string | null = null;
    let muxedMp4Metrics: M78AudioExecutionResult["muxedMp4Metrics"] = null;
    if (opts?.videoInputPath && fs.existsSync(opts.videoInputPath)) {
      muxedMp4Path = path.join(outDir, "final_with_audio.mp4");
      // Loop/trim visual stream cleanly to match authoritative mixed audio timeline so AV drift ≈ 0s
      await execFileAsync(
        getFFmpegCommand(),
        [
          "-y",
          "-stream_loop",
          "-1",
          "-i",
          opts.videoInputPath,
          "-i",
          currentMixPath,
          "-t",
          String(mixedMetrics.durationSec),
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          `${plan.mixingProfile.bitrateKbps}k`,
          "-movflags",
          "+faststart",
          muxedMp4Path,
        ],
        { timeout: 60_000 }
      );
      muxedMp4Metrics = await probeMp4Metrics(muxedMp4Path);
      if (muxedMp4Metrics) {
        syncReport = evaluateSynchronization({
          plan,
          rawNarrationDurationSec: rawMetrics.durationSec,
          mixedAudioDurationSec: mixedMetrics.durationSec,
          measuredVideoDurationSec: muxedMp4Metrics.durationSec,
          silenceRatio: mixedMetrics.silenceRatio,
        });
        qualityReport = evaluateAudioQuality({ plan, metrics: mixedMetrics, sync: syncReport });
      }
    }

    // Register M6.4 artifacts + M6.5 traceability
    const m64ArtifactIds: string[] = [];
    try {
      const reg = getSharedM64Registry({ db: this.db } as any) as any;
      if (reg && typeof reg.registerArtifact === "function") {
        const planArt = reg.registerArtifact({
          job_id: plan.jobId,
          artifact_type: "m78_audio_direction_plan",
          producer: "m78_adaptive_audio_engine",
          content: JSON.stringify(plan, null, 2),
          mime_type: "application/json",
          metadata: {
            planId: plan.id,
            provider: plan.providerSelection.selectedProvider,
            voiceId: plan.providerSelection.selectedVoice?.voiceId || null,
            pronunciationDictVersion: plan.pronunciationProfile.dictionaryVersion,
          },
        });
        if (planArt?.artifact_id || planArt?.artifactId) {
          m64ArtifactIds.push(planArt.artifact_id || planArt.artifactId);
        }
      }
      const m65 = getSharedM65Engine({ db: this.db } as any) as any;
      if (m65 && typeof m65.registerSource === "function") {
        m65.registerSource({
          title: `M7.8 Audio Measurement — ${plan.topic}`,
          source_type: "internal_measurement",
          consulted: true,
        });
      }
    } catch {
      // Non-fatal if M6.4/M6.5 tables are not initialized on an in-memory unit-test DB
    }

    plan.status = qualityReport.overallAutomatedStatus === "FAIL" ? "FAILED" : "VALIDATED";
    const result: M78AudioExecutionResult = {
      plan,
      artifacts: {
        rawNarrationPath: plan.narrationEnabled ? rawNarrationPath : null,
        musicPath,
        sfxPaths,
        mixedAudioPath: currentMixPath,
        srtPath,
        muxedMp4Path,
      },
      rawNarrationMetrics: rawMetrics,
      mixedAudioMetrics: mixedMetrics,
      muxedMp4Metrics,
      syncReport,
      qualityReport,
      refinementHistory,
      m64ArtifactIds,
      status: qualityReport.overallAutomatedStatus === "FAIL" ? "PARTIAL" : "COMPLETED",
    };

    this.savePlan(plan, result);
    return result;
  }

  private savePlan(plan: M78AudioDirectionPlan, result: M78AudioExecutionResult | null): void {
    const now = new Date().toISOString();
    this.db.prepare(
      `INSERT INTO m78_audio_plans (id, job_id, topic, domain, language, status, plan_json, result_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET status=excluded.status, plan_json=excluded.plan_json, result_json=excluded.result_json, updated_at=excluded.updated_at`
    ).run(
      plan.id,
      plan.jobId,
      plan.topic,
      plan.domain,
      plan.language,
      plan.status,
      JSON.stringify(plan),
      result ? JSON.stringify(result) : null,
      plan.createdAt,
      now
    );
  }

  listPlans(limit = 30): Array<{
    id: string;
    jobId: string;
    topic: string;
    domain: string;
    language: string;
    status: string;
    createdAt: string;
  }> {
    const rows = this.db
      .prepare(
        `SELECT id, job_id as jobId, topic, domain, language, status, created_at as createdAt
         FROM m78_audio_plans ORDER BY updated_at DESC LIMIT ?`
      )
      .all(Math.max(1, Math.min(100, limit))) as Array<{
      id: string;
      jobId: string;
      topic: string;
      domain: string;
      language: string;
      status: string;
      createdAt: string;
    }>;
    return rows;
  }

  getPlanById(id: string): {
    plan: M78AudioDirectionPlan;
    result: M78AudioExecutionResult | null;
  } | null {
    const row = this.db
      .prepare(`SELECT plan_json, result_json FROM m78_audio_plans WHERE id = ?`)
      .get(id) as { plan_json: string; result_json: string | null } | undefined;
    if (!row) return null;
    return {
      plan: JSON.parse(row.plan_json) as M78AudioDirectionPlan,
      result: row.result_json ? (JSON.parse(row.result_json) as M78AudioExecutionResult) : null,
    };
  }
}

async function measureVideoDuration(videoPath: string): Promise<number | null> {
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      videoPath,
    ]);
    const n = Number(String(stdout).trim());
    return Number.isFinite(n) && n > 0 ? Number(n.toFixed(3)) : null;
  } catch {
    return null;
  }
}

async function probeMp4Metrics(
  mp4Path: string
): Promise<M78AudioExecutionResult["muxedMp4Metrics"]> {
  if (!fs.existsSync(mp4Path)) return null;
  try {
    const { stdout } = await execFileAsync(getFFprobeCommand(), [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,codec_name,width,height:format=duration",
      "-of",
      "json",
      mp4Path,
    ]);
    const parsed = JSON.parse(stdout) as {
      streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
      format?: { duration?: string };
    };
    const v = parsed.streams?.find((s) => s.codec_type === "video");
    const a = parsed.streams?.find((s) => s.codec_type === "audio");
    const stat = fs.statSync(mp4Path);
    return {
      filePath: mp4Path,
      fileSizeBytes: stat.size,
      sha256: sha256File(mp4Path) || "",
      videoCodec: v?.codec_name ?? null,
      audioCodec: a?.codec_name ?? null,
      durationSec: Number(Number(parsed.format?.duration || 0).toFixed(3)),
      width: v?.width ?? null,
      height: v?.height ?? null,
    };
  } catch {
    return null;
  }
}

const sharedM78Cache = new WeakMap<DatabaseSync, AdaptiveAudioEngine>();
let fallbackM78Engine: AdaptiveAudioEngine | null = null;
export function getSharedM78Engine(opts?: { db?: DatabaseSync }): AdaptiveAudioEngine {
  if (opts?.db) {
    let eng = sharedM78Cache.get(opts.db);
    if (!eng) {
      eng = new AdaptiveAudioEngine({ db: opts.db });
      sharedM78Cache.set(opts.db, eng);
    }
    return eng;
  }
  if (!fallbackM78Engine) fallbackM78Engine = new AdaptiveAudioEngine();
  return fallbackM78Engine;
}
