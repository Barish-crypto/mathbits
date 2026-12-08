import type { SkillsRegistryFile } from "../types.js";
import { getSkillById } from "../registry.js";
import { loadSkillById } from "../orchestrator/skill-loader.js";
import type { OrchestratorArtifact, OrchestratorTask } from "../orchestrator/types.js";
import {
  ENVELOPE_VERSION,
  type ExecutionPolicy,
  type TaskEnvelope,
  type TimeoutPolicy,
} from "./bridge-types.js";

const SECRET_KEY_RE =
  /(api[_-]?key|access[_-]?token|secret|password|authorization|bearer|private[_-]?key|cursor_api_key)/i;

export class EnvelopeValidationError extends Error {
  constructor(
    message: string,
    public code:
      | "MISSING_SKILL"
      | "INVALID_SKILL"
      | "VERSION"
      | "DEPENDENCY"
      | "SCHEMA"
      | "SECRET"
  ) {
    super(message);
    this.name = "EnvelopeValidationError";
  }
}

export const DEFAULT_TIMEOUT_POLICY: TimeoutPolicy = {
  submission_ms: 30_000,
  execution_ms: 600_000,
  result_collection_ms: 60_000,
};

export function createIdempotencyKey(executionId: string, taskId: string): string {
  return `idem:${executionId}:${taskId}`;
}

/**
 * Build versioned TaskEnvelope with live SKILL.md. Rejects missing skills.
 * Strips secret-like fields from inputs/objective.
 */
export function buildTaskEnvelope(opts: {
  execution_id: string;
  task: OrchestratorTask;
  reg: SkillsRegistryFile;
  inputArtifacts?: OrchestratorArtifact[];
  timeout_policy?: Partial<TimeoutPolicy>;
  execution_policy?: Partial<ExecutionPolicy>;
  completedDependencyIds?: string[];
}): TaskEnvelope {
  const loaded = opts.task.loaded_skill?.ok
    ? opts.task.loaded_skill
    : loadSkillById(opts.reg, opts.task.assigned_skill);

  if (!loaded.ok) {
    throw new EnvelopeValidationError(
      loaded.error || `Skill load failed: ${opts.task.assigned_skill}`,
      loaded.error?.includes("Unknown") ? "MISSING_SKILL" : "INVALID_SKILL"
    );
  }

  const skill = getSkillById(opts.reg, opts.task.assigned_skill);
  if (!skill) {
    throw new EnvelopeValidationError(`Unknown skill ${opts.task.assigned_skill}`, "MISSING_SKILL");
  }

  // Dependency gate
  const deps = opts.task.dependencies || [];
  const done = new Set(opts.completedDependencyIds || []);
  const unmet = deps.filter((d) => !done.has(d));
  if (unmet.length) {
    throw new EnvelopeValidationError(
      `Dependencies not completed: ${unmet.join(", ")}`,
      "DEPENDENCY"
    );
  }

  const objective = redactSecrets(opts.task.objective);
  const inputs = (opts.inputArtifacts || []).map((a) => ({
    artifact_id: a.artifact_id,
    artifact_type: a.artifact_type,
    content_reference: redactSecrets(a.content_reference),
    validation_status: a.validation_status,
  }));

  for (const inp of inputs) {
    if (SECRET_KEY_RE.test(inp.content_reference) || SECRET_KEY_RE.test(inp.artifact_id)) {
      throw new EnvelopeValidationError(
        "Refusing to place secret-like content in TaskEnvelope",
        "SECRET"
      );
    }
  }

  const idempotency_key =
    opts.execution_policy?.idempotency_key ||
    createIdempotencyKey(opts.execution_id, opts.task.task_id);

  const envelope: TaskEnvelope = {
    envelope_version: ENVELOPE_VERSION,
    execution_id: opts.execution_id,
    task_id: opts.task.task_id,
    parent_task_id: opts.task.parent_task_id,
    objective,
    skill_id: skill.skill_id,
    skill_version_hash: loaded.version_hint,
    skill_instructions: loaded.skill_md_content,
    reference_instructions: loaded.reference_md_content,
    role: opts.task.assigned_agent_role,
    inputs,
    expected_outputs: opts.task.expected_outputs.slice(),
    dependencies: deps.slice(),
    acceptance_criteria: opts.task.acceptance_criteria.slice(),
    timeout_policy: { ...DEFAULT_TIMEOUT_POLICY, ...opts.timeout_policy },
    execution_policy: {
      mode_preference: opts.execution_policy?.mode_preference || [
        "real_injected",
        "manual_host",
        "sequential",
      ],
      allow_sequential_fallback: opts.execution_policy?.allow_sequential_fallback ?? true,
      max_retries: opts.execution_policy?.max_retries ?? 2,
      idempotency_key,
      require_receipt_for_real: opts.execution_policy?.require_receipt_for_real ?? true,
    },
    created_at: new Date().toISOString(),
    restrictions: [
      "Do not change assigned skill_id",
      "Do not invent research, citations, or media",
      "Do not claim success without evidence",
      "Do not include secrets in outputs",
      ...(opts.task.brief?.restrictions || []),
    ],
  };

  validateTaskEnvelope(envelope);
  return envelope;
}

export function validateTaskEnvelope(envelope: TaskEnvelope): void {
  if (!envelope.envelope_version || !String(envelope.envelope_version).startsWith("1.")) {
    throw new EnvelopeValidationError(
      `Incompatible envelope_version: ${envelope.envelope_version}`,
      "VERSION"
    );
  }
  const required = [
    "execution_id",
    "task_id",
    "objective",
    "skill_id",
    "skill_version_hash",
    "skill_instructions",
    "role",
    "created_at",
  ] as const;
  for (const k of required) {
    if (!envelope[k] || (typeof envelope[k] === "string" && !String(envelope[k]).trim())) {
      throw new EnvelopeValidationError(`Missing field ${k}`, "SCHEMA");
    }
  }
  if (envelope.skill_instructions.length < 20) {
    throw new EnvelopeValidationError("skill_instructions too short / not loaded", "INVALID_SKILL");
  }
  if (!Array.isArray(envelope.acceptance_criteria) || envelope.acceptance_criteria.length < 1) {
    throw new EnvelopeValidationError("acceptance_criteria required", "SCHEMA");
  }
  if (SECRET_KEY_RE.test(JSON.stringify(envelope.inputs))) {
    throw new EnvelopeValidationError("Secret-like data in inputs", "SECRET");
  }
}

function redactSecrets(text: string): string {
  return text.replace(
    /(api[_-]?key|access[_-]?token|password|bearer)\s*[:=]\s*\S+/gi,
    "$1=[REDACTED]"
  );
}

/** Prevent agent from silently changing assigned skill */
export function assertSkillUnchanged(envelope: TaskEnvelope, reportedSkillId?: string): void {
  if (!reportedSkillId) return;
  const a = envelope.skill_id;
  const b = reportedSkillId;
  if (a !== b && !a.startsWith(b) && !b.startsWith(a) && !b.includes(a) && !a.includes(b)) {
    throw new EnvelopeValidationError(
      `Agent reported skill_id ${reportedSkillId} but envelope assigned ${envelope.skill_id}`,
      "SCHEMA"
    );
  }
}
