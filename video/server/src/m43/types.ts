/**
 * M4.3 Universal Topic-to-Video Orchestrator — Typed Contracts.
 * Preserves M1–M4.2 without duplicating existing registries or pipelines.
 */
import type { DomainCapabilityStatus, DomainId } from "../domains/types.js";
import type { M44DirectorOverrides } from "../m44/scientificMotionExtra.js";

export type M43StageId =
  | "topic_understanding"
  | "domain_detection"
  | "research_plan"
  | "source_collection"
  | "knowledge_validation"
  | "video_concept"
  | "educational_script"
  | "storyboard"
  | "domain_visualization"
  | "animation_simulation"
  | "narration_audio"
  | "subtitle_generation"
  | "timeline_synchronization"
  | "video_rendering"
  | "automated_qc"
  | "final_video_package";

export const M43_STAGE_ORDER: readonly M43StageId[] = [
  "topic_understanding",
  "domain_detection",
  "research_plan",
  "source_collection",
  "knowledge_validation",
  "video_concept",
  "educational_script",
  "storyboard",
  "domain_visualization",
  "animation_simulation",
  "narration_audio",
  "subtitle_generation",
  "timeline_synchronization",
  "video_rendering",
  "automated_qc",
  "final_video_package",
] as const;

export const M43_STAGE_DEPENDENCIES: Record<M43StageId, readonly M43StageId[]> = {
  topic_understanding: [],
  domain_detection: ["topic_understanding"],
  research_plan: ["domain_detection"],
  source_collection: ["research_plan"],
  knowledge_validation: ["source_collection"],
  video_concept: ["knowledge_validation"],
  educational_script: ["video_concept"],
  storyboard: ["educational_script"],
  domain_visualization: ["storyboard"],
  animation_simulation: ["domain_visualization"],
  narration_audio: ["educational_script"],
  subtitle_generation: ["narration_audio"],
  timeline_synchronization: ["storyboard", "animation_simulation", "narration_audio", "subtitle_generation"],
  video_rendering: ["timeline_synchronization"],
  automated_qc: ["video_rendering"],
  final_video_package: ["automated_qc"],
};

export type M43StageStatus =
  | "PENDING"
  | "READY"
  | "RUNNING"
  | "COMPLETED"
  | "PARTIAL"
  | "FAILED"
  | "SKIPPED"
  | "CANCELLED"
  | "NOT_VERIFIED";

export type M43JobStatus =
  | "PENDING"
  | "RUNNING"
  | "COMPLETED"
  | "PARTIAL"
  | "FAILED"
  | "CANCELLED"
  | "UNSUPPORTED"
  | "NOT_VERIFIED";

export type M43ArtifactType =
  | "research_report"
  | "evidence_manifest"
  | "scientific_claims"
  | "script"
  | "storyboard"
  | "domain_model"
  | "simulation_states"
  | "visualization_frames"
  | "audio"
  | "subtitles"
  | "timeline"
  | "intermediate_clip"
  | "final_mp4"
  | "qc_report"
  | "traceability_manifest"
  | "final_package";

export type M43ClaimStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "DISPUTED"
  | "UNVERIFIED"
  | "CONTRADICTED"
  | "NOT_APPLICABLE";

export type M43QualityVerdict = "PASS" | "WARNING" | "FAILED" | "NOT_VERIFIED";

export type M43ExecutionMode = "sequential" | "parallel_safe";

export type M43Orientation = "vertical_9x16" | "landscape_16x9";

export interface M43PipelineConfig {
  executionMode: M43ExecutionMode;
  maxRetriesPerStage: number;
  width: number;
  height: number;
  fps: number;
  audioSampleRate: number;
  audioMode: "voice_and_music" | "music_only";
  /** When false, runs deterministic planning/artifacts without invoking FFmpeg/TTS (unit tests). */
  runMediaRender: boolean;
  /** Visual rendering engine: legacy M4.2 lavfi or M4.4 Universal Cinematic 2D/3D Engine. */
  renderEngine?: "m42_lavfi" | "m44_cinematic";
  /** Optional M4.5 AI Director overrides for multi-variant generation & autonomous refinement. */
  directorOverrides?: M44DirectorOverrides;
  knowledgeDir?: string;
}

export interface M43CreateJobInput {
  topic: string;
  language?: string;
  targetAudience?: string;
  orientation?: M43Orientation;
  targetDurationSec?: number;
  config?: Partial<M43PipelineConfig>;
}

export interface M43StageValidation {
  ok: boolean;
  warnings: string[];
  errors: string[];
}

export interface M43StageRecord {
  stageId: M43StageId;
  status: M43StageStatus;
  dependencies: M43StageId[];
  startedAt: string | null;
  endedAt: string | null;
  durationMs: number | null;
  attempts: number;
  maxRetries: number;
  inputSummary: Record<string, unknown>;
  outputSummary: Record<string, unknown>;
  artifactIds: string[];
  error: string | null;
  validation: M43StageValidation | null;
}

export interface M43ArtifactRecord {
  artifactId: string;
  jobId: string;
  type: M43ArtifactType;
  version: number;
  filePath: string;
  sha256: string;
  sizeBytes: number;
  producedByStage: M43StageId;
  dependencies: string[];
  createdAt: string;
  metadata: Record<string, unknown>;
}

export interface M43SourceReference {
  sourceId: string;
  title: string;
  sourceType: "textbook" | "peer_reviewed" | "encyclopedia" | "specification" | "computational_derivation" | "other";
  urlOrRef: string;
  consulted: boolean;
  notes?: string;
}

export interface M43ScientificClaim {
  claimId: string;
  claimText: string;
  domain: DomainId | "general";
  sourceReferences: string[];
  evidenceType: "mathematical_derivation" | "computational_simulation" | "textbook_consensus" | "conceptual_model" | "empirical" | "none";
  confidence: number;
  verificationStatus: M43ClaimStatus;
  isIdealizedModel: boolean;
  assumptions: string[];
  excludeFromNarration: boolean;
  relatedScriptSegmentId: string | null;
  relatedStoryboardSceneId: string | null;
  relatedVisualizationRef: string | null;
}

export interface M43SubtitleCue {
  cueId: string;
  sceneId: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface M43TimelineScene {
  sceneId: string;
  index: number;
  narrativePurpose: "hook" | "definition" | "mechanism" | "example" | "insight" | "summary";
  startSec: number;
  endSec: number;
  durationSec: number;
  narrationText: string;
  subtitleCues: M43SubtitleCue[];
  visualConcept: string;
  domainStateRefs: string[];
  animationInstructions: string;
  cameraInstructions: string;
  transition: "cut" | "fade" | "none";
  evidenceClaimIds: string[];
}

export interface M43AuthoritativeTimeline {
  version: "m4.3";
  jobId: string;
  language: string;
  totalDurationSec: number;
  fps: number;
  scenes: M43TimelineScene[];
  subtitles: M43SubtitleCue[];
}

export interface M43TraceabilityLink {
  sourceIds: string[];
  claimId: string;
  verificationStatus: M43ClaimStatus;
  scriptSegmentId: string | null;
  storyboardSceneId: string | null;
  visualizationRef: string | null;
  timelineWindowSec: [number, number] | null;
}

export interface M43TraceabilityManifest {
  version: "m4.3";
  jobId: string;
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  knowledgeStorePath: string | null;
  sources: M43SourceReference[];
  claims: M43ScientificClaim[];
  contradictions: Array<{ claimA: string; claimB: string; note: string }>;
  links: M43TraceabilityLink[];
  generatedAt: string;
}

export interface M43QualityCheck {
  id: string;
  category: "video" | "audio" | "subtitles" | "scientific" | "timeline" | "human";
  status: M43QualityVerdict;
  detail: string;
  automated: boolean;
}

export interface M43QualityReport {
  version: "m4.3";
  jobId: string;
  outputPath: string | null;
  checks: M43QualityCheck[];
  /** Strictly automated technical/scientific checks only. */
  automatedVerdict: M43QualityVerdict;
  /** Includes mandatory human NOT_VERIFIED checks — technical PASS never implies educational PASS. */
  overallVerdict: M43QualityVerdict;
  warnings: string[];
  failures: string[];
  notVerifiedItems: string[];
  ffprobe: Record<string, unknown> | null;
  generatedAt: string;
}

export interface M43DomainCapabilityInfo {
  domainId: DomainId;
  domainName: string;
  capability: DomainCapabilityStatus;
  supportedConcepts: string[];
  conceptStatus: Record<string, DomainCapabilityStatus>;
  limitations: string[];
  testCoverage: string;
  liveVideoValidationStatus: "VALIDATED_M43" | "VALIDATED_M42" | "PARTIAL" | "NOT_VERIFIED" | "UNSUPPORTED";
}

export interface M43UnsupportedResult {
  supported: false;
  topic: string;
  normalizedTopic: string;
  detectedDomain: DomainId | null;
  reason: string;
  supportedDomains: Array<{ domainId: DomainId; implementedConcepts: string[] }>;
}

export interface M43FinalVideoMetadata {
  mp4Path: string;
  sha256: string;
  sizeBytes: number;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  videoCodec: string;
  audioCodec: string | null;
  audioSampleRate: number | null;
  bitrateKbps: number | null;
}

export interface M43JobRecord {
  jobId: string;
  status: M43JobStatus;
  originalTopic: string;
  normalizedTopic: string;
  language: string;
  targetAudience: string;
  orientation: M43Orientation;
  targetDurationSec: number;
  domainId: DomainId | null;
  conceptId: string | null;
  capabilityStatus: DomainCapabilityStatus | "NOT_VERIFIED" | null;
  workDir: string;
  config: M43PipelineConfig;
  stages: Record<M43StageId, M43StageRecord>;
  artifacts: M43ArtifactRecord[];
  evidenceRefs: string[];
  validationSummary: {
    scientificOk: boolean | null;
    timelineOk: boolean | null;
    automatedQcVerdict: M43QualityVerdict | null;
    overallQcVerdict: M43QualityVerdict | null;
    warnings: string[];
    limitations: string[];
  };
  finalVideo: M43FinalVideoMetadata | null;
  error: string | null;
  cancelRequested: boolean;
  executionModeLabel: "local_deterministic" | "mock";
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}
