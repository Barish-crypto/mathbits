import type { SkillResult } from "../types.js";
import type {
  DispatchResult,
  HostDispatchFn,
  OrchestratorArtifact,
  OrchestratorTask,
} from "../orchestrator/types.js";
import { ArtifactManager } from "../orchestrator/artifact-manager.js";

/**
 * Always-available sequential adapter.
 * Executes one task at a time; validates skill was loaded; hands off artifacts.
 * Without a runner, produces an honest skill_ack proving load+brief — not a fake specialist run.
 */
export function createSequentialAdapter(opts?: {
  runner?: HostDispatchFn;
  artifacts?: ArtifactManager;
}): { dispatch: HostDispatchFn; name: "sequential" } {
  const artifacts = opts?.artifacts || new ArtifactManager();

  const defaultRunner: HostDispatchFn = async (_payload, task) => {
    if (!task.loaded_skill?.ok || !task.brief) {
      return {
        task_id: task.task_id,
        status: "FAILED",
        mode: "sequential",
        real_host_execution: false,
        artifacts: [],
        error: "Skill not loaded or brief missing — cannot dispatch",
        failure_class: "skill_missing",
      };
    }

    // Honest local acknowledgment: proves live skill loading + handoff plumbing.
    // Does NOT claim specialist research/video production occurred.
    const ackContent = {
      kind: "skill_ack",
      skill_id: task.assigned_skill,
      skill_version: task.loaded_skill.version_hint,
      content_bytes: task.loaded_skill.content_bytes,
      objective: task.brief.objective,
      input_artifact_ids: task.input_artifacts.slice(),
      note: "Sequential local ack — specialist content requires host agent or injected runner",
    };

    const art = artifacts.register({
      task_id: task.task_id,
      artifact_type: "skill_ack",
      filename_or_reference: `${task.assigned_skill}-ack.json`,
      description: `Loaded skill ${task.assigned_skill} (${task.loaded_skill.content_bytes} bytes)`,
      content_reference: `inline://${task.task_id}/skill_ack`,
      content: ackContent,
      source_agent: `sequential:${task.assigned_agent_role}`,
      source_skill: task.assigned_skill,
      dependencies: task.input_artifacts.slice(),
      validation_status: "PASSED",
    });

    const skill_result: SkillResult = {
      skill_id: task.assigned_skill,
      status: "COMPLETED",
      output: ackContent,
      evidence: [
        `Loaded SKILL.md from ${task.loaded_skill.skill_md_path}`,
        `version_hint=${task.loaded_skill.version_hint}`,
      ],
      validation_status: "PASSED",
      errors: [],
      artifact_references: [
        {
          id: art.artifact_id,
          kind: "skill_ack",
          produced_by_skill: task.assigned_skill,
          notes: "Local sequential acknowledgment",
        },
      ],
      unresolved_issues: [
        "Specialist domain output not generated in Node sequential default runner",
      ],
    };

    return {
      task_id: task.task_id,
      status: "COMPLETED",
      mode: "sequential",
      real_host_execution: false,
      skill_result,
      artifacts: [art],
    };
  };

  const runner = opts?.runner || defaultRunner;

  return {
    name: "sequential",
    dispatch: async (payload, task) => {
      task.status = "RUNNING";
      task.started_at = new Date().toISOString();
      task.execution_mode = "sequential";
      task.agent_identity = `sequential:${task.assigned_agent_role}`;

      const result = await runner(payload, task);
      task.finished_at = new Date().toISOString();
      task.skill_result = result.skill_result;
      if (result.status === "COMPLETED") task.status = "COMPLETED";
      else if (result.status === "FAILED") {
        task.status = "FAILED";
        task.failure_reason = result.error;
        task.failure_class = result.failure_class;
      } else task.status = result.status;

      return {
        ...result,
        mode: "sequential",
        real_host_execution: result.real_host_execution === true,
      };
    },
  };
}

/** Helper for tests: runner that emits typed domain artifacts. */
export function createInjectedSequentialRunner(
  produce: (task: OrchestratorTask) => {
    artifacts: Omit<Parameters<ArtifactManager["register"]>[0], "task_id" | "source_skill" | "source_agent">[];
    skill_result: SkillResult;
  },
  am: ArtifactManager
): HostDispatchFn {
  return async (_payload, task) => {
    if (!task.loaded_skill?.ok) {
      return {
        task_id: task.task_id,
        status: "FAILED",
        mode: "sequential",
        real_host_execution: false,
        artifacts: [],
        error: "Skill not loaded",
        failure_class: "skill_missing",
      };
    }
    const produced = produce(task);
    const arts: OrchestratorArtifact[] = produced.artifacts.map((a) =>
      am.register({
        ...a,
        task_id: task.task_id,
        source_agent: `injected:${task.assigned_agent_role}`,
        source_skill: task.assigned_skill,
      })
    );
    return {
      task_id: task.task_id,
      status: produced.skill_result.status,
      mode: "sequential",
      real_host_execution: false,
      skill_result: produced.skill_result,
      artifacts: arts,
    };
  };
}
