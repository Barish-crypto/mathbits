/**
 * M7.8 — Universal Adaptive Audio Intelligence Engine (`m7.8.v1`).
 * Canonical types for AudioDirectionPlan, capability-aware voice selection,
 * scientific pronunciation, adaptive pacing, licensed music/SFX/sonification,
 * multi-layer mixing, authoritative timeline sync, accessibility, QC & bounded refinement.
 */

export const M78_SCHEMA_VERSION = "m7.8.v1" as const;

export type M78CapabilityStatus =
  | "AVAILABLE"
  | "UNSUPPORTED"
  | "NOT_CONFIGURED"
  | "BLOCKED";

export type M78QcStatus =
  | "PASS"
  | "WARNING"
  | "FAIL"
  | "NOT_VERIFIED"
  | "NOT_AVAILABLE"
  | "NOT_APPLICABLE";

export type M78DeliveryProfile =
  | "neutral_educational"
  | "scientific_documentary"
  | "conversational_explanation"
  | "curious_discovery"
  | "calm_instructional"
  | "dramatic_documentary"
  | "technical_lecture"
  | "childrens_educational"
  | "mathematical_explanation"
  | "experimental_guide";

export type M78MusicProfile =
  | "minimal_ambient"
  | "documentary"
  | "cinematic_orchestral"
  | "scientific_technology"
  | "calm_educational"
  | "experimental"
  | "curious_exploration"
  | "historical"
  | "tension_and_discovery"
  | "no_music";

export type M78SfxCategory =
  | "ui_interaction"
  | "scientific_mechanism"
  | "physical_movement"
  | "environmental_ambience"
  | "laboratory_atmosphere"
  | "machinery"
  | "space_ambience"
  | "data_visualization_event"
  | "mathematical_transformation_cue"
  | "transition_sound"
  | "impact_and_reveal";

export type M78AudioLayerKind =
  | "primary_narration"
  | "secondary_narration"
  | "background_music"
  | "environmental_ambience"
  | "sound_effects"
  | "simulation_sonification"
  | "transition_effects"
  | "accessibility_audio";

export type M78MixingProfileId =
  | "educational_standard"
  | "documentary"
  | "cinematic"
  | "technical_lecture"
  | "short_form"
  | "voice_only"
  | "accessibility_focused";

export type M78LicenseStatus =
  | "PROJECT_OWNED_GENERATED"
  | "VERIFIED_LICENSE"
  | "PUBLIC_DOMAIN_VERIFIED"
  | "USER_PROVIDED_PERMITTED"
  | "LICENSE_UNKNOWN";

export type M78SoundNature =
  | "sonification"
  | "illustrative_non_literal"
  | "procedural_musical_bed"
  | "literal_recording";

export interface M78DecisionRecord {
  key: string;
  choice: string;
  reason: string;
  capabilityStatus: M78CapabilityStatus;
}

export interface M78VoiceMetadata {
  provider: "edge_tts" | "sapi_tts";
  voiceId: string;
  language: string;
  locale: string;
  gender?: string;
  supportedFormats: string[];
  availability: M78CapabilityStatus;
  configurationStatus: "CONFIGURED" | "NOT_CONFIGURED" | "OFFLINE_LOCAL";
  measuredLatencyMs: number | null;
  limitations: string[];
}

export interface M78ProviderFallbackEvent {
  attemptedProvider: string;
  attemptedVoiceId?: string;
  reason: string;
  fallbackToProvider: string | null;
  timestamp: string;
}

export interface M78PronunciationEntry {
  originalTerm: string;
  spokenForm: string;
  language: string;
  locale: string;
  domain: string;
  context: string;
  pronunciationSource: "domain_lexicon_rule" | "provider_default" | "user_override";
  confidence: number;
  verificationStatus: "RULE_VERIFIED" | "NEEDS_HUMAN_REVIEW" | "UNVERIFIED";
  ambiguous?: boolean;
  notes?: string;
}

export interface M78PronunciationPlan {
  dictionaryVersion: string;
  language: string;
  appliedEntries: M78PronunciationEntry[];
  ambiguousEntries: M78PronunciationEntry[];
  reviewRequired: boolean;
  providerSupportsOverrides: boolean;
  transformedPreviewText: string;
  factualMeaningPreserved: boolean;
}

export interface M78PacingSegment {
  segmentId: string;
  beatIndex: number;
  beatKind:
    | "normal_explanation"
    | "slow_technical_explanation"
    | "emphasis"
    | "short_pause"
    | "long_pause"
    | "chapter_transition"
    | "formula_reading"
    | "important_conclusion";
  text: string;
  wordCount: number;
  technicalTermCount: number;
  hasFormula: boolean;
  targetRatePercent: number;
  prePauseSec: number;
  postPauseSec: number;
  estimatedDurationSec: number;
  measuredDurationSec: number | null;
  startSec: number;
  endSec: number;
}

export interface M78PacingProfile {
  baseWpm: number;
  effectiveWpm: number;
  ratePercent: number;
  comprehensionPauseTotalSec: number;
  segments: M78PacingSegment[];
  warnings: string[];
}

export interface M78MusicDirection {
  profile: M78MusicProfile;
  enabled: boolean;
  deliberateNoMusic: boolean;
  reason: string;
  assetProvider: "ffmpeg_local" | "none" | "external_unverified";
  assetId: string | null;
  licenseStatus: M78LicenseStatus;
  distributionApproved: boolean;
  loopHandling: "exact_duration_procedural" | "loop_crossfade" | "none";
  fadeInSec: number;
  fadeOutSec: number;
  crossfadeSec: number;
  baseVolumeDb: number;
  duckUnderNarrationDb: number;
}

export interface M78SoundCue {
  cueId: string;
  category: M78SfxCategory;
  nature: M78SoundNature;
  purpose: string;
  honestDisclosure: string;
  triggerEvent: string;
  startSec: number;
  durationSec: number;
  gainDb: number;
  fadeInSec: number;
  fadeOutSec: number;
  frequencyHz?: number;
  licenseStatus: M78LicenseStatus;
  distributionApproved: boolean;
}

export interface M78SoundDesignDirection {
  enabled: boolean;
  cues: M78SoundCue[];
  sonificationCount: number;
  illustrativeCount: number;
  literalRecordingCount: number;
  scientificHonestyNote: string;
}

export interface M78AudioLayerSegment {
  segmentId: string;
  layer: M78AudioLayerKind;
  assetRef: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  gainDb: number;
  fadeInSec: number;
  fadeOutSec: number;
  pan: number;
  duckingEnabled: boolean;
  triggerCondition: string;
  provenance: string;
  licenseStatus: M78LicenseStatus;
  validationStatus: M78QcStatus;
}

export interface M78MixingProfile {
  profileId: M78MixingProfileId;
  targetIntegratedLufs: number;
  maxTruePeakDbtp: number;
  sampleRateHz: number;
  channels: number;
  codec: "aac" | "libmp3lame" | "pcm_s16le";
  bitrateKbps: number;
  narrationPriorityDb: number;
  musicDuckingDb: number;
  sfxMaxGainDb: number;
  preserveHeadroom: boolean;
  avoidAggressiveCompression: boolean;
}

export interface M78MasteringProfile {
  loudnessStandard: "EBU_R128_EDUCATIONAL" | "WEB_STEREO_MINUS_16_LUFS";
  targetLufs: number;
  loudnessToleranceLu: number;
  truePeakCeilingDbtp: number;
  measuredComplianceRequired: boolean;
}

export interface M78AccessibilityProfile {
  clearNarration: boolean;
  consistentVolume: boolean;
  speechFriendlyMix: boolean;
  subtitleAlignmentEnabled: boolean;
  audioDescriptionEnabled: boolean;
  audioDescriptionStatus: M78CapabilityStatus;
  audioDescriptionCues: Array<{ startSec: number; endSec: number; description: string }>;
  reducedBackgroundEffects: boolean;
  voiceOnlyMode: boolean;
  fullAccessibilityComplianceClaimed: false;
  limitations: string[];
}

export interface M78AudioDirectionPlan {
  id: string;
  schemaVersion: typeof M78_SCHEMA_VERSION;
  version: number;
  jobId: string;
  topicId: string;
  topic: string;
  domain: string;
  narrativePlanId: string | null;
  targetAudience: string;
  language: string;
  locale: string;
  durationSec: number;
  narrationEnabled: boolean;
  narrationStyle: M78DeliveryProfile;
  voicePersona: {
    role: string;
    tone: string;
    expressiveness: "neutral" | "measured" | "warm" | "enthusiastic";
    scientificRestraintEnforced: boolean;
  };
  deliveryStyle: string;
  pacingProfile: M78PacingProfile;
  pronunciationProfile: M78PronunciationPlan;
  musicDirection: M78MusicDirection;
  soundDesignDirection: M78SoundDesignDirection;
  audioLayers: M78AudioLayerSegment[];
  timelineReferences: {
    authoritativeTimelineSource: "m4_storyboard" | "m77_narrative" | "m78_standalone_timeline";
    sceneCount: number;
    sceneBoundariesSec: Array<{ sceneId: string; startSec: number; endSec: number; label: string }>;
    subtitleCues: Array<{ index: number; startSec: number; endSec: number; text: string }>;
    visualEventCount: number;
    simulationEventCount: number;
  };
  mixingProfile: M78MixingProfile;
  masteringProfile: M78MasteringProfile;
  accessibilityRequirements: M78AccessibilityProfile;
  providerSelection: {
    requestedProvider?: string;
    selectedProvider: "edge_tts" | "sapi_tts" | "none";
    selectedVoice: M78VoiceMetadata | null;
    fallbackChain: string[];
    fallbackEvents: M78ProviderFallbackEvent[];
    capabilityStatus: M78CapabilityStatus;
  };
  resourceRequirements: {
    executionDevice: "cpu_local";
    gpuAccelerationClaimed: false;
    maxConcurrentTtsJobs: number;
    estimatedDiskMb: number;
  };
  validationRequirements: {
    ffprobeRequired: true;
    loudnessMeasurementRequired: true;
    clippingCheckRequired: true;
    silenceCheckRequired: true;
    timelineSyncRequired: true;
    humanListeningReviewRequiredForNaturalness: true;
    lipSyncValidationSupported: false;
  };
  decisions: M78DecisionRecord[];
  confidence: number;
  limitations: string[];
  status: "PLANNED" | "SYNTHESIZED" | "VALIDATED" | "BLOCKED" | "FAILED";
  createdAt: string;
}

export interface M78AudioRequest {
  topic: string;
  topicId?: string;
  jobId?: string;
  domain?: string;
  audience?: string;
  language?: string;
  durationSec?: number;
  narrativePlanId?: string;
  scriptText?: string;
  scenes?: Array<{
    sceneId: string;
    label: string;
    narration: string;
    startSec?: number;
    durationSec: number;
    visualEvent?: string;
    simulationEvent?: string;
    audioDescription?: string;
  }>;
  controls?: M78CreateAudioControls;
}

export interface M78CreateAudioControls {
  narrationEnabled?: boolean;
  language?: string;
  preferredProvider?: "auto" | "edge_tts" | "sapi_tts";
  voiceId?: string;
  narrationStyle?: M78DeliveryProfile;
  speechPace?: "slow" | "normal" | "brisk";
  pronunciationProfile?: "scientific_strict" | "standard" | "custom";
  backgroundMusicEnabled?: boolean;
  musicStyle?: M78MusicProfile;
  soundEffectsEnabled?: boolean;
  audioDescriptionEnabled?: boolean;
  voiceOnlyMode?: boolean;
  audioQualityProfile?: M78MixingProfileId;
}

export interface M78MeasuredAudioMetrics {
  filePath: string;
  fileExists: boolean;
  fileSizeBytes: number;
  sha256: string | null;
  codec: string | null;
  sampleRateHz: number | null;
  channels: number | null;
  bitrateKbps: number | null;
  durationSec: number;
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  meanVolumeDb: number | null;
  maxVolumeDb: number | null;
  clipped: boolean;
  silenceSec: number;
  silenceRatio: number;
  corrupted: boolean;
  measurementMethod: "ffprobe_ffmpeg_ebur128_volumedetect_silencedetect";
}

export interface M78SyncCheckItem {
  checkName: string;
  estimatedSec: number;
  measuredSec: number;
  diffSec: number;
  toleranceSec: number;
  toleranceRationale: string;
  validationMethod: string;
  verdict: M78QcStatus;
  detail: string;
}

export interface M78SynchronizationReport {
  authoritativeTimelineSec: number;
  measuredAudioSec: number;
  measuredVideoSec: number | null;
  avDriftSec: number | null;
  subtitleMaxDriftSec: number;
  narrationTruncated: boolean;
  narrationOverlapsDetected: number;
  narrationExtendsPastVisual: boolean;
  unexpectedSilenceDetected: boolean;
  checks: M78SyncCheckItem[];
  overallStatus: M78QcStatus;
}

export interface M78AudioQualityReport {
  planId: string;
  technical: {
    codecCheck: M78QcStatus;
    sampleRateCheck: M78QcStatus;
    channelCheck: M78QcStatus;
    clippingCheck: M78QcStatus;
    loudnessCheck: M78QcStatus;
    silenceCheck: M78QcStatus;
    corruptionCheck: M78QcStatus;
    truncationCheck: M78QcStatus;
  };
  speech: {
    pronunciationAutomatedRuleCheck: M78QcStatus;
    pronunciationHumanReview: M78QcStatus;
    intelligibilityHumanReview: M78QcStatus;
    pacingMeasuredCheck: M78QcStatus;
    naturalnessHumanReview: M78QcStatus;
    voiceConsistencyCheck: M78QcStatus;
    asrWordCompletenessCheck: M78QcStatus;
  };
  synchronization: {
    narrationSubtitleCheck: M78QcStatus;
    narrationVisualCheck: M78QcStatus;
    sfxEventCheck: M78QcStatus;
    avDriftCheck: M78QcStatus;
  };
  mix: {
    narrationDominanceCheck: M78QcStatus;
    musicInterferenceCheck: M78QcStatus;
    effectBalanceCheck: M78QcStatus;
    transitionSmoothnessCheck: M78QcStatus;
    licenseRightsCheck: M78QcStatus;
  };
  artifactVerificationFlags: {
    fileIntegrityVerified: boolean;
    audioTechnicallyValidated: boolean;
    pronunciationReviewed: boolean;
    humanListeningReviewed: false;
    distributionRightsVerified: boolean;
  };
  overallAutomatedStatus: M78QcStatus;
  defects: string[];
  warnings: string[];
}

export interface M78RefinementAttempt {
  attempt: number;
  defectsDetected: string[];
  repairPlan: string[];
  preservedPreviousPath: string | null;
  newOutputPath: string | null;
  newStatus: M78QcStatus;
  scriptMeaningUnchanged: true;
}

export interface M78AudioExecutionResult {
  plan: M78AudioDirectionPlan;
  artifacts: {
    rawNarrationPath: string | null;
    musicPath: string | null;
    sfxPaths: string[];
    mixedAudioPath: string | null;
    srtPath: string | null;
    muxedMp4Path: string | null;
  };
  rawNarrationMetrics: M78MeasuredAudioMetrics | null;
  mixedAudioMetrics: M78MeasuredAudioMetrics | null;
  muxedMp4Metrics: {
    filePath: string;
    fileSizeBytes: number;
    sha256: string;
    videoCodec: string | null;
    audioCodec: string | null;
    durationSec: number;
    width: number | null;
    height: number | null;
  } | null;
  syncReport: M78SynchronizationReport;
  qualityReport: M78AudioQualityReport;
  refinementHistory: M78RefinementAttempt[];
  m64ArtifactIds: string[];
  status: "COMPLETED" | "PARTIAL" | "BLOCKED" | "FAILED" | "CANCELLED";
  error?: string;
}
