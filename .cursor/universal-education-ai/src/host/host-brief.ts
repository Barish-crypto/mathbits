import type { TaskEnvelope } from "../bridge/bridge-types.js";
import type { HostAgentBrief } from "./host-types.js";

/**
 * Build a complete Agent brief for Cursor Task tool.
 * Includes full SKILL.md — naming a skill is not enough.
 */
export function buildHostAgentBrief(envelope: TaskEnvelope): HostAgentBrief {
  if (!envelope.skill_instructions || envelope.skill_instructions.length < 20) {
    throw new Error("Cannot build brief without loaded skill_instructions");
  }

  const cursor_task_description = `${envelope.skill_id}:${envelope.task_id}`.slice(0, 40);

  const cursor_task_prompt = [
    `# Host-Mediated Specialist Task`,
    ``,
    `execution_id: ${envelope.execution_id}`,
    `task_id: ${envelope.task_id}`,
    `skill_id: ${envelope.skill_id} (DO NOT CHANGE)`,
    `skill_version_hash: ${envelope.skill_version_hash}`,
    `role: ${envelope.role}`,
    ``,
    `## Objective`,
    envelope.objective,
    ``,
    `## Skill Instructions (full SKILL.md — follow exactly)`,
    envelope.skill_instructions,
    ``,
    envelope.reference_instructions
      ? `## Reference\n${envelope.reference_instructions}\n`
      : "",
    `## Input Artifacts`,
    JSON.stringify(envelope.inputs, null, 2),
    ``,
    `## Dependencies`,
    envelope.dependencies.length ? envelope.dependencies.join(", ") : "(none)",
    ``,
    `## Expected Outputs`,
    ...envelope.expected_outputs.map((o) => `- ${o}`),
    ``,
    `## Acceptance Criteria`,
    ...envelope.acceptance_criteria.map((c) => `- ${c}`),
    ``,
    `## Restrictions`,
    ...envelope.restrictions.map((r) => `- ${r}`),
    `- Do not silently change skill_id or role`,
    `- Do not invent citations or scientific claims without sources`,
    ``,
    `## Required Return Format`,
    `Return a single JSON object (optionally inside a fenced json block) with:`,
    `{`,
    `  "execution_id": "${envelope.execution_id}",`,
    `  "task_id": "${envelope.task_id}",`,
    `  "skill_id": "${envelope.skill_id}",`,
    `  "agent_identifier": "<your agent id or name>",`,
    `  "status": "COMPLETED" | "PARTIAL" | "FAILED",`,
    `  "summary": "<string>",`,
    `  "outputs": { ... },`,
    `  "artifacts": [{ "artifact_type", "filename_or_reference", "description", "content" }],`,
    `  "evidence": ["..."],`,
    `  "errors": []`,
    `}`,
    `Do not claim COMPLETED without artifacts and evidence.`,
  ]
    .filter((line) => line !== undefined)
    .join("\n");

  return {
    execution_id: envelope.execution_id,
    task_id: envelope.task_id,
    skill_id: envelope.skill_id,
    skill_version_hash: envelope.skill_version_hash,
    role: envelope.role,
    objective: envelope.objective,
    skill_instructions: envelope.skill_instructions,
    reference_instructions: envelope.reference_instructions,
    inputs: envelope.inputs,
    dependencies: envelope.dependencies.slice(),
    expected_outputs: envelope.expected_outputs.slice(),
    acceptance_criteria: envelope.acceptance_criteria.slice(),
    timeout_policy: envelope.timeout_policy,
    restrictions: envelope.restrictions.slice(),
    cursor_task_prompt,
    cursor_task_description,
  };
}
