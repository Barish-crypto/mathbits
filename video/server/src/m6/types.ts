/**
 * M6 — Universal Knowledge-to-Video Operating System (v6.0)
 * Core OS-level type contracts covering Phases B–M.
 */
import type { DomainId, DomainCapabilityStatus } from "../domains/types.js";
import type {
  M5AutonomousRunRecord,
  M5IndependentQaReport,
  M5QaVerdict,
} from "../m5/types.js";

// ── Phase B: Unified Job Control Plane ──────────────────────────────────────

export type M6PrimaryJobStatus =
  | "CREATED"
  | "VALIDATING"
  | "PLANNING"
  | "RESEARCHING"
  | "KNOWLEDGE_VALIDATION"
  | "PRODUCTION_PLANNING"
  | "PRODUCING"
  | "RENDERING"
  | "QUALITY_CONTROL"
  | "COMPLETED";

export type M6AlternativeJobStatus =
  | "WAITING_FOR_RESOURCE"
  | "WAITING_FOR_APPROVAL"
  | "PAUSED"
  | "CANCELLING"
  | "CANCELLED"
  | "FAILED"
  | "BLOCKED"
  | "PARTIAL";

export type M6JobStatus = M6PrimaryJobStatus | M6AlternativeJobStatus;

export type M6JobPriority = "low" | "normal" | "high" | "urgent";

export interface M6JobAuditEvent {
  eventId: string;
  timestamp: string;
  jobId: string;
  actor: string;
  action: string;
  fromStatus: M6JobStatus | null;
  toStatus: M6JobStatus | null;
  detail: string;
}

export interface M6JobCheckpoint {
  stage: string;
  status: "COMPLETED" | "FAILED" | "SKIPPED" | "CANCELLED";
  timestamp: string;
  durationMs: number;
  artifactIds: string[];
  error?: string;
}

export interface M6JobRecord {
  version: "m6.0";
  jobId: string;
  ownerId: string;
  idempotencyKey: string | null;
  topic: string;
  language: string;
  orientation: "vertical_9x16" | "landscape_16x9";
  targetDurationSec: number;
  priority: M6JobPriority;
  status: M6JobStatus;
  domainId: DomainId | null;
  conceptId: string | null;
  templateId: string | null;
  workflowVersion: string;
  workDir: string;
  isolatedTempDir: string;
  artifactIds: string[];
  checkpoints: M6JobCheckpoint[];
  strategyDecision: M6StrategySelectionDecision | null;
  traceabilityId: string | null;
  m5JobId: string | null;
  finalVideo: M5AutonomousRunRecord["finalVideo"];
  independentQaVerdict: M5QaVerdict | null;
  humanReviewStatus: "NOT_VERIFIED";
  queueWaitMs: number;
  executionDurationMs: number;
  retryCount: number;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

// ── Phase C: Universal DAG Workflow Engine ──────────────────────────────────

export interface M6WorkflowNode {
  nodeId: string;
  name: string;
  inputContract: string;
  outputContract: string;
  dependencies: string[];
  executionMode: "sequential" | "parallel_eligible";
  timeoutMs: number;
  retryPolicy: { maxAttempts: number; backoffMs: number; retryPermanentScientificFailure: false };
  resourceRequirements: { cpuUnits: number; ramMb: number; requiresRenderSlot?: boolean };
  failureBehavior: "fail_workflow" | "mark_partial" | "block_workflow";
  validationRules: string[];
  condition?: (ctx: Record<string, unknown>) => boolean;
}

export interface M6WorkflowDefinition {
  workflowId: string;
  version: string;
  description: string;
  nodes: M6WorkflowNode[];
}

export interface M6WorkflowNodeResult {
  nodeId: string;
  status: "COMPLETED" | "SKIPPED" | "FAILED" | "CANCELLED" | "COMPENSATED";
  attempts: number;
  startedAt: string;
  endedAt: string;
  durationMs: number;
  output?: unknown;
  error?: string;
}

export interface M6WorkflowRunResult {
  workflowId: string;
  workflowVersion: string;
  jobId: string;
  waves: string[][];
  nodeResults: Record<string, M6WorkflowNodeResult>;
  status: "COMPLETED" | "FAILED" | "BLOCKED" | "CANCELLED" | "PARTIAL";
  compensatedNodes: string[];
  totalDurationMs: number;
}

// ── Phase D: Resource Scheduler ─────────────────────────────────────────────

export interface M6HostResourceSnapshot {
  capturedAt: string;
  cpuCores: number;
  totalRamMb: number;
  freeRamMb: number;
  usedRamMb: number;
  processRssMb: number;
  gpuAvailable: false;
  gpuNote: "CPU-only local execution; GPU acceleration UNSUPPORTED";
}

export interface M6ResourceBudgetConfig {
  maxConcurrentJobs: number;
  maxConcurrentRenders: number;
  maxQueueDepth: number;
  minFreeRamMb: number;
}

export interface M6ResourceLease {
  leaseId: string;
  jobId: string;
  kind: "job" | "render";
  priority: M6JobPriority;
  acquiredAt: string;
  waitMs: number;
}

export interface M6SchedulerSnapshot {
  config: M6ResourceBudgetConfig;
  host: M6HostResourceSnapshot;
  activeJobLeases: M6ResourceLease[];
  activeRenderLeases: M6ResourceLease[];
  queuedJobCount: number;
  queuedRenderCount: number;
  totalCompletedLeases: number;
  totalRejectedBackpressure: number;
}

// ── Phase E: Universal Artifact Registry ────────────────────────────────────

export type M6ArtifactType =
  | "research_document"
  | "source_reference"
  | "scientific_claim"
  | "knowledge_graph"
  | "explanation_plan"
  | "script"
  | "storyboard"
  | "scene_graph"
  | "animation_spec"
  | "audio"
  | "subtitles"
  | "rendered_clip"
  | "final_mp4"
  | "qc_report"
  | "traceability_graph"
  | "experiment_result";

export interface M6ArtifactRecord {
  artifactId: string;
  logicalKey: string;
  type: M6ArtifactType;
  version: number;
  jobId: string;
  ownerId: string;
  producer: string;
  createdAt: string;
  contentHash: string; // SHA256
  sizeBytes: number;
  filePath: string;
  deduplicatedFromArtifactId: string | null;
  dependencies: string[];
  validationStatus: "VALID" | "INVALID" | "UNVERIFIED";
  provenance: string;
  retentionClass: "permanent" | "standard" | "ephemeral";
}

// ── Phase F: Knowledge & Video Traceability ─────────────────────────────────

export interface M6SceneTraceRecord {
  sceneId: string;
  segmentIndex: number;
  title: string;
  concepts: string[];
  claimIds: string[];
  sourceIds: string[];
  explanationMethod: string;
  visualRepresentation: string;
  validationStatus: "VERIFIED" | "PARTIALLY_VERIFIED" | "UNSUPPORTED_CLAIM_FLAGGED";
  unsupportedReasons: string[];
}

export interface M6TraceabilityGraph {
  version: "m6.0";
  traceabilityId: string;
  jobId: string;
  topic: string;
  domainId: DomainId | null;
  conceptId: string | null;
  chainStages: [
    "SOURCE",
    "EVIDENCE",
    "SCIENTIFIC_CLAIM",
    "KNOWLEDGE_CONCEPT",
    "EXPLANATION",
    "SCRIPT",
    "STORYBOARD",
    "SCENE",
    "VISUALIZATION",
    "FINAL_VIDEO",
  ];
  sources: Array<{ sourceId: string; title: string; consulted: boolean }>;
  claims: Array<{ claimId: string; claimText: string; verificationStatus: string; sourceIds: string[] }>;
  scenes: M6SceneTraceRecord[];
  finalVideoSha256: string | null;
  flaggedSceneCount: number;
  allScenesGrounded: boolean;
  generatedAt: string;
}

// ── Phase H: Production Template System ─────────────────────────────────────

export type M6TemplateCategory =
  | "algorithm_explanation"
  | "mathematics_visualization"
  | "physics_simulation"
  | "chemistry_visualization"
  | "biology_mechanism"
  | "astronomy_visualization"
  | "computer_science_explanation"
  | "engineering_process"
  | "geography_explanation"
  | "economics_visualization";

export interface M6ProductionTemplate {
  templateId: string;
  category: M6TemplateCategory;
  domainId: DomainId;
  version: string;
  domainSupportStatus: DomainCapabilityStatus;
  supportedTopics: string[];
  requiredKnowledge: string[];
  visualPrimitives: string[];
  narrativeStructure: string[];
  audioConfig: { language: string; codec: "aac"; sampleRate: 48000; ttsProvider: "free_local_edge_or_sapi" };
  renderingConfig: { width: number; height: number; fps: number; videoCodec: "h264"; uses3D: boolean };
  qualityGates: string[];
  knownLimitations: string[];
}

// ── Phase I, J, K: Observability, Recovery, Strategy Reuse ──────────────────

export interface M6RecoveryEvent {
  recoveryId: string;
  timestamp: string;
  jobId: string | null;
  category: "stale_lock_released" | "incomplete_job_detected" | "transient_retry" | "cache_reused" | "temp_recreated" | "permanent_failure_not_retried";
  detail: string;
  success: boolean;
}

export interface M6StrategySelectionDecision {
  decisionId: string;
  topic: string;
  domainId: DomainId | null;
  matchedHistoricalJobIds: string[];
  knownFailurePatternsAvoided: string[];
  selectedTemplateId: string | null;
  selectedVariantTypes: ("scientific" | "cinematic" | "conceptual" | "technical" | "documentary")[];
  reusedValidatedConfig: boolean;
  rationale: string;
  decidedAt: string;
}

export interface M6DiagnosticBundle {
  generatedAt: string;
  osVersion: "m6.0";
  health: "HEALTHY" | "DEGRADED";
  scheduler: M6SchedulerSnapshot;
  jobCountsByStatus: Record<string, number>;
  artifactCount: number;
  recoveryEventsCount: number;
  metrics: {
    totalJobsSubmitted: number;
    totalJobsCompleted: number;
    totalJobsFailed: number;
    totalJobsBlocked: number;
    avgQueueWaitMs: number;
    avgRenderDurationMs: number;
    totalRetries: number;
    failureCategories: Record<string, number>;
  };
  recentLogs: Array<{ timestamp: string; level: string; component: string; message: string }>;
}

export interface M6SubmitJobInput {
  topic: string;
  ownerId?: string;
  idempotencyKey?: string;
  language?: string;
  orientation?: "vertical_9x16" | "landscape_16x9";
  targetDurationSec?: number;
  priority?: M6JobPriority;
  runMediaRender?: boolean;
  enableRefinement?: boolean;
}

export interface M6ExecutionOutcome {
  job: M6JobRecord;
  m5Run: M5AutonomousRunRecord | null;
  traceability: M6TraceabilityGraph | null;
  qaReport: M5IndependentQaReport | null;
}
