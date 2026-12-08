import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadRegistry } from "../src/registry.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";
import { ArtifactManager } from "../src/orchestrator/artifact-manager.js";
import {
  applyRecoveryAction,
  classifyFailure,
  planRecovery,
} from "../src/orchestrator/recovery-manager.js";
import { supervise, requestCorrection } from "../src/orchestrator/supervisor.js";
import { detectContradictions, validateAgentOutput } from "../src/validation/agent-output-validator.js";
import { markBlockedByFailedDeps } from "../src/orchestrator/dependency-manager.js";
import {
  makeDomainRunner,
  makeFailingRunner,
  makeFlakyRunner,
} from "./helpers/m2-fixtures.js";
import type { OrchestratorArtifact, OrchestratorTask } from "../src/orchestrator/types.js";

const reg = loadRegistry();

describe("M2 recovery & supervisor", () => {
  it("scenario: missing Skill → skill_missing failure, no fake complete", async () => {
    const am = new ArtifactManager();
    // Force a task that references an unknown skill via mock that fails load path
    const { report } = await runOrchestrator(
      { objective: "Explain insertion sort", domain: "algorithm" },
      {
        forceSequential: true,
        sequentialRunner: async (_p, task) => {
          task.loaded_skill = {
            skill_id: "missing",
            name: "missing",
            folder: "",
            skill_md_path: "",
            skill_md_content: "",
            content_bytes: 0,
            loaded_at: new Date().toISOString(),
            version_hint: "",
            ok: false,
            error: "Unknown skill",
          };
          return {
            task_id: task.task_id,
            status: "FAILED",
            mode: "sequential",
            real_host_execution: false,
            artifacts: [],
            error: "Unknown skill",
            failure_class: "skill_missing",
          };
        },
        maxRetries: 1,
      },
      reg
    );
    // Runner overrides after load — recovery should not mark COMPLETED overall without approval
    assert.ok(
      report.status === "FAILED" ||
        report.status === "NEEDS_REVIEW" ||
        report.status === "BLOCKED" ||
        report.tasks.some((t) => t.status === "FAILED")
    );
    assert.ok(!report.supervisor?.approved || report.tasks.some((t) => t.status === "FAILED"));
  });

  it("scenario: failed agent with bounded retry then escalate", async () => {
    const { report } = await runOrchestrator(
      { objective: "Explain merge sort", domain: "algorithm" },
      {
        forceSequential: true,
        sequentialRunner: makeFailingRunner("agent crashed"),
        maxRetries: 2,
      },
      reg
    );
    assert.ok(report.recovery_log.length >= 1);
    const escalated = report.recovery_log.some((r) => r.action === "escalate");
    const retries = report.recovery_log.filter((r) => r.action === "retry");
    assert.ok(retries.length >= 1 || escalated);
    assert.ok(report.tasks.some((t) => t.status === "FAILED"));
    assert.ok(report.tasks.every((t) => t.status !== "COMPLETED" || t.retries <= 2));
    // Never infinite retry
    assert.ok(report.tasks.every((t) => t.retries <= 2));
  });

  it("scenario: retry succeeds within limit (flaky)", async () => {
    const am = new ArtifactManager();
    const { report } = await runOrchestrator(
      { objective: "Simple stack data structure explanation", domain: "algorithm" },
      {
        forceSequential: true,
        sequentialRunner: makeFlakyRunner(am, 1),
        maxRetries: 2,
      },
      reg
    );
    assert.ok(report.tasks.some((t) => t.status === "COMPLETED"));
    assert.ok(report.recovery_log.some((r) => r.action === "retry") || report.tasks.some((t) => t.retries >= 1));
  });

  it("scenario: retry exhaustion", () => {
    const task: OrchestratorTask = {
      task_id: "t1",
      parent_task_id: null,
      objective: "x",
      assigned_skill: "02",
      assigned_agent_role: "research",
      input_artifacts: [],
      expected_outputs: [],
      dependencies: [],
      priority: 1,
      estimated_complexity: "low",
      acceptance_criteria: ["a"],
      status: "FAILED",
      retries: 2,
    };
    const action = planRecovery(task, "agent_failure", "boom", { maxRetries: 2 });
    assert.equal(action.action, "escalate");
    applyRecoveryAction(task, action);
    assert.equal(task.status, "FAILED");
  });

  it("scenario: invalid artifact rejected", () => {
    const task: OrchestratorTask = {
      task_id: "t1",
      parent_task_id: null,
      objective: "x",
      assigned_skill: "02",
      assigned_agent_role: "research",
      input_artifacts: [],
      expected_outputs: ["research_report"],
      dependencies: [],
      priority: 1,
      estimated_complexity: "low",
      acceptance_criteria: ["a"],
      status: "RUNNING",
      retries: 0,
      loaded_skill: {
        skill_id: "02",
        name: "algorithm-researcher",
        folder: "algorithm-researcher",
        skill_md_path: "/x",
        skill_md_content: "content",
        content_bytes: 7,
        loaded_at: new Date().toISOString(),
        version_hint: "abc",
        ok: true,
      },
    };
    const v = validateAgentOutput(
      task,
      {
        skill_id: "02",
        status: "COMPLETED",
        output: {},
        evidence: [],
        validation_status: "PASSED",
        errors: [],
        artifact_references: [],
        unresolved_issues: [],
      },
      []
    );
    assert.equal(v.ok, false);
    assert.ok(v.errors.some((e) => /artifact/i.test(e)));
  });

  it("scenario: dependency failure blocks downstream", () => {
    const tasks: OrchestratorTask[] = [
      {
        task_id: "a",
        parent_task_id: null,
        objective: "a",
        assigned_skill: "02",
        assigned_agent_role: "research",
        input_artifacts: [],
        expected_outputs: [],
        dependencies: [],
        priority: 1,
        estimated_complexity: "low",
        acceptance_criteria: [],
        status: "FAILED",
        retries: 0,
        failure_class: "agent_failure",
      },
      {
        task_id: "b",
        parent_task_id: null,
        objective: "b",
        assigned_skill: "12",
        assigned_agent_role: "qa",
        input_artifacts: [],
        expected_outputs: [],
        dependencies: ["a"],
        priority: 2,
        estimated_complexity: "low",
        acceptance_criteria: [],
        status: "PENDING",
        retries: 0,
      },
    ];
    markBlockedByFailedDeps(tasks);
    assert.equal(tasks[1].status, "BLOCKED");
    assert.equal(tasks[1].failure_class, "dependency_failure");
  });

  it("scenario: conflicting science claims → supervisor rejection", () => {
    const arts: OrchestratorArtifact[] = [
      {
        artifact_id: "a1",
        task_id: "t1",
        artifact_type: "scientific_evidence",
        filename_or_reference: "e1.json",
        description: "e1",
        content_reference: "inline://1",
        content: {
          claims: [{ statement: "Light escapes black holes", verdict: "true" }],
          evidence: ["x"],
        },
        created_at: new Date().toISOString(),
        validation_status: "PASSED",
        source_agent: "qa",
        source_skill: "12",
        dependencies: [],
        version: 1,
      },
      {
        artifact_id: "a2",
        task_id: "t2",
        artifact_type: "scientific_evidence",
        filename_or_reference: "e2.json",
        description: "e2",
        content_reference: "inline://2",
        content: {
          claims: [{ statement: "Light escapes black holes", verdict: "false" }],
          evidence: ["y"],
        },
        created_at: new Date().toISOString(),
        validation_status: "PASSED",
        source_agent: "qa",
        source_skill: "12",
        dependencies: [],
        version: 1,
      },
    ];
    const contradictions = detectContradictions(arts);
    assert.ok(contradictions.length >= 1);

    const tasks: OrchestratorTask[] = [
      {
        task_id: "t1",
        parent_task_id: null,
        objective: "check",
        assigned_skill: "12",
        assigned_agent_role: "qa",
        input_artifacts: [],
        expected_outputs: ["scientific_evidence"],
        dependencies: [],
        priority: 1,
        estimated_complexity: "medium",
        acceptance_criteria: ["evidence"],
        status: "COMPLETED",
        retries: 0,
        loaded_skill: {
          skill_id: "12",
          name: "scientific-accuracy-fact-checker",
          folder: "x",
          skill_md_path: "x",
          skill_md_content: "y",
          content_bytes: 1,
          loaded_at: new Date().toISOString(),
          version_hint: "z",
          ok: true,
        },
      },
    ];
    const report = supervise({ tasks, artifacts: arts, requireScience: true });
    assert.equal(report.approved, false);
    assert.ok(report.corrections_requested.length >= 1);
  });

  it("scenario: supervisor rejection via requestCorrection", () => {
    const task: OrchestratorTask = {
      task_id: "t1",
      parent_task_id: null,
      objective: "x",
      assigned_skill: "08",
      assigned_agent_role: "design",
      input_artifacts: [],
      expected_outputs: ["script"],
      dependencies: [],
      priority: 1,
      estimated_complexity: "low",
      acceptance_criteria: [],
      status: "COMPLETED",
      retries: 0,
    };
    requestCorrection(task, "Script missing learning objectives");
    assert.equal(task.status, "NEEDS_REVIEW");
    assert.equal(task.failure_class, "supervisor_rejection");
  });

  it("classifyFailure maps parallel unavailable", () => {
    assert.equal(classifyFailure({ parallelUnavailable: true }), "parallel_unavailable");
    const task: OrchestratorTask = {
      task_id: "t1",
      parent_task_id: null,
      objective: "x",
      assigned_skill: "02",
      assigned_agent_role: "research",
      input_artifacts: [],
      expected_outputs: [],
      dependencies: [],
      priority: 1,
      estimated_complexity: "low",
      acceptance_criteria: [],
      status: "READY",
      retries: 0,
    };
    const action = planRecovery(task, "parallel_unavailable", "no multi-task", { maxRetries: 2 });
    assert.equal(action.action, "fallback_sequential");
  });

  it("scenario: default sequential without domain runner → supervisor may reject science gate", async () => {
    const { report } = await runOrchestrator(
      {
        objective: "Black hole educational video with scientific verification",
        domain: "physics",
        sciencePipeline: true,
      },
      { forceSequential: true, maxRetries: 0 },
      reg
    );
    // skill_ack is not scientific_evidence — supervisor should not claim science accuracy
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
    if (report.supervisor) {
      const sci = report.supervisor.gates.find((g) => g.gate === "scientific_accuracy");
      if (sci?.evidence_required) {
        assert.equal(sci.passed, false);
        assert.equal(report.supervisor.approved, false);
      }
    }
  });
});
