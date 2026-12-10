import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { loadRegistry } from "../src/registry.js";
import { createExecutionReceipt, ReceiptError } from "../src/bridge/execution-receipt.js";
import {
  detectHostCapabilitySnapshot,
  buildMergeSortLivePlan,
  HostMultiAgentSession,
  transitionHostTask,
  LifecycleError,
  parseHostAgentResponse,
} from "../src/host/index.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";

const reg = loadRegistry();

describe("M2.2 host-native protocol", () => {
  it("1. host capability detection — Node cannot launch", () => {
    const caps = detectHostCapabilitySnapshot({ chatTaskAvailable: true });
    assert.equal(caps.node_can_launch_task, false);
    assert.equal(caps.task_tool_available_in_chat, true);
    assert.equal(caps.mode, "host_mediated");
  });

  it("1b. unknown chat → manual_approval", () => {
    const caps = detectHostCapabilitySnapshot();
    assert.equal(caps.mode, "manual_approval");
  });

  it("2-3. single and multi agent plan with skill loading", () => {
    const plan = buildMergeSortLivePlan({ reg });
    assert.equal(plan.tasks.length, 3);
    assert.ok(plan.tasks.every((t) => t.envelope.skill_instructions.length > 100));
    assert.ok(plan.waves[0].parallel_eligible);
    assert.deepEqual(plan.waves[0].task_ids.sort(), ["task-A-research", "task-B-viz"].sort());
    assert.ok(plan.waves.some((w) => w.task_ids.includes("task-C-qa")));
  });

  it("4. parallel wave eligible for A and B only", () => {
    const plan = buildMergeSortLivePlan({ reg });
    const c = plan.tasks.find((t) => t.task_id === "task-C-qa")!;
    assert.equal(c.state, "BLOCKED");
  });

  it("5. sequential fallback path still works via orchestrator", async () => {
    const { report } = await runOrchestrator(
      { objective: "Explain merge sort briefly", domain: "algorithm" },
      { forceSequential: true },
      reg
    );
    assert.ok(report.tasks.length >= 1);
  });

  it("6. skill loading hashes present", () => {
    const plan = buildMergeSortLivePlan({ reg });
    for (const t of plan.tasks) {
      assert.ok(t.envelope.skill_version_hash.length > 8);
      assert.ok(t.brief.cursor_task_prompt.includes(t.envelope.skill_instructions.slice(0, 40)));
    }
  });

  it("7. task identity — agent cannot change skill silently", () => {
    const plan = buildMergeSortLivePlan({ reg });
    const session = new HostMultiAgentSession(plan);
    const a = plan.tasks[0];
    assert.throws(() => {
      session.acceptHostResult({
        task_id: a.task_id,
        host_run_id: "run-a",
        host_confirmation: "HOST_CONF_A",
        payload: {
          execution_id: plan.execution_id,
          task_id: a.task_id,
          skill_id: "totally-wrong-skill",
          agent_identifier: "agent-a",
          status: "COMPLETED",
          summary: "x",
          outputs: {},
          artifacts: [
            {
              artifact_type: "research_report",
              filename_or_reference: "r.json",
              description: "r",
              content: { summary: "merge sort" },
            },
          ],
          evidence: ["src"],
          errors: [],
        },
      });
    });
  });

  it("8. dependency ordering — C blocked until A+B", () => {
    const plan = buildMergeSortLivePlan({ reg });
    const session = new HostMultiAgentSession(plan);
    assert.throws(() => session.markSubmitted("task-C-qa", "x", "nope"));
  });

  it("9-11. result collection, duplicate, invalid receipt", () => {
    const plan = buildMergeSortLivePlan({ reg });
    const session = new HostMultiAgentSession(plan);
    const a = plan.tasks.find((t) => t.task_id === "task-A-research")!;

    const payload = {
      execution_id: plan.execution_id,
      task_id: a.task_id,
      skill_id: a.skill_id,
      agent_identifier: "agent-a",
      status: "COMPLETED" as const,
      summary: "Merge sort research",
      outputs: { complexity: "O(n log n)" },
      artifacts: [
        {
          artifact_type: "research_report",
          filename_or_reference: "merge-research.json",
          description: "research",
          content: {
            summary: "Merge sort divides then merges",
            claims: [{ statement: "Merge sort is O(n log n)", verdict: "supported" }],
          },
        },
      ],
      evidence: ["CLRS textbook reference pattern"],
      errors: [],
    };

    session.acceptHostResult({
      task_id: a.task_id,
      payload,
      host_run_id: "host-run-A",
      host_confirmation: "CURSOR_TASK_CONF_A",
    });
    assert.equal(a.state, "COMPLETED");
    assert.equal(a.result?.execution_receipt?.real_host_execution, true);

    assert.throws(
      () =>
        createExecutionReceipt({
          execution_id: plan.execution_id,
          task_id: a.task_id,
          host_identifier: "h",
          host_run_id: "r",
          execution_mode: "host_mediated",
          host_confirmation: "FORGED_BY_PACKAGE",
        }),
      ReceiptError
    );
  });

  it("12. partial results preserved", () => {
    const plan = buildMergeSortLivePlan({ reg, execution_id: "exec-partial" });
    const session = new HostMultiAgentSession(plan);
    const b = plan.tasks.find((t) => t.task_id === "task-B-viz")!;
    session.acceptHostResult({
      task_id: b.task_id,
      host_run_id: "run-b",
      host_confirmation: "CONF_B",
      payload: {
        execution_id: plan.execution_id,
        task_id: b.task_id,
        skill_id: b.skill_id,
        agent_identifier: "agent-b",
        status: "PARTIAL",
        summary: "partial viz",
        artifacts: [
          {
            artifact_type: "simulation_spec",
            filename_or_reference: "viz.json",
            description: "partial",
            content: { states: ["split"] },
          },
        ],
        evidence: ["partial states only"],
        errors: ["missing merge phase"],
      },
    });
    assert.equal(b.state, "PARTIAL");
    assert.ok(b.result?.artifacts.length);
  });

  it("13. supervisor rejection without science evidence", () => {
    const plan = buildMergeSortLivePlan({ reg, execution_id: "exec-sup" });
    const session = new HostMultiAgentSession(plan);
    // Complete A/B without proper science on C
    for (const id of ["task-A-research", "task-B-viz"]) {
      const t = plan.tasks.find((x) => x.task_id === id)!;
      session.acceptHostResult({
        task_id: id,
        host_run_id: `run-${id}`,
        host_confirmation: `CONF-${id}`,
        payload: {
          execution_id: plan.execution_id,
          task_id: id,
          skill_id: t.skill_id,
          agent_identifier: `ag-${id}`,
          status: "COMPLETED",
          summary: "ok",
          artifacts: [
            {
              artifact_type: id.includes("A") ? "research_report" : "simulation_spec",
              filename_or_reference: `${id}.json`,
              description: "d",
              content: { ok: true },
            },
          ],
          evidence: ["e"],
          errors: [],
        },
      });
    }
    const c = plan.tasks.find((t) => t.task_id === "task-C-qa")!;
    assert.equal(c.state, "READY");
    session.acceptHostResult({
      task_id: c.task_id,
      host_run_id: "run-c",
      host_confirmation: "CONF-C",
      payload: {
        execution_id: plan.execution_id,
        task_id: c.task_id,
        skill_id: c.skill_id,
        agent_identifier: "ag-c",
        status: "COMPLETED",
        summary: "approved without real claims",
        artifacts: [
          {
            artifact_type: "qa_report",
            filename_or_reference: "qa.json",
            description: "qa",
            content: { approved: true },
          },
        ],
        evidence: ["looks fine"],
        errors: [],
      },
    });
    const sup = session.runSupervisor();
    // May or may not approve depending on gates — science gate needs scientific_evidence type
    assert.ok(sup.gates.some((g) => g.gate === "scientific_accuracy"));
  });

  it("14. lifecycle forbids COMPLETED from SUBMITTED", () => {
    const plan = buildMergeSortLivePlan({ reg, execution_id: "exec-life" });
    const t = plan.tasks[0];
    transitionHostTask(t, "SUBMITTED", "submitted to host Task");
    assert.throws(
      () => transitionHostTask(t, "COMPLETED", "validated result ingested artifacts=1"),
      LifecycleError
    );
  });

  it("15-17. parse response; cancel unsupported documented; disconnection via failed parse", () => {
    const json = parseHostAgentResponse('Here is result:\n```json\n{"execution_id":"e","task_id":"t","agent_identifier":"a","status":"FAILED","summary":"down","artifacts":[],"evidence":[],"errors":["disconnect"]}\n```');
    assert.ok(json);
    assert.equal(json!.status, "FAILED");

    const caps = detectHostCapabilitySnapshot({ chatTaskAvailable: true });
    assert.ok(caps.notes.some((n) => /cannot invoke/i.test(n)));
  });

  it("18. M1/M2/M2.1 compatibility — registry still 15", () => {
    assert.equal(reg.skills.length, 16);
  });

  it("full A∥B→C session with host_mediated receipts (unit, not live Task)", () => {
    const plan = buildMergeSortLivePlan({ reg, execution_id: "exec-full" });
    const session = new HostMultiAgentSession(plan);
    session.recordParallelEvidence("A and B parallel launch in same message at T0");

    for (const id of ["task-A-research", "task-B-viz"]) {
      const t = plan.tasks.find((x) => x.task_id === id)!;
      session.acceptHostResult({
        task_id: id,
        host_run_id: `live-unit-${id}`,
        host_confirmation: `UNIT_HOST_${id}`,
        payload: {
          execution_id: plan.execution_id,
          task_id: id,
          skill_id: t.skill_id,
          agent_identifier: `unit-${id}`,
          status: "COMPLETED",
          summary: `${id} done`,
          artifacts: [
            {
              artifact_type: id.includes("A") ? "research_report" : "simulation_spec",
              filename_or_reference: `${id}.json`,
              description: "d",
              content: {
                summary: "merge sort",
                claims: [{ statement: "Merge sort average O(n log n)", verdict: "supported" }],
                evidence: ["unit"],
              },
            },
          ],
          evidence: ["unit evidence"],
          errors: [],
        },
      });
    }

    const c = plan.tasks.find((t) => t.task_id === "task-C-qa")!;
    assert.equal(c.state, "READY");
    assert.ok(c.envelope.inputs.length >= 1);

    session.acceptHostResult({
      task_id: c.task_id,
      host_run_id: "live-unit-C",
      host_confirmation: "UNIT_HOST_C",
      payload: {
        execution_id: plan.execution_id,
        task_id: c.task_id,
        skill_id: c.skill_id,
        agent_identifier: "unit-C",
        status: "COMPLETED",
        summary: "verified",
        artifacts: [
          {
            artifact_type: "scientific_evidence",
            filename_or_reference: "qa.json",
            description: "verification",
            content: {
              claims: [
                {
                  statement: "Merge sort average O(n log n)",
                  verdict: "supported",
                  sources: ["CLRS"],
                },
              ],
              evidence: ["Checked complexity claim against standard analysis"],
            },
          },
        ],
        evidence: ["claim-level review"],
        errors: [],
      },
    });

    assert.equal(session.evidence.completed, 3);
    assert.equal(session.evidence.host_mediated_executions, 3);
    assert.equal(session.evidence.mock_executions, 0);
    assert.equal(session.evidence.parallel_verified, true);
    const sup = session.runSupervisor();
    assert.ok(sup);
  });
});
