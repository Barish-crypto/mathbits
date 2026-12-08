/**
 * M2 test helpers — mock/injected runners clearly marked (not real Cursor Task).
 */
import type { SkillResult } from "../../src/types.js";
import type {
  ArtifactType,
  HostDispatchFn,
  OrchestratorTask,
} from "../../src/orchestrator/types.js";
import { ArtifactManager } from "../../src/orchestrator/artifact-manager.js";

export function makeDomainRunner(am: ArtifactManager): HostDispatchFn {
  return async (_payload, task) => {
    if (!task.loaded_skill?.ok) {
      return {
        task_id: task.task_id,
        status: "FAILED",
        mode: "mock",
        real_host_execution: false,
        artifacts: [],
        error: "Skill not loaded",
        failure_class: "skill_missing",
      };
    }

    const type = primaryArtifactType(task);
    const content = buildContent(task, type);
    const art = am.register({
      task_id: task.task_id,
      artifact_type: type,
      filename_or_reference: `${task.assigned_skill}-out.json`,
      description: `Mock domain output for ${task.assigned_skill}`,
      content_reference: `mock://${task.task_id}/${type}`,
      content,
      source_agent: `mock:${task.assigned_agent_role}`,
      source_skill: task.assigned_skill,
      dependencies: task.input_artifacts.slice(),
      validation_status: "PASSED",
    });

    const skill_result: SkillResult = {
      skill_id: task.assigned_skill,
      status: "COMPLETED",
      output: content as Record<string, unknown>,
      evidence: [
        `MOCK runner — not real Cursor Task`,
        `Loaded ${task.loaded_skill.content_bytes} bytes from ${task.loaded_skill.skill_md_path}`,
        ...(type === "scientific_evidence"
          ? ["Verified claim list present"]
          : [`Produced ${type}`]),
      ],
      validation_status: "PASSED",
      errors: [],
      artifact_references: [
        {
          id: art.artifact_id,
          kind: type,
          produced_by_skill: task.assigned_skill,
          notes: "mock",
        },
      ],
      unresolved_issues: [],
    };

    return {
      task_id: task.task_id,
      status: "COMPLETED",
      mode: "mock",
      real_host_execution: false,
      skill_result,
      artifacts: [art],
    };
  };
}

function primaryArtifactType(task: OrchestratorTask): ArtifactType {
  if (task.expected_outputs[0]) return task.expected_outputs[0] as ArtifactType;
  if (task.assigned_skill.includes("fact-checker") || task.assigned_skill.startsWith("12")) {
    return "scientific_evidence";
  }
  return "other";
}

function buildContent(task: OrchestratorTask, type: ArtifactType): Record<string, unknown> {
  if (type === "scientific_evidence") {
    return {
      approved: true,
      claims: [
        {
          id: "c1",
          statement: `Core claim for: ${task.objective.slice(0, 80)}`,
          verdict: "supported",
          sources: ["mock-source"],
        },
      ],
      evidence: ["mock evidence entry — unit test only"],
    };
  }
  if (type === "research_report") {
    return {
      summary: `Research stub for ${task.objective}`,
      claims: [{ id: "r1", statement: "placeholder research claim", verdict: "supported" }],
      references: [],
    };
  }
  return {
    type,
    skill: task.assigned_skill,
    objective: task.objective,
    mock: true,
  };
}

/** Fail on first dispatch for recovery tests */
export function makeFailingRunner(message: string): HostDispatchFn {
  return async (_payload, task) => ({
    task_id: task.task_id,
    status: "FAILED",
    mode: "mock",
    real_host_execution: false,
    artifacts: [],
    error: message,
    failure_class: "agent_failure",
  });
}

/** Fail N times then succeed */
export function makeFlakyRunner(am: ArtifactManager, failTimes: number): HostDispatchFn {
  const counts = new Map<string, number>();
  const ok = makeDomainRunner(am);
  return async (payload, task) => {
    const n = (counts.get(task.task_id) || 0) + 1;
    counts.set(task.task_id, n);
    if (n <= failTimes) {
      return {
        task_id: task.task_id,
        status: "FAILED",
        mode: "mock",
        real_host_execution: false,
        artifacts: [],
        error: `Transient failure ${n}`,
        failure_class: "agent_failure",
      };
    }
    return ok(payload, task);
  };
}
