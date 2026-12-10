/**
 * M8.6 — Real-Time Parameter & Experiment Controller Types & State Machine Contracts
 * Schema version: m8.6.v1
 */

export const M86_SCHEMA_VERSION = "m8.6.v1" as const;

export type M86ExecutionState =
  | "IDLE"
  | "PREPARING"
  | "RUNNING"
  | "PAUSED"
  | "STOPPING"
  | "COMPLETED"
  | "FAILED"
  | "CANCELLED";

export type M86ParameterDataType =
  | "number"
  | "integer"
  | "boolean"
  | "enum"
  | "vector"
  | "object"
  | "string";

export type M86UpdateMode = "live" | "apply_to_run";

export type M86EngineSource = "m82_simulation" | "m84_algorithm" | "m85_science";

export const VALID_M86_STATE_TRANSITIONS: Record<M86ExecutionState, ReadonlyArray<M86ExecutionState>> = {
  IDLE: ["PREPARING", "RUNNING", "CANCELLED"],
  PREPARING: ["RUNNING", "FAILED", "CANCELLED", "IDLE"],
  RUNNING: ["PAUSED", "STOPPING", "COMPLETED", "FAILED", "CANCELLED"],
  PAUSED: ["RUNNING", "STOPPING", "CANCELLED", "IDLE"],
  STOPPING: ["IDLE", "CANCELLED", "COMPLETED"],
  COMPLETED: ["IDLE", "PREPARING", "RUNNING"],
  FAILED: ["IDLE", "PREPARING"],
  CANCELLED: ["IDLE", "PREPARING"],
};

export interface M86ParameterDefinition {
  id: string; // Stable canonical identifier (NEVER display label)
  displayName: string;
  description: string;
  dataType: M86ParameterDataType;
  defaultValue: unknown;
  currentValue: unknown;
  min?: number;
  max?: number;
  step?: number;
  unit: string;
  options?: string[];
  validationRules: string[];
  dependencies: string[];
  modelId: string;
  supportsLiveUpdate: boolean;
  requiresReset: boolean;
  requiresRecompute: boolean;
}

export interface M86ControllableModelSummary {
  modelId: string;
  modelVersion: string;
  displayName: string;
  domain: string;
  engineSource: M86EngineSource;
  supportsStepBackward: boolean;
  supportsSeed: boolean;
  assumptions: string[];
  limitations: string[];
  parameters: M86ParameterDefinition[];
}

export interface M86TimelineEvent {
  eventId: string;
  sequence: number;
  timestamp: string;
  revisionId: number;
  type:
    | "INITIAL_STATE"
    | "PARAMETER_CHANGED"
    | "PARAMETERS_STAGED"
    | "EXECUTION_STARTED"
    | "EXECUTION_PAUSED"
    | "EXECUTION_RESUMED"
    | "EXECUTION_STOPPED"
    | "EXECUTION_CANCELLED"
    | "EXECUTION_COMPLETED"
    | "EXECUTION_FAILED"
    | "STEP_EXECUTED"
    | "SNAPSHOT_CAPTURED"
    | "SNAPSHOT_RESTORED"
    | "UNDO_PARAMETER"
    | "REDO_PARAMETER"
    | "DEFAULTS_RESTORED"
    | "STALE_RESULT_REJECTED";
  executionState: M86ExecutionState;
  summary: string;
  details?: Record<string, unknown>;
}

export interface M86SnapshotRecord {
  snapshotId: string;
  label: string;
  capturedAt: string;
  revisionId: number;
  executionState: M86ExecutionState;
  stepIndex: number;
  parameters: Record<string, unknown>;
  outputs: Record<string, unknown>;
  canExactRollback: boolean;
  rollbackLimitationNote: string;
}

export interface M86ParameterHistoryEntry {
  revisionId: number;
  timestamp: string;
  parameters: Record<string, unknown>;
  changedKeys: string[];
}

export interface M86ControllerSession {
  schemaVersion: typeof M86_SCHEMA_VERSION;
  sessionId: string;
  modelId: string;
  modelVersion: string;
  displayName: string;
  domain: string;
  engineSource: M86EngineSource;
  executionState: M86ExecutionState;
  updateMode: M86UpdateMode;
  activeRevision: number;
  lastComputedRevision: number;
  staleResultsRejected: number;
  speedMultiplier: number;
  seed: number;
  stepIndex: number;
  supportsStepBackward: boolean;
  parameters: M86ParameterDefinition[];
  currentValues: Record<string, unknown>;
  pendingValues: Record<string, unknown> | null;
  outputs: Record<string, unknown>;
  visualization: Record<string, unknown> | null;
  assumptions: string[];
  limitations: string[];
  validationErrors: string[];
  lastComputeDurationMs: number;
  canUndo: boolean;
  canRedo: boolean;
  timeline: M86TimelineEvent[];
  snapshots: M86SnapshotRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface M86ExperimentPreset {
  schemaVersion: typeof M86_SCHEMA_VERSION;
  presetId: string;
  name: string;
  description: string;
  modelId: string;
  modelVersion: string;
  parameters: Record<string, unknown>;
  seed?: number;
  createdAt: string;
  updatedAt: string;
}

export interface M86ComparisonRunProvenance {
  runId: string;
  label: string;
  modelId: string;
  modelVersion: string;
  revisionId: number;
  seed: number;
  parameters: Record<string, unknown>;
  outputs: Record<string, unknown>;
  durationMs: number;
  visualizationPoints?: Array<{ x: number; y: number }>;
  executedAt: string;
}

export interface M86MultiRunComparison {
  schemaVersion: typeof M86_SCHEMA_VERSION;
  comparisonId: string;
  modelId: string;
  modelVersion: string;
  runs: M86ComparisonRunProvenance[];
  parameterDiffTable: Array<{
    parameterId: string;
    unit: string;
    valuesByRun: Record<string, unknown>;
    differs: boolean;
  }>;
  outputDiffTable: Array<{
    metricKey: string;
    valuesByRun: Record<string, unknown>;
    differs: boolean;
  }>;
  overlaySeries: Array<{
    runId: string;
    label: string;
    points: Array<{ x: number; y: number }>;
  }>;
  provenanceVerified: boolean;
  createdAt: string;
}
