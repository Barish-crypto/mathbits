import type { OrchestratorArtifact, OrchestratorTask, QualityGateResult } from "../orchestrator/types.js";
import { detectContradictions } from "./agent-output-validator.js";

/**
 * Six quality gates for supervisor validation.
 * Gate 4 (scientific accuracy) requires actual evidence — assigning skill 12 is not enough.
 */
export function runQualityGates(opts: {
  tasks: OrchestratorTask[];
  artifacts: OrchestratorArtifact[];
  requireScience?: boolean;
}): QualityGateResult[] {
  const { tasks, artifacts } = opts;
  const gates: QualityGateResult[] = [];

  // 1 Task completeness
  const incomplete = tasks.filter(
    (t) => t.status !== "COMPLETED" && t.status !== "CANCELLED"
  );
  gates.push({
    gate: "task_completeness",
    passed: incomplete.length === 0 && tasks.length > 0,
    details:
      incomplete.length === 0
        ? [`All ${tasks.length} tasks completed`]
        : incomplete.map((t) => `${t.task_id}:${t.status}`),
  });

  // 2 Skill compliance
  const unloaded = tasks.filter((t) => !t.loaded_skill?.ok);
  gates.push({
    gate: "skill_compliance",
    passed: unloaded.length === 0 && tasks.every((t) => t.loaded_skill?.content_bytes),
    details:
      unloaded.length === 0
        ? ["All tasks loaded real SKILL.md content"]
        : unloaded.map((t) => `${t.task_id}: skill not loaded (${t.loaded_skill?.error || "missing"})`),
  });

  // 3 Artifact validity
  const invalidArts = artifacts.filter(
    (a) =>
      a.validation_status === "FAILED" ||
      (!a.content_reference && a.content == null)
  );
  const missingExpected = tasks.filter((t) => {
    if (t.status !== "COMPLETED") return false;
    return !artifacts.some((a) => a.task_id === t.task_id);
  });
  gates.push({
    gate: "artifact_validity",
    passed: invalidArts.length === 0 && missingExpected.length === 0,
    details: [
      ...invalidArts.map((a) => `Invalid ${a.artifact_id}`),
      ...missingExpected.map((t) => `No artifact for completed ${t.task_id}`),
      ...(invalidArts.length === 0 && missingExpected.length === 0
        ? [`${artifacts.length} artifacts valid`]
        : []),
    ],
  });

  // 4 Scientific accuracy — require evidence, not mere skill assignment
  const scienceTasks = tasks.filter(
    (t) => t.assigned_skill.includes("fact-checker") || t.assigned_skill.startsWith("12")
  );
  const scienceArts = artifacts.filter((a) => a.artifact_type === "scientific_evidence");
  const contradictions = detectContradictions(artifacts);
  const scienceNeeded = opts.requireScience || scienceTasks.length > 0;
  let sciencePassed = true;
  const scienceDetails: string[] = [];

  if (scienceNeeded) {
    if (!scienceTasks.length) {
      sciencePassed = false;
      scienceDetails.push("Scientific content expected but fact-checker task not present");
    } else if (!scienceArts.length) {
      sciencePassed = false;
      scienceDetails.push("Fact-checker assigned but no scientific_evidence artifact");
    } else {
      const withEvidence = scienceArts.filter((a) => {
        const c = a.content;
        if (!c || typeof c !== "object") return false;
        const ev = (c as { evidence?: unknown[] }).evidence;
        const claims = (c as { claims?: unknown[] }).claims;
        return (Array.isArray(ev) && ev.length > 0) || (Array.isArray(claims) && claims.length > 0);
      });
      if (!withEvidence.length) {
        sciencePassed = false;
        scienceDetails.push("scientific_evidence artifacts lack claims/evidence payloads");
      } else {
        scienceDetails.push(`${withEvidence.length} evidence artifact(s) present`);
      }
    }
    if (contradictions.length) {
      sciencePassed = false;
      scienceDetails.push(...contradictions);
    }
  } else {
    scienceDetails.push("Scientific accuracy gate not required for this objective");
  }

  gates.push({
    gate: "scientific_accuracy",
    passed: sciencePassed,
    details: scienceDetails,
    evidence_required: scienceNeeded,
    evidence_present: scienceArts.length > 0,
  });

  // 5 Output quality
  const failedResults = tasks.filter(
    (t) => t.skill_result?.validation_status === "FAILED" || t.status === "FAILED"
  );
  gates.push({
    gate: "output_quality",
    passed: failedResults.length === 0,
    details:
      failedResults.length === 0
        ? ["No failed skill_results"]
        : failedResults.map((t) => `${t.task_id}: ${t.failure_reason || t.skill_result?.errors?.join(";")}`),
  });

  // 6 Final integration
  const blocked = tasks.some((t) => t.status === "BLOCKED");
  const conflicts = artifacts.filter((a) => a.stale || (a.conflict_with && a.conflict_with.length));
  const integrationOk =
    !blocked &&
    conflicts.length === 0 &&
    gates.slice(0, 5).every((g) => g.passed || g.gate === "scientific_accuracy" && !scienceNeeded);

  gates.push({
    gate: "final_integration",
    passed:
      gates.filter((g) => g.gate !== "final_integration").every((g) => g.passed) &&
      !blocked &&
      conflicts.length === 0,
    details: [
      blocked ? "Blocked tasks remain" : "No blocked tasks",
      conflicts.length ? `${conflicts.length} artifact conflicts` : "No artifact conflicts",
      integrationOk ? "Ready for handoff" : "Integration incomplete",
    ],
  });

  return gates;
}
