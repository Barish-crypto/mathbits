import type {
  CursorTaskPayload,
  DispatchResult,
  HostDispatchFn,
  OrchestratorTask,
} from "../orchestrator/types.js";

/**
 * Build a Cursor Task payload with full skill instructions attached.
 * Does not invent a Node API for Task — only prepares + optional hostDispatch.
 */
export function buildCursorTaskPayload(task: OrchestratorTask): CursorTaskPayload {
  const brief = task.brief;
  const loaded = task.loaded_skill;

  const promptParts = [
    `# Subagent Task: ${task.task_id}`,
    ``,
    `## Objective`,
    brief?.objective || task.objective,
    ``,
    `## Assigned Skill`,
    `- skill_id: ${task.assigned_skill}`,
    `- role: ${task.assigned_agent_role}`,
    `- skill_md_bytes: ${loaded?.content_bytes ?? 0}`,
    `- version: ${loaded?.version_hint ?? "n/a"}`,
    ``,
    `## Skill Instructions (full SKILL.md — must follow)`,
    loaded?.skill_md_content || "(SKILL.md NOT LOADED — DO NOT PROCEED)",
    ``,
  ];

  if (loaded?.reference_md_content) {
    promptParts.push(`## Reference`, loaded.reference_md_content, ``);
  }

  promptParts.push(
    `## Input Artifacts`,
    JSON.stringify(
      (brief?.input_artifacts || []).map((a) => ({
        artifact_id: a.artifact_id,
        type: a.artifact_type,
        reference: a.content_reference,
        validation_status: a.validation_status,
      })),
      null,
      2
    ),
    ``,
    `## Output Schema`,
    JSON.stringify(brief?.output_schema || {}, null, 2),
    ``,
    `## Quality Requirements`,
    ...(brief?.quality_requirements || []).map((q) => `- ${q}`),
    ``,
    `## Restrictions`,
    ...(brief?.restrictions || []).map((r) => `- ${r}`),
    ``,
    `## Completion Criteria`,
    ...(brief?.completion_criteria || task.acceptance_criteria).map((c) => `- ${c}`),
    ``,
    `## Expected Response Format`,
    brief?.expected_response_format || "SkillResult JSON",
    ``,
    `Return a complete SkillResult. Do not claim success without evidence.`
  );

  return {
    description: `${task.assigned_skill}: ${task.objective.slice(0, 80)}`,
    prompt: promptParts.join("\n"),
    skill_id: task.assigned_skill,
    skill_name: loaded?.name || task.assigned_skill,
    skill_md_attached: Boolean(loaded?.ok && loaded.content_bytes > 0),
    skill_content_bytes: loaded?.content_bytes ?? 0,
    input_artifact_ids: task.input_artifacts.slice(),
    expected_response_format: brief?.expected_response_format || "SkillResult JSON",
    subagent_type: "generalPurpose",
  };
}

/**
 * Cursor Task adapter boundary.
 * - Without hostDispatch: returns prepared_only (NEEDS_REVIEW) — honest.
 * - With hostDispatch: forwards and records real_host_execution from host.
 */
export function createCursorTaskAdapter(opts?: {
  hostDispatch?: HostDispatchFn;
}): { dispatch: HostDispatchFn; name: "cursor_task"; prepare: typeof buildCursorTaskPayload } {
  return {
    name: "cursor_task",
    prepare: buildCursorTaskPayload,
    dispatch: async (_payload, task) => {
      const payload = buildCursorTaskPayload(task);

      if (!payload.skill_md_attached) {
        return {
          task_id: task.task_id,
          status: "FAILED",
          mode: "prepared_only",
          real_host_execution: false,
          artifacts: [],
          prepared_payload: payload,
          error: "Cannot dispatch Cursor Task without loaded SKILL.md",
          failure_class: "skill_missing",
        };
      }

      if (!opts?.hostDispatch) {
        task.status = "NEEDS_REVIEW";
        task.execution_mode = "prepared_only";
        return {
          task_id: task.task_id,
          status: "NEEDS_REVIEW",
          mode: "prepared_only",
          real_host_execution: false,
          artifacts: [],
          prepared_payload: payload,
          error:
            "Cursor Task payload prepared; no hostDispatch injected — not executed in Node",
          failure_class: "parallel_unavailable",
        } satisfies DispatchResult;
      }

      task.status = "DISPATCHED";
      task.execution_mode = "parallel_subagents";
      task.agent_identity = `cursor-task:${task.assigned_agent_role}`;
      const result = await opts.hostDispatch(payload, task);
      return {
        ...result,
        prepared_payload: payload,
        mode: result.mode || "cursor_task",
        real_host_execution: result.real_host_execution === true,
      };
    },
  };
}
