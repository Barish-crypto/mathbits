/**
 * M26 Autonomous Studio — shared types.
 * Never fabricate task status/metrics. $0. No TikTok auto-publish. No secrets.
 */

export const STUDIO_ENGINE_VERSION = "autonomous-studio-1.0.0";
export const STUDIO_PACKAGE_VERSION = "1.0";

export type EvidenceStatus =
  | "VERIFIED"
  | "PARTIALLY_VERIFIED"
  | "ESTIMATED"
  | "HYPOTHESIS"
  | "INSUFFICIENT_EVIDENCE"
  | "UNAVAILABLE";

/** Studio autonomy / batching modes. */
export type StudioMode = "MANUAL" | "ASSISTED" | "AUTONOMOUS" | "BATCH" | "SERIES";

export type ResponsibilityGroup =
  | "research"
  | "creative"
  | "continuity"
  | "rendering"
  | "learning"
  | "qa_recovery"
  | "orchestrate"
  | "metadata"
  | "publish";

export type DagNodeStatus =
  | "pending"
  | "ready"
  | "running"
  | "completed"
  | "failed"
  | "skipped"
  | "awaiting_approval"
  | "blocked";

export type ProductionStatus =
  | "understood"
  | "planned"
  | "awaiting_approval"
  | "dispatching"
  | "validating"
  | "recovering"
  | "completed"
  | "failed"
  | "cancelled"
  | "partial";

export interface EvidenceRef {
  source: string;
  detail: string;
  status: EvidenceStatus;
  at?: string;
}

export interface UserBrief {
  topic: string;
  niche?: string;
  goal?: string;
  count?: number;
  language?: string;
  durationTargetSec?: number;
  seriesTitle?: string;
  notes?: string;
}

export interface UnderstoodRequest {
  brief: UserBrief;
  normalizedTopic: string;
  language: string;
  goal: string;
  niche: string;
  episodeCount: number;
  durationTargetSec: number;
  seriesTitle: string | null;
  confidence: number;
  evidence: EvidenceRef[];
  spendCents: 0;
}

export interface DagNode {
  id: string;
  group: ResponsibilityGroup;
  label: string;
  dependsOn: string[];
  status: DagNodeStatus;
  ownerAgent: string;
  packageId?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
  evidence: EvidenceRef[];
}

export interface ProductionDag {
  id: string;
  createdAt: string;
  updatedAt: string;
  mode: StudioMode;
  nodes: DagNode[];
  edges: Array<{ from: string; to: string }>;
  persistent: true;
}

export interface BusMessage {
  id: string;
  at: string;
  fromGroup: ResponsibilityGroup | "system";
  toGroup: ResponsibilityGroup | "broadcast";
  kind: string;
  payload: Record<string, unknown>;
  productionId: string;
}

export interface MemoryEntry {
  id: string;
  at: string;
  key: string;
  value: unknown;
  source: string;
  evidenceStatus: EvidenceStatus;
}

export interface ValidationFinding {
  code: string;
  severity: "info" | "warn" | "fail";
  message: string;
  evidence: EvidenceRef[];
}

export interface ValidationReport {
  ok: boolean;
  findings: ValidationFinding[];
  evidenceCoverage: EvidenceStatus;
  fabricatedStatus: false;
  spendCents: 0;
}

export interface ConflictRecord {
  id: string;
  at: string;
  code: string;
  description: string;
  groups: ResponsibilityGroup[];
  resolution: string;
  healAttempted: boolean;
  healAction?: string;
  resolved: boolean;
}

export interface ReliabilitySnapshot {
  productionsCompleted: number;
  productionsFailed: number;
  productionsPartial: number;
  nodeSuccessByGroup: Record<string, { ok: number; fail: number; skipped: number }>;
  fabricated: false;
  honestyNote: string;
}

export interface CompletionReport {
  productionId: string;
  status: ProductionStatus;
  verifiedPipeline: boolean;
  packageIds: Record<string, string | undefined>;
  videoPath: string | null;
  qaReportId: string | null;
  learningPackageId: string | null;
  validation: ValidationReport;
  conflicts: ConflictRecord[];
  limitations: string[];
  spendCents: 0;
  tikTokAutoPublish: false;
  fabricatedStatus: false;
}

export interface StudioProduction {
  id: string;
  engineVersion: string;
  packageVersion: string;
  createdAt: string;
  updatedAt: string;
  mode: StudioMode;
  status: ProductionStatus;
  request: UnderstoodRequest;
  dag: ProductionDag;
  messages: BusMessage[];
  memory: MemoryEntry[];
  validation: ValidationReport | null;
  conflicts: ConflictRecord[];
  completion: CompletionReport | null;
  reliabilityDelta: ReliabilitySnapshot | null;
  agentMapping: Record<string, string>;
  groupPackages: Partial<Record<ResponsibilityGroup, string>>;
  approved: boolean;
  batchIndex?: number;
  seriesIndex?: number;
  parentBatchId?: string;
  limitations: string[];
  spendCents: 0;
  tikTokAutoPublish: false;
  fabricatedStatus: false;
}

export interface StudioBatchResult {
  id: string;
  mode: "BATCH" | "SERIES";
  createdAt: string;
  productions: StudioProduction[];
  spendCents: 0;
}
