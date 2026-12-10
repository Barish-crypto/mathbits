/**
 * M7.10 — Universal Autonomous Production Intelligence Engine (`m7.10.v1`).
 * Final intelligence coordination layer unifying M7.1–M7.9 + M4 + M6 OS
 * without duplicating any engine, job control plane, or workflow runtime.
 */

export const M710_SCHEMA_VERSION = "m7.10.v1" as const;

export type M710ProductionMode =
  | "FAST"
  | "STANDARD"
  | "DEEP_RESEARCH"
  | "SCIENTIFIC_DOCUMENTARY"
  | "VISUAL_EXPLORATION"
  | "FULL_AUTONOMOUS";

export type M710CapabilityStatus =
  | "IMPLEMENTED"
  | "PARTIAL"
  | "EXPERIMENTAL"
  | "UNSUPPORTED"
  | "NOT_CONFIGURED"
  | "BLOCKED";

export type M710ResearchReadiness =
  | "READY"
  | "READY_WITH_LIMITATIONS"
  | "NEEDS_MORE_RESEARCH"
  | "BLOCKED";

export type M710StageStatus =
  | "PENDING"
  | "PREPARED"
  | "RUNNING"
  | "EXECUTED"
  | "SKIPPED"
  | "FAILED"
  | "BLOCKED"
  | "CANCELLED";

export type M710RunStatus =
  | "PLANNED"
  | "RUNNING"
  | "COMPLETED"
  | "PARTIAL"
  | "BLOCKED"
  | "FAILED"
  | "CANCELLED"
  | "RECOVERED";

export type M710MeasurementKind =
  | "MEASURED"
  | "ESTIMATED"
  | "UNKNOWN"
  | "NOT_AVAILABLE";

export type M710MemoryKind =
  | "VERIFIED_OBSERVATION"
  | "MEASURED_METRIC"
  | "HUMAN_FEEDBACK"
  | "MODEL_ESTIMATE"
  | "UNVERIFIED_INFERENCE";

export interface M710DecisionRecord {
  decisionId: string;
  category: string;
  selectedOption: string;
  alternatives: string[];
  reason: string;
  evidenceOrCapabilityRef: string;
  confidence: number;
  constraints: string[];
  consequences: string;
  reversalConditions: string;
  validationRequirement: string;
}

export interface M710CapabilityEntry {
  capability: string;
  ownerMilestone: string;
  status: M710CapabilityStatus;
  fallbackUsed: string | null;
  detail: string;
}

export interface M710ResourceSnapshot {
  probedAt: string;
  cpuCores: { value: number; kind: M710MeasurementKind };
  totalRamMb: { value: number; kind: M710MeasurementKind };
  freeRamMb: { value: number; kind: M710MeasurementKind };
  gpuAcceleration: { value: string; kind: M710MeasurementKind };
  ffmpegAvailable: { value: boolean; kind: M710MeasurementKind };
  ttsProviders: Array<{ provider: string; status: M710CapabilityStatus }>;
  dailyThroughputPromise: "NOT_CLAIMED_WITHOUT_BENCHMARK";
  actualCostUsd: { value: number; kind: M710MeasurementKind };
}

export interface M710WorkflowStagePlan {
  stageId: string;
  title: string;
  ownerSystem: string;
  dependsOn: string[];
  requiredCapability: string;
  inputContract: string;
  outputContract: string;
  validationCriteria: string;
  failurePolicy: "HARD_BLOCK" | "FALLBACK" | "BOUNDED_RETRY" | "ESCALATE_HUMAN";
  maxRetries: number;
  status: M710StageStatus;
  detail?: string;
}

export interface M710ProductionRequest {
  topic: string;
  description?: string;
  ownerId?: string;
  jobId?: string;
  audience?: string;
  language?: string;
  learningObjectives?: Array<{
    objectiveId: string;
    statement: string;
    requiredConcepts: string[];
    essential?: boolean;
  }>;
  durationSec?: number;
  aspectRatio?: "16:9" | "9:16" | "1:1";
  resolution?: "1280x720" | "1920x1080" | "1080x1920";
  visualStyle?: string;
  narrativeStyle?: string;
  audioPreferences?: {
    narrationEnabled?: boolean;
    musicStyle?: string;
    soundEffectsEnabled?: boolean;
    preferredProvider?: "auto" | "edge_tts" | "sapi_tts";
    audioDescriptionEnabled?: boolean;
  };
  productionMode?: M710ProductionMode;
  researchDepth?: "light" | "standard" | "deep";
  qualityPreference?: "standard" | "strict_scientific";
  templatePreference?: string;
  /** Optional flags for failure/recovery validation experiments. */
  faultInjection?: {
    researchProviderUnavailable?: boolean;
    scientificContradiction?: boolean;
    ttsProviderUnavailable?: boolean;
    simulationValidationFailure?: boolean;
    renderWorkerFailure?: boolean;
    temporaryResourceShortage?: boolean;
    corruptedIntermediateArtifact?: boolean;
    educationalQualityBlocker?: boolean;
    simulateServiceRestartAfterStage?: string;
  };
}

export interface M710ProductionIntelligencePlan {
  id: string;
  schemaVersion: typeof M710_SCHEMA_VERSION;
  version: number;
  jobId: string;
  ownerId: string;
  request: M710ProductionRequest;
  productionMode: M710ProductionMode;
  domain: string;
  topicUnderstanding: {
    milestone: "M7.1";
    normalizedTopic: string;
    primaryDomain: string;
    complexityLevel: string;
    prerequisiteCount: number;
    status: M710CapabilityStatus;
  };
  researchPlan: {
    milestone: "M7.2";
    depth: "light" | "standard" | "deep";
    questions: string[];
    independentVerificationRequired: boolean;
    readiness: M710ResearchReadiness;
    status: M710CapabilityStatus;
  };
  evidenceRequirements: {
    requiresMathematicalProof: boolean;
    requiresEmpiricalEvidence: boolean;
    requiresModelLimitationDisclosure: boolean;
    sourceQualityOverCountEnforced: true;
  };
  scientificValidationPlan: {
    milestone: "M7.3";
    hardGateEnabled: true;
    checksRequired: string[];
    status: M710CapabilityStatus;
  };
  explanationPlan: {
    milestone: "M7.4";
    planId: string | null;
    strategy: string;
    audience: string;
    caveatsRequired: string[];
    status: M710CapabilityStatus;
  };
  narrativePlan: {
    milestone: "M7.7";
    planId: string | null;
    structure: string;
    style: string;
    conflictResolutionNote: string | null;
    status: M710CapabilityStatus;
  };
  visualDirectionPlan: {
    milestone: "M7.5";
    planId: string | null;
    representations: string[];
    resolution: string;
    aspectRatio: string;
    fallbackApplied: string | null;
    status: M710CapabilityStatus;
  };
  simulationPlan: {
    milestone: "M7.6";
    required: boolean;
    question: string | null;
    modelName: string | null;
    assumptions: string[];
    solverMethod: string | null;
    status: M710CapabilityStatus;
    honestyNote: string;
  };
  audioDirectionPlan: {
    milestone: "M7.8";
    planId: string | null;
    narrationEnabled: boolean;
    providerSelected: string;
    voiceSelected: string | null;
    deliveryStyle: string;
    musicProfile: string;
    soundEffectsEnabled: boolean;
    status: M710CapabilityStatus;
  };
  productionTemplate: {
    milestone: "M6.7";
    templateId: string;
    reason: string;
  };
  workflowPlan: {
    milestone: "M6.2";
    workflowId: string;
    stages: M710WorkflowStagePlan[];
  };
  resourcePlan: M710ResourceSnapshot;
  qualityPlan: {
    milestone: "M7.9";
    hardGates: string[];
    humanReviewRequired: boolean;
    humanReviewReasons: string[];
  };
  optimizationPlan: {
    maxRepairIterations: number;
    priorityOrder: string[];
    preservePriorVersions: true;
    noAutonomousCodeMutation: true;
  };
  requiredCapabilities: M710CapabilityEntry[];
  unavailableCapabilities: M710CapabilityEntry[];
  riskAssessment: Array<{ risk: string; severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW"; mitigation: string }>;
  decisions: M710DecisionRecord[];
  decisionRationale: string;
  executionConstraints: {
    freeLocalFirst: true;
    noPublishOrDeploy: true;
    noGitPush: true;
    noSourceCodeModification: true;
    scientificGateCannotBeBypassed: true;
  };
  expectedArtifacts: string[];
  status: M710RunStatus;
  createdAt: string;
}

export interface M710MemoryObservation {
  memoryId: string;
  version: number;
  kind: M710MemoryKind;
  sourceJobId: string;
  topic: string;
  domain: string;
  observation: string;
  artifactRefs: string[];
  measurementMethod: string;
  confidence: number;
  validationStatus: "VERIFIED" | "UNVERIFIED" | "REQUIRES_HUMAN_APPROVAL";
  scope: string;
  applicableConditions: string;
  mutatesActiveRules: false;
  createdAt: string;
}

export interface M710ProductionRunResult {
  runId: string;
  planId: string;
  jobId: string;
  ownerId: string;
  topic: string;
  productionMode: M710ProductionMode;
  status: M710RunStatus;
  stages: M710WorkflowStagePlan[];
  checkpoints: Array<{ stageId: string; savedAt: string; artifactHash: string | null }>;
  recoveredFromCheckpoint: string | null;
  audioExecutionSummary: {
    status: string;
    provider: string | null;
    voice: string | null;
    durationSec: number | null;
    integratedLufs: number | null;
    truePeakDbtp: number | null;
    audioSha256: string | null;
  } | null;
  mp4Output: {
    mp4Path: string;
    fileSizeBytes: number;
    sha256: string;
    videoCodec: string | null;
    audioCodec: string | null;
    width: number | null;
    height: number | null;
    durationSec: number;
  } | null;
  educationalQualitySummary: {
    beforeStatus: string;
    afterStatus: string;
    resolvedDefectCodes: string[];
    newDefectCodes: string[];
    netImprovementVerified: boolean;
    humanReviewStatus: string;
    reportId: string;
  } | null;
  resourceUsage: {
    elapsedMs: number;
    freeRamMbAtStart: number;
    freeRamMbAtEnd: number;
    device: "cpu_local";
    measurementKind: "MEASURED";
  };
  m64ArtifactIds: string[];
  memoryObservationIds: string[];
  agentReceiptsNotice: "LOCAL_ENGINE_EXECUTION_NO_FABRICATED_CURSOR_AGENT_RECEIPTS";
  error?: string;
  userExplanation: string;
  createdAt: string;
  completedAt: string;
}
