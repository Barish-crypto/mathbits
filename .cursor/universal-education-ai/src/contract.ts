import type {
  EducationDomain,
  ExecutionMode,
  RoutePlan,
  SkillResult,
  TaskResult,
  TaskStatus,
  ValidationStatus,
} from "./types.js";
import {
  EDUCATION_DOMAINS,
  EXECUTION_MODES,
  TASK_STATUSES,
  VALIDATION_STATUSES,
} from "./types.js";

let seq = 0;

export function nextTaskId(prefix = "T"): string {
  seq += 1;
  return `${prefix}-${String(seq).padStart(3, "0")}`;
}

export function resetTaskIdSeq(): void {
  seq = 0;
}

function isTaskStatus(v: unknown): v is TaskStatus {
  return typeof v === "string" && (TASK_STATUSES as readonly string[]).includes(v);
}

function isValidationStatus(v: unknown): v is ValidationStatus {
  return typeof v === "string" && (VALIDATION_STATUSES as readonly string[]).includes(v);
}

function isExecutionMode(v: unknown): v is ExecutionMode {
  return typeof v === "string" && (EXECUTION_MODES as readonly string[]).includes(v);
}

function isDomain(v: unknown): v is EducationDomain {
  return typeof v === "string" && (EDUCATION_DOMAINS as readonly string[]).includes(v);
}

/** Build TaskResult / output contract from a route plan (pre-execution). */
export function createContractFromRoute(
  plan: RoutePlan,
  input: Record<string, unknown> = {},
  opts: {
    task_id?: string;
    execution_mode?: ExecutionMode;
    constraints?: Record<string, unknown>;
  } = {}
): TaskResult {
  const mode = opts.execution_mode || plan.execution_mode;
  const parallel_eligible =
    mode === "parallel_subagents" && plan.waves.some((w) => w.length > 1);

  const unresolved = [...plan.clarification_questions];
  if (plan.needs_clarification) {
    unresolved.push("needs_clarification");
  }

  return {
    task_id: opts.task_id || nextTaskId(),
    objective: plan.objective,
    domain: plan.domain,
    constraints: opts.constraints || {},
    selected_skills: plan.selected_skills.slice(),
    execution_order: plan.execution_order.slice(),
    execution_mode: mode,
    status: plan.needs_clarification
      ? "NEEDS_REVIEW"
      : plan.execution_order.length
        ? "READY"
        : "BLOCKED",
    input,
    output: null,
    evidence: plan.rationale.slice(),
    validation_status: "UNVERIFIED",
    errors: plan.missing_skills.map((m) => `missing_skill:${m}`),
    artifact_references: [],
    unresolved_issues: unresolved,
    next_action: plan.needs_clarification
      ? "ASK_CLARIFICATION"
      : plan.execution_order.length === 0
        ? "NO_SKILLS_SELECTED — refine request or lower minScore"
        : `RUN_SKILL_${plan.execution_order[0]}`,
    parallel_eligible,
    skill_results: [],
  };
}

export function createSkillResult(
  skill_id: string,
  partial: Partial<SkillResult> & Pick<SkillResult, "status" | "validation_status">
): SkillResult {
  return {
    skill_id,
    status: partial.status,
    output: partial.output ?? null,
    evidence: partial.evidence ?? [],
    validation_status: partial.validation_status,
    errors: partial.errors ?? [],
    artifact_references: partial.artifact_references ?? [],
    unresolved_issues: partial.unresolved_issues ?? [],
  };
}

export function completeContractStep(
  contract: TaskResult,
  update: {
    output?: Record<string, unknown>;
    evidence?: string[];
    validation_status: ValidationStatus;
    errors?: string[];
    status?: TaskStatus;
    next_action?: string;
    skill_result?: SkillResult;
    artifact_references?: TaskResult["artifact_references"];
    unresolved_issues?: string[];
  }
): TaskResult {
  const skill_results = update.skill_result
    ? [...contract.skill_results, update.skill_result]
    : contract.skill_results;

  return {
    ...contract,
    output: update.output ?? contract.output,
    evidence: [...contract.evidence, ...(update.evidence || [])],
    validation_status: update.validation_status,
    errors: update.errors ?? contract.errors,
    status: update.status ?? (update.validation_status === "PASSED" ? "COMPLETED" : contract.status),
    next_action: update.next_action ?? contract.next_action,
    skill_results,
    artifact_references: update.artifact_references ?? contract.artifact_references,
    unresolved_issues: update.unresolved_issues ?? contract.unresolved_issues,
  };
}

/** Structural + enum validation — returns error strings (empty = valid). */
export function validateTaskResult(c: unknown): string[] {
  const errors: string[] = [];
  if (!c || typeof c !== "object") return ["not_object"];
  const t = c as Record<string, unknown>;

  const required = [
    "task_id",
    "objective",
    "domain",
    "constraints",
    "selected_skills",
    "execution_order",
    "execution_mode",
    "status",
    "input",
    "output",
    "evidence",
    "validation_status",
    "errors",
    "artifact_references",
    "unresolved_issues",
    "next_action",
    "skill_results",
  ];
  for (const k of required) {
    if (!(k in t)) errors.push(`missing:${k}`);
  }

  if (!isDomain(t.domain)) errors.push("invalid_enum:domain");
  if (!isTaskStatus(t.status)) errors.push("invalid_enum:status");
  if (!isValidationStatus(t.validation_status)) errors.push("invalid_enum:validation_status");
  if (!isExecutionMode(t.execution_mode)) errors.push("invalid_enum:execution_mode");

  if (!Array.isArray(t.selected_skills)) errors.push("selected_skills:not_array");
  if (!Array.isArray(t.execution_order)) errors.push("execution_order:not_array");
  if (!Array.isArray(t.evidence)) errors.push("evidence:not_array");
  if (!Array.isArray(t.errors)) errors.push("errors:not_array");
  if (!Array.isArray(t.artifact_references)) errors.push("artifact_references:not_array");
  if (!Array.isArray(t.unresolved_issues)) errors.push("unresolved_issues:not_array");
  if (!Array.isArray(t.skill_results)) errors.push("skill_results:not_array");

  return errors;
}

/** @deprecated use validateTaskResult */
export function assertContractShape(c: TaskResult): string[] {
  return validateTaskResult(c);
}
