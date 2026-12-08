/**
 * M30 AI Creative Autopilot — shared types.
 * Default ASSISTED. Publishing DISABLED. Financial ops DISABLED. $0. Exactly 9 pipeline agents.
 * dailyTarget is a configurable quota hint — never a sustained capacity claim.
 */

export const AUTOPILOT_ENGINE_VERSION = "creative-autopilot-1.0.0";
export const AUTOPILOT_PACKAGE_VERSION = "1.0";

/** Default daily quota hint — NOT a proven sustained throughput claim. */
export const DEFAULT_DAILY_TARGET = 20;

export type AutopilotMode = "MANUAL" | "ASSISTED" | "AUTONOMOUS" | "OBSERVE";

export type AutopilotAction =
  | "read"
  | "plan"
  | "compose_creative"
  | "orchestrate_plan"
  | "orchestrate_dispatch"
  | "learn_recommend"
  | "prompt_rollback"
  | "distribution_plan"
  | "publish_live"
  | "financial_mutate"
  | "loop_start"
  | "free_produce";

export type GovernorDecision = "allow" | "block" | "recommend_only";

export interface EvidenceRef {
  source: string;
  detail: string;
  status: "VERIFIED" | "PARTIALLY_VERIFIED" | "ESTIMATED" | "HYPOTHESIS" | "INSUFFICIENT_EVIDENCE" | "UNAVAILABLE";
}

export interface AutonomyPolicySnapshot {
  mode: AutopilotMode;
  publishingDisabled: true;
  financialOpsDisabled: true;
  spendCents: 0;
  agentCount: number;
  dailyTarget: number;
  dailyTargetIsClaim: false;
  dailyTargetHonesty: string;
  defaultMode: "ASSISTED";
  freeProduceEntry: "/create";
  doesNotCompeteWithFreeProduce: true;
  fabricatedMetrics: false;
}

export interface PermissionDecision {
  action: AutopilotAction;
  allowed: boolean;
  mode: AutopilotMode;
  reason: string;
  requiresApprove: boolean;
  publishingDisabled: true;
  financialOpsDisabled: true;
  spendCents: 0;
}

export interface QualityGovernorResult {
  decision: GovernorDecision;
  score: number | null;
  qaReportId: string | null;
  honestyNote: string;
  evidence: EvidenceRef[];
  fabricatedMetrics: false;
}

export interface DiversityGovernorResult {
  decision: GovernorDecision;
  topic: string;
  niche: string;
  duplicateOf: string | null;
  recentCount: number;
  honestyNote: string;
  evidence: EvidenceRef[];
  fabricatedMetrics: false;
}

export interface PlannedSlot {
  id: string;
  topic: string;
  niche: string;
  language: string;
  durationTargetSec: number;
  studioMode: "MANUAL" | "ASSISTED" | "AUTONOMOUS";
  awaitingApproval: boolean;
  diversity: DiversityGovernorResult;
  quality: QualityGovernorResult;
  evidence: EvidenceRef[];
}

export interface ProductionPlan {
  id: string;
  createdAt: string;
  mode: AutopilotMode;
  dailyTarget: number;
  dailyTargetIsClaim: false;
  slots: PlannedSlot[];
  opsPaused: boolean;
  emergencyStopped: boolean;
  honestyNote: string;
  spendCents: 0;
  fabricatedMetrics: false;
}

export interface CreativeDirectorAutopilotResult {
  creativePackageId: string | null;
  topic: string;
  promptIntelUsed: boolean;
  promptSource: string;
  honestyNote: string;
  spendCents: 0;
}

export interface LoopTickResult {
  id: string;
  at: string;
  mode: AutopilotMode;
  approved: boolean;
  permission: PermissionDecision;
  plan: ProductionPlan | null;
  creative: CreativeDirectorAutopilotResult | null;
  studioProductionId: string | null;
  studioStatus: string | null;
  recovery: { ok: boolean; action: string; detail: Record<string, unknown> } | null;
  distributionGovernance: {
    publishingDisabled: true;
    publishedLive: false;
    honestyNote: string;
  };
  biFeedback: {
    ran: boolean;
    learningPackageId: string | null;
    revenueMessage: string;
    honestyNote: string;
  } | null;
  promptWiring: {
    activeVersion: string;
    rollbackApplied: boolean;
  };
  loopActive: boolean;
  honestyNote: string;
  spendCents: 0;
  fabricatedMetrics: false;
  fabricatedThroughputClaim: false;
}

export interface AutopilotPackage {
  id: string;
  createdAt: string;
  updatedAt: string;
  topic?: string;
  tick: LoopTickResult;
  spendCents: 0;
  fabricatedMetrics: false;
  fixture?: boolean;
}

export interface AutopilotWorkspaceSnapshot {
  milestone: "M30";
  engineVersion: typeof AUTOPILOT_ENGINE_VERSION;
  policy: AutonomyPolicySnapshot;
  loopActive: boolean;
  lastTick: LoopTickResult | null;
  recentPackages: Array<{ id: string; createdAt: string; topic?: string; fixture?: boolean }>;
  ops: { globalPaused: boolean; emergencyStopped: boolean };
  reuses: string[];
  freeProduceEntry: "/create";
  doesNotCompeteWithFreeProduce: true;
  agentCount: number;
  fabricatedMetrics: false;
  spendCents: 0;
  publishingDisabled: true;
  financialOpsDisabled: true;
  dailyTargetHonesty: string;
}
