import type {
  ArtifactRef,
  ExecutionFailure,
  ExecutionMode,
  ExecutionStep,
  RoutePlan,
  SkillResult,
  TaskStatus,
} from "./types.js";

/**
 * Platform capability probe for M1.
 * Parallel waves are planning metadata only unless hostSupportsParallelSubagents === true.
 * Never claim subagents ran without host confirmation.
 */
export function resolveExecutionMode(
  plan: RoutePlan,
  opts: { hostSupportsParallelSubagents?: boolean; preferParallel?: boolean } = {}
): ExecutionMode {
  const hasWideWave = plan.waves.some((w) => w.length > 1);
  if (opts.preferParallel && opts.hostSupportsParallelSubagents === true && hasWideWave) {
    return "parallel_subagents";
  }
  return "sequential";
}

export function buildExecutionSteps(
  plan: RoutePlan,
  mode: ExecutionMode = "sequential",
  priorArtifacts: ArtifactRef[] = []
): ExecutionStep[] {
  const artifactIds = priorArtifacts.map((a) => a.id);

  if (mode === "parallel_subagents") {
    return plan.waves.map((wave, i) => ({
      step_index: i,
      skill_ids: wave.slice(),
      mode: "run_parallel_wave" as const,
      wait_for: i === 0 ? [] : [i - 1],
      note:
        wave.length > 1
          ? "Independent READY wave — only execute if host confirmed multi-Task support"
          : "Single skill wave",
      input_artifact_ids: artifactIds.slice(),
    }));
  }

  return plan.execution_order.map((id, i) => ({
    step_index: i,
    skill_ids: [id],
    mode: "run_sequential_step" as const,
    wait_for: i === 0 ? [] : [i - 1],
    note: "Pass prior artifacts as input; do not assume shared memory across agents",
    input_artifact_ids: artifactIds.slice(),
  }));
}

/** Record a step failure — planner does not invent recovery success. */
export function handleStepFailure(
  step_index: number,
  skill_id: string,
  error: string,
  opts?: { retryable?: boolean }
): ExecutionFailure {
  return {
    step_index,
    skill_id,
    error,
    failed_status: "FAILED",
    next_action: opts?.retryable
      ? `RETRY_SKILL_${skill_id}`
      : `HALT_AND_RETURN_TO_ORCHESTRATOR`,
  };
}

/**
 * Merge skill results into an artifact list (deterministic ids).
 * Does not fabricate file paths — only keeps what the skill result provides.
 */
export function collectArtifactsFromSkillResults(results: SkillResult[]): ArtifactRef[] {
  const out: ArtifactRef[] = [];
  for (const r of results) {
    for (const a of r.artifact_references) {
      out.push(a);
    }
    if (r.status === "COMPLETED" && r.output && typeof r.output === "object") {
      const pathVal = r.output["path"];
      if (typeof pathVal === "string") {
        out.push({
          id: `art-${r.skill_id}`,
          kind: "skill_output",
          path: pathVal,
          produced_by_skill: r.skill_id,
        });
      }
    }
  }
  return out;
}

export function formatExecutionPlan(plan: RoutePlan, mode?: ExecutionMode): string {
  const m = mode || plan.execution_mode;
  const steps = buildExecutionSteps(plan, m);
  const lines = [
    `# Execution plan (${m})`,
    `Objective: ${plan.objective}`,
    `Domain: ${plan.domain}`,
    `Skills: ${plan.selected_skills.join(", ")}`,
    `Order: ${plan.execution_order.join(" → ")}`,
    plan.needs_clarification ? `Clarification: ${plan.clarification_questions.join(" | ")}` : "",
    "",
    "## Steps",
  ].filter(Boolean);
  for (const s of steps) {
    lines.push(
      `${s.step_index}. [${s.mode}] ${s.skill_ids.join(" + ")}` +
        (s.wait_for.length ? ` (wait: ${s.wait_for.join(",")})` : "") +
        ` — ${s.note}`
    );
  }
  lines.push("");
  lines.push(
    "NOTE: This planner does not execute Skills. Host must load SKILL.md / Task agents and verify outputs."
  );
  return lines.join("\n");
}

export function markBlockedAfterFailure(
  results: SkillResult[],
  failure: ExecutionFailure
): TaskStatus {
  void results;
  void failure;
  return "BLOCKED";
}
