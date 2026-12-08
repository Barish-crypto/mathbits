import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadRegistry } from "../src/registry.js";
import { loadSkillById } from "../src/orchestrator/skill-loader.js";
import {
  createExecutionBridge,
  detectBridgeHostCapabilities,
  buildTaskEnvelope,
  EnvelopeValidationError,
  ingestTaskResult,
  IngestionError,
  createExecutionReceipt,
  ReceiptError,
  HostRegistry,
  newHostRunId,
  type HostExecutor,
  type IngestedTaskResult,
  type TaskEnvelope,
} from "../src/bridge/index.js";
import type { OrchestratorTask } from "../src/orchestrator/types.js";
import { runOrchestrator } from "../src/orchestrator/orchestrator.js";

const reg = loadRegistry();

function researchTask(): OrchestratorTask {
  const loaded = loadSkillById(reg, "02");
  return {
    task_id: "task-01-02",
    parent_task_id: null,
    objective: "Research bubble sort",
    assigned_skill: loaded.skill_id,
    assigned_agent_role: "research",
    input_artifacts: [],
    expected_outputs: ["research_report"],
    dependencies: [],
    priority: 1,
    estimated_complexity: "medium",
    acceptance_criteria: ["Structured research artifact", "Evidence listed"],
    status: "READY",
    retries: 0,
    loaded_skill: loaded,
  };
}

function makeInjectedExecutor(store: Map<string, IngestedTaskResult>): HostExecutor {
  return {
    capabilities: () =>
      detectBridgeHostCapabilities({
        hostIdentifier: "test-injected",
        canLaunchTask: true,
        canReceiveResult: true,
        canCollectArtifacts: true,
        canCancelTask: true,
        supportsParallelExecution: true,
        maxConcurrency: 2,
      }),
    async submit(envelope) {
      const host_run_id = newHostRunId("inj");
      // stash empty until collect fills from store keyed by task
      store.set(host_run_id, store.get(envelope.task_id)!);
      return { host_run_id, started_at: new Date().toISOString() };
    },
    async status() {
      return "RUNNING";
    },
    async collect(host_run_id) {
      const r = store.get(host_run_id);
      if (!r) throw new Error("missing result");
      return r;
    },
    async cancel() {
      return { ok: true, reason: "cancelled" };
    },
  };
}

describe("M2.1 bridge — capabilities & envelope", () => {
  it("1. capability detection defaults unknown/false honestly", () => {
    const caps = detectBridgeHostCapabilities();
    assert.equal(caps.canLaunchTask, false);
    assert.equal(caps.supportsParallelExecution, false);
    assert.equal(caps.maxConcurrency, null);
    assert.equal(caps.capabilityClassification.launch_from_node, "UNSUPPORTED");
  });

  it("2. unknown capabilities stay unknown", () => {
    const caps = detectBridgeHostCapabilities({
      canCancelTask: "unknown",
      supportsStreaming: "unknown",
      maxConcurrency: "unknown",
    });
    assert.equal(caps.canCancelTask, "unknown");
    assert.equal(caps.supportsStreaming, "unknown");
    assert.equal(caps.maxConcurrency, "unknown");
    assert.notEqual(caps.canCancelTask, true);
  });

  it("3. TaskEnvelope validation loads real SKILL.md", () => {
    const task = researchTask();
    const env = buildTaskEnvelope({
      execution_id: "exec-1",
      task,
      reg,
      completedDependencyIds: [],
    });
    assert.equal(env.envelope_version, "1.0.0");
    assert.ok(env.skill_instructions.length > 100);
    assert.equal(env.skill_id, task.assigned_skill);
    assert.ok(env.skill_version_hash.length > 0);
  });

  it("rejects missing skill envelope", () => {
    const task = researchTask();
    task.assigned_skill = "99-missing";
    task.loaded_skill = {
      skill_id: "99",
      name: "x",
      folder: "",
      skill_md_path: "",
      skill_md_content: "",
      content_bytes: 0,
      loaded_at: new Date().toISOString(),
      version_hint: "",
      ok: false,
      error: "Unknown",
    };
    assert.throws(
      () =>
        buildTaskEnvelope({
          execution_id: "e",
          task,
          reg,
        }),
      EnvelopeValidationError
    );
  });

  it("rejects unmet dependencies", () => {
    const task = researchTask();
    task.dependencies = ["task-dep"];
    assert.throws(
      () =>
        buildTaskEnvelope({
          execution_id: "e",
          task,
          reg,
          completedDependencyIds: [],
        }),
      (e: Error) => e instanceof EnvelopeValidationError && e.code === "DEPENDENCY"
    );
  });
});

describe("M2.1 bridge — adapters & labeling", () => {
  it("4. real adapter injection with receipt", async () => {
    const task = researchTask();
    const envelope = buildTaskEnvelope({
      execution_id: "exec-inj",
      task,
      reg,
    });
    const result: IngestedTaskResult = {
      execution_id: "exec-inj",
      task_id: task.task_id,
      agent_identifier: "injected-agent-1",
      execution_mode: "real_injected",
      status: "COMPLETED",
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      summary: "Research complete",
      outputs: { summary: "bubble sort O(n^2)" },
      artifacts: [
        {
          artifact_id: "art-1",
          task_id: task.task_id,
          artifact_type: "research_report",
          filename_or_reference: "research.json",
          description: "research",
          content_reference: "inline://research",
          content: { summary: "bubble sort" },
          created_at: new Date().toISOString(),
          validation_status: "PASSED",
          source_agent: "injected-agent-1",
          source_skill: task.assigned_skill,
          dependencies: [],
          version: 1,
        },
      ],
      evidence: ["complexity cited"],
      errors: [],
      execution_receipt: createExecutionReceipt({
        execution_id: "exec-inj",
        task_id: task.task_id,
        host_identifier: "test-injected",
        host_run_id: "will-replace",
        execution_mode: "real_injected",
        host_confirmation: "HOST_TOKEN_ABC",
      }),
      skill_id_reported: task.assigned_skill,
    };

    const store = new Map<string, IngestedTaskResult>();
    store.set(task.task_id, result);
    const executor = makeInjectedExecutor(store);
    const bridge = createExecutionBridge({ hostExecutor: executor });

    // Fix collect to use host_run mapping properly
    const originalSubmit = executor.submit.bind(executor);
    executor.submit = async (env) => {
      const sub = await originalSubmit(env);
      result.execution_receipt = createExecutionReceipt({
        execution_id: env.execution_id,
        task_id: env.task_id,
        host_identifier: "test-injected",
        host_run_id: sub.host_run_id,
        execution_mode: "real_injected",
        host_confirmation: "HOST_TOKEN_ABC",
      });
      store.set(sub.host_run_id, result);
      return sub;
    };

    const sub = await bridge.submitTask({ envelope });
    assert.equal(sub.execution_mode, "real_injected");
    assert.ok(sub.host_run_id);
    const collected = await bridge.collectTaskResult(task.task_id);
    assert.equal(collected.execution_receipt?.real_host_execution, true);
    assert.equal(collected.execution_mode, "real_injected");
    bridge.dispose();
  });

  it("5. native adapter unavailable — not real_native", () => {
    const regHost = new HostRegistry();
    const native = regHost.get("native_unavailable");
    assert.ok(native);
    assert.notEqual(native!.execution_mode, "real_native");
    assert.equal(native!.capabilities.canLaunchTask, false);
  });

  it("6. manual host workflow writes envelope + host_action", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m21-manual-"));
    const bridge = createExecutionBridge({
      manualDir: dir,
      defaultModePreference: ["manual_host"],
    });
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-man", task, reg });
    const sub = await bridge.submitTask({ envelope });
    assert.equal(sub.execution_mode, "manual_host");
    assert.equal(sub.waiting_for_host, true);
    assert.equal(sub.host_action?.autonomous, false);
    assert.ok(sub.host_action?.envelope_path);
    assert.equal(fs.existsSync(sub.host_action!.envelope_path!), true);
    bridge.dispose();
  });

  it("7. prepared-only / sequential labeling never real", async () => {
    const bridge = createExecutionBridge({
      defaultModePreference: ["sequential"],
    });
    const task = researchTask();
    const envelope = buildTaskEnvelope({
      execution_id: "exec-seq",
      task,
      reg,
      execution_policy: { mode_preference: ["sequential"] },
    });
    await bridge.submitTask({ envelope });
    const result = await bridge.collectTaskResult(task.task_id);
    assert.equal(result.execution_mode, "sequential");
    assert.equal(result.execution_receipt?.real_host_execution, false);
    bridge.dispose();
  });

  it("8. mock labeling — allowMock required", async () => {
    const bridge = createExecutionBridge({
      allowMock: true,
      defaultModePreference: ["mock"],
    });
    const task = researchTask();
    const envelope = buildTaskEnvelope({
      execution_id: "exec-mock",
      task,
      reg,
      execution_policy: { mode_preference: ["mock"] },
    });
    const sub = await bridge.submitTask({ envelope });
    assert.equal(sub.execution_mode, "mock");
    bridge.dispose();
  });

  it("9. receipt validation rejects forged real mode", () => {
    assert.throws(
      () =>
        createExecutionReceipt({
          execution_id: "e",
          task_id: "t",
          host_identifier: "h",
          host_run_id: "r",
          execution_mode: "real_injected",
          host_confirmation: "FORGED_BY_PACKAGE",
        }),
      ReceiptError
    );
  });
});

describe("M2.1 bridge — ingestion, concurrency, recovery", () => {
  it("10-11. result ingestion + invalid task id", () => {
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-i", task, reg });
    const good: IngestedTaskResult = {
      execution_id: "exec-i",
      task_id: task.task_id,
      agent_identifier: "a",
      execution_mode: "sequential",
      status: "COMPLETED",
      started_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      summary: "ok",
      outputs: {},
      artifacts: [
        {
          artifact_id: "a1",
          task_id: task.task_id,
          artifact_type: "skill_ack",
          filename_or_reference: "x",
          description: "x",
          content_reference: "inline://x",
          content: {},
          created_at: new Date().toISOString(),
          validation_status: "PASSED",
          source_agent: "a",
          source_skill: task.assigned_skill,
          dependencies: [],
          version: 1,
        },
      ],
      evidence: ["e"],
      errors: [],
      execution_receipt: createExecutionReceipt({
        execution_id: "exec-i",
        task_id: task.task_id,
        host_identifier: "h",
        host_run_id: "r",
        execution_mode: "sequential",
        host_confirmation: "nonreal:sequential",
      }),
    };
    const ingested = ingestTaskResult({ envelope, result: good });
    assert.equal(ingested.status, "COMPLETED");

    assert.throws(
      () =>
        ingestTaskResult({
          envelope,
          result: { ...good, task_id: "WRONG" },
        }),
      IngestionError
    );
  });

  it("12. missing artifacts rejected on COMPLETED", () => {
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-ma", task, reg });
    assert.throws(
      () =>
        ingestTaskResult({
          envelope,
          result: {
            execution_id: "exec-ma",
            task_id: task.task_id,
            agent_identifier: "a",
            execution_mode: "sequential",
            status: "COMPLETED",
            started_at: new Date().toISOString(),
            completed_at: new Date().toISOString(),
            summary: "x",
            outputs: {},
            artifacts: [],
            evidence: ["e"],
            errors: [],
            execution_receipt: null,
          },
        }),
      IngestionError
    );
  });

  it("13-14. duplicate submissions + idempotency", async () => {
    const bridge = createExecutionBridge({ defaultModePreference: ["sequential"] });
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-idem", task, reg });
    const a = await bridge.submitTask({ envelope });
    const b = await bridge.submitTask({ envelope });
    assert.match(b.error || "", /Idempotent|Duplicate/i);
    assert.equal(a.task_id, b.task_id);
    bridge.dispose();
  });

  it("15-16. dependency ordering via envelope + concurrency limit", async () => {
    const task = researchTask();
    task.dependencies = ["upstream"];
    assert.throws(() =>
      buildTaskEnvelope({
        execution_id: "e",
        task,
        reg,
        completedDependencyIds: [],
      })
    );
    const ok = buildTaskEnvelope({
      execution_id: "e",
      task,
      reg,
      completedDependencyIds: ["upstream"],
    });
    assert.ok(ok);

    const bridge = createExecutionBridge({
      hostExecutor: {
        capabilities: () =>
          detectBridgeHostCapabilities({
            hostIdentifier: "lim",
            canLaunchTask: true,
            canReceiveResult: true,
            supportsParallelExecution: true,
            maxConcurrency: 1,
          }),
        async submit() {
          return { host_run_id: newHostRunId() };
        },
        async status() {
          return "RUNNING";
        },
        async collect() {
          throw new Error("unused");
        },
      },
    });
    assert.equal(bridge.getConcurrencyState(), "VERIFIED");
    bridge.dispose();
  });

  it("17. submission timeout", async () => {
    const bridge = createExecutionBridge({
      defaultModePreference: ["real_injected"],
      hostExecutor: {
        capabilities: () =>
          detectBridgeHostCapabilities({
            hostIdentifier: "slow",
            canLaunchTask: true,
            canReceiveResult: true,
          }),
        async submit() {
          await new Promise((r) => setTimeout(r, 500));
          return { host_run_id: "late" };
        },
        async status() {
          return "RUNNING";
        },
        async collect() {
          throw new Error("no");
        },
      },
    });
    const task = researchTask();
    task.task_id = "task-timeout-01";
    const envelope = buildTaskEnvelope({
      execution_id: "exec-to",
      task,
      reg,
      timeout_policy: { submission_ms: 40, execution_ms: 1000, result_collection_ms: 1000 },
      execution_policy: { mode_preference: ["real_injected"], idempotency_key: "idem-to-1" },
    });
    const sub = await bridge.submitTask({ envelope });
    assert.equal(sub.execution_mode, "real_injected");
    assert.ok(
      sub.status === "TIMED_OUT" || /timeout/i.test(sub.error || ""),
      `expected timeout, got status=${sub.status} error=${sub.error}`
    );
    bridge.dispose();
  });

  it("18. cancellation unsupported reported honestly", async () => {
    const bridge = createExecutionBridge({ defaultModePreference: ["sequential"] });
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-c", task, reg });
    await bridge.submitTask({ envelope });
    const cancel = await bridge.cancelTask(task.task_id);
    assert.equal(cancel.cancellation_supported, false);
    bridge.dispose();
  });

  it("19. cancellation supported via injected host", async () => {
    const bridge = createExecutionBridge({
      hostExecutor: {
        capabilities: () =>
          detectBridgeHostCapabilities({
            hostIdentifier: "c",
            canLaunchTask: true,
            canReceiveResult: true,
            canCancelTask: true,
          }),
        async submit() {
          return { host_run_id: "run-c" };
        },
        async status() {
          return "RUNNING";
        },
        async collect() {
          throw new Error("no");
        },
        async cancel() {
          return { ok: true };
        },
      },
    });
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-c2", task, reg });
    await bridge.submitTask({ envelope });
    const cancel = await bridge.cancelTask(task.task_id);
    assert.equal(cancel.cancellation_supported, true);
    assert.equal(cancel.ok, true);
    bridge.dispose();
  });

  it("20. host disconnection / collect failure stays failed", async () => {
    const bridge = createExecutionBridge({
      defaultModePreference: ["real_injected"],
      hostExecutor: {
        capabilities: () =>
          detectBridgeHostCapabilities({
            hostIdentifier: "disc",
            canLaunchTask: true,
            canReceiveResult: true,
          }),
        async submit() {
          return { host_run_id: "gone" };
        },
        async status() {
          return "RUNNING";
        },
        async collect() {
          throw new Error("Host disconnection");
        },
      },
    });
    const task = researchTask();
    task.task_id = "task-disc-01";
    const envelope = buildTaskEnvelope({
      execution_id: "exec-d",
      task,
      reg,
      execution_policy: { mode_preference: ["real_injected"], idempotency_key: "idem-disc" },
    });
    const sub = await bridge.submitTask({ envelope });
    assert.equal(sub.execution_mode, "real_injected");
    await assert.rejects(bridge.collectTaskResult(task.task_id), /Host disconnection|timeout/i);
    assert.equal(bridge.getTaskStatus(task.task_id), "TIMED_OUT");
    bridge.dispose();
  });

  it("21. partial completion remains partial", () => {
    const task = researchTask();
    const envelope = buildTaskEnvelope({ execution_id: "exec-p", task, reg });
    const partial = ingestTaskResult({
      envelope,
      result: {
        execution_id: "exec-p",
        task_id: task.task_id,
        agent_identifier: "a",
        execution_mode: "sequential",
        status: "PARTIAL",
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        summary: "partial",
        outputs: {},
        artifacts: [
          {
            artifact_id: "p1",
            task_id: task.task_id,
            artifact_type: "other",
            filename_or_reference: "p",
            description: "p",
            content_reference: "inline://p",
            content: { partial: true },
            created_at: new Date().toISOString(),
            validation_status: "PARTIAL",
            source_agent: "a",
            source_skill: task.assigned_skill,
            dependencies: [],
            version: 1,
          },
        ],
        evidence: ["partial evidence"],
        errors: ["incomplete section"],
        execution_receipt: null,
      },
    });
    assert.equal(partial.status, "PARTIAL");
  });

  it("22. M1/M2 backward compatibility via orchestrator + bridge sequential", async () => {
    const bridge = createExecutionBridge({ defaultModePreference: ["sequential"] });
    const { report } = await runOrchestrator(
      { objective: "Explain insertion sort", domain: "algorithm" },
      { executionBridge: bridge, forceSequential: true },
      reg
    );
    assert.ok(report.tasks.length >= 1);
    assert.equal(report.real_vs_mock.real_host_dispatches, 0);
    assert.ok(report.limitations.some((l) => /LIVE_EXECUTION_NOT_AVAILABLE|canLaunchTask/i.test(l)));
    bridge.dispose();
  });
});
