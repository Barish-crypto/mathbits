/**
 * M1 Skill Integration Core — validated types (no untyped any).
 */

export const TASK_STATUSES = [
  "PENDING",
  "READY",
  "DISPATCHED",
  "RUNNING",
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "BLOCKED",
  "RETRYING",
  "CANCELLED",
  "NEEDS_REVIEW",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const VALIDATION_STATUSES = [
  "UNVERIFIED",
  "PASSED",
  "FAILED",
  "PARTIAL",
  "BLOCKED",
  "NOT_APPLICABLE",
] as const;
export type ValidationStatus = (typeof VALIDATION_STATUSES)[number];

export const EXECUTION_MODES = ["sequential", "parallel_subagents"] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const EDUCATION_DOMAINS = [
  "algorithm",
  "mathematics",
  "physics",
  "ai",
  "3d",
  "video",
  "interactive",
  "research",
  "platform",
  "cross-domain",
  "unknown",
] as const;
export type EducationDomain = (typeof EDUCATION_DOMAINS)[number];

export interface JsonSchemaLite {
  type: string;
  required?: string[];
  properties?: Record<string, { type?: string; enum?: string[] } | Record<string, unknown>>;
}

export interface SkillRecord {
  skill_id: string;
  name: string;
  skill_file: string;
  description: string;
  responsibilities: string[];
  activation_conditions: string[];
  dependencies: string[];
  input_schema: JsonSchemaLite;
  output_schema: JsonSchemaLite;
  quality_requirements: string[];
  folder: string;
}

export interface HelperSkillRecord {
  skill_id: string;
  name: string;
  folder: string;
  skill_file?: string;
  optional: true;
  note?: string;
}

export interface SkillsRegistryFile {
  version: string;
  milestone: string;
  skillsRootRelative: string;
  skills: SkillRecord[];
  helper_skills?: HelperSkillRecord[];
}

export type RegistryErrorCode =
  | "EMPTY_REGISTRY"
  | "MISSING_FIELD"
  | "DUPLICATE_ID"
  | "DUPLICATE_NAME"
  | "MISSING_SKILL_FILE"
  | "INVALID_DEPENDENCY"
  | "CIRCULAR_DEPENDENCY"
  | "INVALID_SCHEMA";

export interface RegistryValidationError {
  code: RegistryErrorCode;
  skill_id?: string;
  message: string;
  path?: string;
}

export interface RegistryValidationResult {
  ok: boolean;
  errors: RegistryValidationError[];
  warnings: RegistryValidationError[];
  registry?: SkillsRegistryFile;
}

export interface FsAuditResult {
  expected: string[];
  present: string[];
  missingFolders: string[];
  missingSkillMd: string[];
  duplicates: string[];
  extras: string[];
  ok: boolean;
}

/** Structured router input */
export interface RouteRequest {
  objective: string;
  domain?: EducationDomain | string;
  desired_output?: string | string[];
  constraints?: {
    language?: string;
    durationSec?: number;
    freeToolsOnly?: boolean;
    executionMode?: ExecutionMode;
    hostSupportsParallelSubagents?: boolean;
  };
  minScore?: number;
  sciencePipeline?: boolean;
  forceOrchestrator?: boolean;
}

export interface RoutePlan {
  objective: string;
  domain: EducationDomain;
  selected_skills: string[];
  execution_order: string[];
  dependencies: Record<string, string[]>;
  rationale: string[];
  execution_mode: ExecutionMode;
  waves: string[][];
  missing_skills: string[];
  needs_clarification: boolean;
  clarification_questions: string[];
  fallback_skill: string | null;
  orchestrator: string;
}

/** Artifact passed between sequential steps */
export interface ArtifactRef {
  id: string;
  kind: string;
  path?: string;
  produced_by_skill: string;
  notes?: string;
}

export interface SkillResult {
  skill_id: string;
  status: TaskStatus;
  output: Record<string, unknown> | null;
  evidence: string[];
  validation_status: ValidationStatus;
  errors: string[];
  artifact_references: ArtifactRef[];
  unresolved_issues: string[];
}

/** Full task / output contract */
export interface TaskResult {
  task_id: string;
  objective: string;
  domain: EducationDomain;
  constraints: Record<string, unknown>;
  selected_skills: string[];
  execution_order: string[];
  execution_mode: ExecutionMode;
  status: TaskStatus;
  input: Record<string, unknown>;
  output: Record<string, unknown> | null;
  evidence: string[];
  validation_status: ValidationStatus;
  errors: string[];
  artifact_references: ArtifactRef[];
  unresolved_issues: string[];
  next_action: string;
  parallel_eligible: boolean;
  skill_results: SkillResult[];
}

/** @deprecated alias kept for earlier M1 tests */
export type OutputContract = TaskResult;

export interface ExecutionStep {
  step_index: number;
  skill_ids: string[];
  mode: "run_sequential_step" | "run_parallel_wave";
  wait_for: number[];
  note: string;
  input_artifact_ids: string[];
}

export interface ExecutionFailure {
  step_index: number;
  skill_id: string;
  error: string;
  failed_status: "FAILED" | "BLOCKED";
  next_action: string;
}
