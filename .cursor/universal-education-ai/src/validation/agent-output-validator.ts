import type { SkillResult, ValidationStatus } from "../types.js";
import type { OrchestratorArtifact, OrchestratorTask } from "../orchestrator/types.js";

export interface AgentOutputValidation {
  ok: boolean;
  validation_status: ValidationStatus;
  errors: string[];
  warnings: string[];
}

/**
 * Validate a single agent/skill result against task expectations.
 * Does not invent success — missing artifacts fail.
 */
export function validateAgentOutput(
  task: OrchestratorTask,
  result: SkillResult | undefined,
  produced: OrchestratorArtifact[]
): AgentOutputValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!result) {
    return {
      ok: false,
      validation_status: "FAILED",
      errors: ["Missing SkillResult"],
      warnings,
    };
  }

  if (!task.loaded_skill?.ok) {
    errors.push("Skill instructions were not loaded before execution");
  }

  if (result.status === "FAILED" || result.status === "BLOCKED") {
    errors.push(`Agent reported status ${result.status}`);
  }

  if (result.validation_status === "FAILED") {
    errors.push("Agent validation_status=FAILED");
  }

  if (!produced.length && !(result.artifact_references && result.artifact_references.length)) {
    errors.push("No artifacts produced");
  }

  for (const a of produced) {
    if (!a.content_reference && a.content == null) {
      errors.push(`Artifact ${a.artifact_id} missing content`);
    }
    if (a.validation_status === "FAILED") {
      errors.push(`Artifact ${a.artifact_id} marked FAILED`);
    }
  }

  // Expected output types — soft check
  for (const expected of task.expected_outputs) {
    const hit = produced.some((p) => p.artifact_type === expected) ||
      (result.artifact_references || []).some((r) => r.kind === expected);
    if (!hit) warnings.push(`Expected artifact type not found: ${expected}`);
  }

  if (task.assigned_skill.includes("fact-checker") || task.assigned_skill.startsWith("12")) {
    const evidence = result.evidence || [];
    if (!evidence.length) {
      errors.push("Fact-checker result lacks evidence entries");
    }
    const out = result.output || {};
    if (out["approved"] === true && !evidence.length) {
      errors.push("Cannot approve scientific accuracy without evidence");
    }
  }

  const ok = errors.length === 0 && (result.status === "COMPLETED" || result.status === "PARTIAL");
  return {
    ok,
    validation_status: ok ? "PASSED" : errors.length ? "FAILED" : "PARTIAL",
    errors,
    warnings,
  };
}

export function detectContradictions(
  artifacts: OrchestratorArtifact[]
): string[] {
  const claims = new Map<string, { artifact_id: string; value: string }[]>();
  const contradictions: string[] = [];

  for (const a of artifacts) {
    if (a.artifact_type !== "scientific_evidence" && a.artifact_type !== "research_report") continue;
    const content = a.content;
    if (!content || typeof content !== "object") continue;
    const claimList = (content as { claims?: Array<{ id?: string; statement?: string; verdict?: string }> }).claims;
    if (!Array.isArray(claimList)) continue;
    for (const c of claimList) {
      if (!c.statement) continue;
      const key = c.statement.trim().toLowerCase();
      const entry = { artifact_id: a.artifact_id, value: String(c.verdict || "") };
      const list = claims.get(key) || [];
      list.push(entry);
      claims.set(key, list);
    }
  }

  for (const [statement, list] of claims) {
    const verdicts = new Set(list.map((x) => x.value.toLowerCase()).filter(Boolean));
    if (verdicts.has("true") && verdicts.has("false")) {
      contradictions.push(`Contradictory verdicts for claim: "${statement}"`);
    }
    if (verdicts.has("supported") && verdicts.has("refuted")) {
      contradictions.push(`Contradictory support for claim: "${statement}"`);
    }
  }

  return contradictions;
}
