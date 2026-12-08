import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadRegistry } from "../src/registry.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";
import { detectHostCapabilities, selectExecutionMode } from "../src/adapters/host-adapter.js";
import { createCursorTaskAdapter, buildCursorTaskPayload } from "../src/adapters/cursor-task-adapter.js";
import { createSequentialAdapter } from "../src/adapters/sequential-adapter.js";
import { loadSkillById, buildAgentTaskBrief } from "../src/orchestrator/skill-loader.js";
import { getSkillById } from "../src/registry.js";
import { ArtifactManager } from "../src/orchestrator/artifact-manager.js";
import { makeDomainRunner } from "./helpers/m2-fixtures.js";
import type { OrchestratorTask } from "../src/orchestrator/types.js";

const reg = loadRegistry();

function sampleTask(): OrchestratorTask {
  const loaded = loadSkillById(reg, "02");
  const skill = getSkillById(reg, "02")!;
  const brief = buildAgentTaskBrief({
    objective: "Research binary search",
    loaded,
    skill,
    inputArtifacts: [],
    acceptanceCriteria: ["Report produced"],
  });
  return {
    task_id: "task-01-02",
    parent_task_id: null,
    objective: "Research binary search",
    assigned_skill: skill.skill_id,
    assigned_agent_role: "research",
    input_artifacts: [],
    expected_outputs: ["research_report"],
    dependencies: [],
    priority: 1,
    estimated_complexity: "medium",
    acceptance_criteria: ["Report produced"],
    status: "READY",
    retries: 0,
    loaded_skill: loaded,
    brief,
  };
}

describe("M2 dispatcher — adapters & sequential fallback", () => {
  it("host capability detection is honest (no fake Cursor Task API)", () => {
    const host = detectHostCapabilities();
    assert.equal(host.cursor_task_api_in_node, false);
    assert.equal(host.multi_task_available, false);
    assert.equal(host.concurrency_limit, null);
  });

  it("selectExecutionMode falls back to sequential by default", () => {
    const host = detectHostCapabilities();
    assert.equal(
      selectExecutionMode({ host, preferParallel: true, forceSequential: true }),
      "sequential"
    );
  });

  it("scenario: sequential fallback always available", async () => {
    const am = new ArtifactManager();
    const seq = createSequentialAdapter({ artifacts: am });
    const task = sampleTask();
    const payload = buildCursorTaskPayload(task);
    const result = await seq.dispatch(payload, task);
    assert.equal(result.mode, "sequential");
    assert.equal(result.real_host_execution, false);
    assert.equal(result.status, "COMPLETED");
    assert.ok(result.artifacts[0]?.artifact_type === "skill_ack");
  });

  it("cursor-task adapter prepares payload with full SKILL.md (prepared_only without host)", async () => {
    const adapter = createCursorTaskAdapter();
    const task = sampleTask();
    const result = await adapter.dispatch(buildCursorTaskPayload(task), task);
    assert.equal(result.mode, "prepared_only");
    assert.equal(result.real_host_execution, false);
    assert.equal(result.status, "NEEDS_REVIEW");
    assert.ok(result.prepared_payload?.skill_md_attached);
    assert.ok((result.prepared_payload?.skill_content_bytes || 0) > 100);
    assert.ok(result.prepared_payload?.prompt.includes(task.loaded_skill!.skill_md_content.slice(0, 80)));
  });

  it("scenario: parallel unavailable → sequential path in orchestrator", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      {
        objective: "Explain quicksort with animation",
        domain: "algorithm",
        constraints: { hostSupportsParallelSubagents: false },
      },
      {
        preferParallel: true,
        forceSequential: true,
        sequentialRunner: makeDomainRunner(am),
      },
      reg
    );
    assert.equal(report.host.cursor_task_api_in_node, false);
    assert.ok(report.real_vs_mock.sequential_local >= 1 || report.tasks.length >= 1);
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
  });

  it("mockDispatch is clearly not real host execution", async () => {
    const am = new ArtifactManager();
    const mock = makeDomainRunner(am);
    const { report } = await runOrchestrator(
      { objective: "Simple BFS explanation", domain: "algorithm" },
      { mockDispatch: mock, forceSequential: false, preferParallel: true },
      reg
    );
    assert.ok(report.real_vs_mock.mock_dispatches >= 1);
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
    assert.ok(report.limitations.some((l) => /mock/i.test(l)));
  });

  it("payload attaches input artifacts and quality requirements", () => {
    const task = sampleTask();
    const payload = buildCursorTaskPayload(task);
    assert.match(payload.prompt, /Quality Requirements/i);
    assert.match(payload.prompt, /Completion Criteria/i);
    assert.match(payload.prompt, /Skill Instructions/i);
  });
});
