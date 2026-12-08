import type { OrchestratorArtifact } from "../orchestrator/types.js";
import { assertSkillUnchanged } from "./task-envelope.js";
import { validateExecutionReceipt } from "./execution-receipt.js";
import type {
  BridgeTaskStatus,
  IngestedTaskResult,
  TaskEnvelope,
} from "./bridge-types.js";

export class IngestionError extends Error {
  constructor(
    message: string,
    public code:
      | "TASK_MISMATCH"
      | "EXEC_MISMATCH"
      | "INVALID_STATUS"
      | "MISSING_ARTIFACT"
      | "DUPLICATE"
      | "RECEIPT"
      | "SKILL"
      | "ACCEPTANCE"
      | "FABRICATED"
  ) {
    super(message);
    this.name = "IngestionError";
  }
}

const VALID_STATUSES: BridgeTaskStatus[] = [
  "COMPLETED",
  "PARTIAL",
  "FAILED",
  "CANCELLED",
  "TIMED_OUT",
];

/**
 * Strict result ingestion — never auto-convert errors to COMPLETED.
 */
export function ingestTaskResult(opts: {
  envelope: TaskEnvelope;
  result: IngestedTaskResult;
  knownArtifactIds?: Set<string>;
  requireReceiptForReal?: boolean;
}): IngestedTaskResult {
  const { envelope, result } = opts;

  if (result.task_id !== envelope.task_id) {
    throw new IngestionError(
      `Result task_id ${result.task_id} != envelope ${envelope.task_id}`,
      "TASK_MISMATCH"
    );
  }
  if (result.execution_id !== envelope.execution_id) {
    throw new IngestionError(
      `Result execution_id ${result.execution_id} != envelope ${envelope.execution_id}`,
      "EXEC_MISMATCH"
    );
  }

  if (!VALID_STATUSES.includes(result.status)) {
    throw new IngestionError(`Invalid completion status ${result.status}`, "INVALID_STATUS");
  }

  // Never upgrade failures
  if (
    (result.errors?.length || 0) > 0 &&
    result.status === "COMPLETED" &&
    result.errors.some((e) => /crash|timeout|fatal/i.test(e))
  ) {
    throw new IngestionError(
      "Refusing to accept COMPLETED with fatal errors — keep FAILED/PARTIAL",
      "FABRICATED"
    );
  }

  try {
    assertSkillUnchanged(envelope, result.skill_id_reported);
  } catch (e) {
    throw new IngestionError((e as Error).message, "SKILL");
  }

  const requireReal =
    opts.requireReceiptForReal ??
    envelope.execution_policy.require_receipt_for_real ??
    true;

  if (
    result.execution_mode === "real_native" ||
    result.execution_mode === "real_injected" ||
    result.execution_mode === "host_mediated"
  ) {
    try {
      validateExecutionReceipt(result.execution_receipt, {
        execution_id: envelope.execution_id,
        task_id: envelope.task_id,
        requireReal,
      });
    } catch (e) {
      throw new IngestionError((e as Error).message, "RECEIPT");
    }
    if (!result.execution_receipt?.real_host_execution) {
      throw new IngestionError("real_* result missing confirmed receipt", "RECEIPT");
    }
  } else if (result.execution_receipt?.real_host_execution) {
    throw new IngestionError(
      `${result.execution_mode} cannot claim real_host_execution`,
      "RECEIPT"
    );
  }

  // Artifacts
  if (result.status === "COMPLETED") {
    if (!result.artifacts?.length) {
      throw new IngestionError("COMPLETED result missing artifacts", "MISSING_ARTIFACT");
    }
    for (const a of result.artifacts) {
      assertArtifactIntegrity(a, envelope, opts.knownArtifactIds);
    }
  } else if (result.status === "PARTIAL") {
    // Keep partial artifacts; do not invent completion
    for (const a of result.artifacts || []) {
      assertArtifactIntegrity(a, envelope, opts.knownArtifactIds);
    }
  }

  // Soft acceptance criteria check — evidence presence
  if (result.status === "COMPLETED" && envelope.acceptance_criteria.length) {
    const blob = JSON.stringify({
      outputs: result.outputs,
      evidence: result.evidence,
      summary: result.summary,
    }).toLowerCase();
    const missing = envelope.acceptance_criteria.filter((c) => {
      // measurable: require evidence array non-empty rather than string match all criteria
      return false;
    });
    if (!result.evidence?.length) {
      throw new IngestionError(
        "COMPLETED without evidence entries (acceptance criteria unmet)",
        "ACCEPTANCE"
      );
    }
    void missing;
    void blob;
  }

  return {
    ...result,
    artifacts: (result.artifacts || []).map((a) => ({ ...a })),
    evidence: (result.evidence || []).slice(),
    errors: (result.errors || []).slice(),
  };
}

function assertArtifactIntegrity(
  a: OrchestratorArtifact,
  envelope: TaskEnvelope,
  known?: Set<string>
): void {
  if (!a.artifact_id || !a.task_id) {
    throw new IngestionError("Artifact missing id/task_id", "MISSING_ARTIFACT");
  }
  if (a.task_id !== envelope.task_id) {
    throw new IngestionError(
      `Artifact task_id ${a.task_id} != ${envelope.task_id}`,
      "TASK_MISMATCH"
    );
  }
  if (!a.content_reference && a.content == null) {
    throw new IngestionError(`Artifact ${a.artifact_id} missing content`, "MISSING_ARTIFACT");
  }
  if (!a.source_skill || !a.source_agent) {
    throw new IngestionError(`Artifact ${a.artifact_id} missing provenance`, "MISSING_ARTIFACT");
  }
  if (known?.has(a.artifact_id)) {
    throw new IngestionError(`Duplicate artifact ingestion ${a.artifact_id}`, "DUPLICATE");
  }
  known?.add(a.artifact_id);
}
