import crypto from "node:crypto";
import type { SkillsRegistryFile } from "../types.js";
import { buildTaskEnvelope } from "../bridge/task-envelope.js";
import { loadSkillById } from "../orchestrator/skill-loader.js";
import { supervise } from "../orchestrator/supervisor.js";
import type { OrchestratorArtifact, OrchestratorTask } from "../orchestrator/types.js";
import { buildHostAgentBrief } from "./host-brief.js";
import { assertNotInferredComplete, transitionHostTask } from "./host-task-lifecycle.js";
import {
  adaptHostAgentResult,
  parseHostAgentResponse,
  type HostRawAgentPayload,
} from "./host-result-adapter.js";
import type {
  HostCapabilitySnapshot,
  HostMultiAgentPlan,
  HostSessionEvidence,
  HostTaskRecord,
  HostWave,
} from "./host-types.js";

export function detectHostCapabilitySnapshot(
  opts?: { chatTaskAvailable?: boolean }
): HostCapabilitySnapshot {
  const chat = opts?.chatTaskAvailable === true;
  return {
    task_tool_available_in_chat: chat,
    node_can_launch_task: false,
    parallel_tasks_in_chat: chat ? true : "unknown",
    mode: chat ? "host_mediated" : "manual_approval",
    notes: [
      "Node cannot invoke Cursor Task",
      chat
        ? "Chat host Task tool available — host-mediated execution permitted"
        : "Chat Task availability unknown/false — manual approval or HOST_EXECUTION_BLOCKED",
    ],
  };
}

function toOrchestratorTask(partial: {
  task_id: string;
  skill_id: string;
  objective: string;
  role: OrchestratorTask["assigned_agent_role"];
  expected: string[];
  priority: number;
}): OrchestratorTask {
  return {
    task_id: partial.task_id,
    parent_task_id: null,
    objective: partial.objective,
    assigned_skill: partial.skill_id,
    assigned_agent_role: partial.role,
    input_artifacts: [],
    expected_outputs: partial.expected,
    dependencies: [],
    priority: partial.priority,
    estimated_complexity: "medium",
    acceptance_criteria: [
      "Produces structured artifact matching expected type",
      "Includes evidence array with concrete claims",
      "Does not invent unsupported citations",
      `Addresses: ${partial.objective.slice(0, 100)}`,
    ],
    status: "PENDING",
    retries: 0,
  };
}

/** Canonical M2.2 live plan: A∥B → C (Merge Sort). */
export function buildMergeSortLivePlan(opts: {
  reg: SkillsRegistryFile;
  objective?: string;
  execution_id?: string;
}): HostMultiAgentPlan {
  const execution_id = opts.execution_id || `exec-m22-${Date.now()}`;
  const session_id = `sess-${crypto.randomBytes(4).toString("hex")}`;
  const objective =
    opts.objective ||
    "Merge Sort educational package: research + visualization + scientific verification";

  const specs: Array<{
    task_id: string;
    skillKey: string;
    role: OrchestratorTask["assigned_agent_role"];
    objective: string;
    deps: string[];
    expected: string[];
    priority: number;
  }> = [
    {
      task_id: "task-A-research",
      skillKey: "02",
      role: "research",
      objective:
        "Research Merge Sort for educational use. Produce structured research artifact with algorithm steps, complexity, and sources.",
      deps: [],
      expected: ["research_report"],
      priority: 1,
    },
    {
      task_id: "task-B-viz",
      skillKey: "04",
      role: "simulation",
      objective:
        "Create a Merge Sort visualization specification: visual states, transitions, labels, and timing. Structured visualization artifact.",
      deps: [],
      expected: ["mathematical_model", "simulation_spec"],
      priority: 2,
    },
    {
      task_id: "task-C-qa",
      skillKey: "12",
      role: "qa",
      objective:
        "Independently verify Merge Sort research and visualization. Produce verification report with claim-level evidence. Do not approve without evidence.",
      deps: ["task-A-research", "task-B-viz"],
      expected: ["scientific_evidence", "qa_report"],
      priority: 3,
    },
  ];

  const records: HostTaskRecord[] = [];
  for (const s of specs) {
    const loaded = loadSkillById(opts.reg, s.skillKey);
    if (!loaded.ok) {
      throw new Error(`Cannot plan: skill ${s.skillKey} failed to load: ${loaded.error}`);
    }
    const t = toOrchestratorTask({
      task_id: s.task_id,
      skill_id: loaded.skill_id,
      objective: s.objective,
      role: s.role,
      expected: s.expected,
      priority: s.priority,
    });
    t.loaded_skill = loaded;

    const envelope = buildTaskEnvelope({
      execution_id,
      task: t,
      reg: opts.reg,
      completedDependencyIds: [],
      execution_policy: {
        mode_preference: ["host_mediated", "manual_host"],
        require_receipt_for_real: true,
        idempotency_key: `idem:${execution_id}:${s.task_id}`,
      },
    });
    envelope.dependencies = s.deps.slice();

    const brief = buildHostAgentBrief(envelope);
    const now = new Date().toISOString();
    const initial = s.deps.length ? "BLOCKED" : "READY";
    records.push({
      task_id: s.task_id,
      execution_id,
      skill_id: envelope.skill_id,
      state: initial,
      transitions: [
        {
          from: "CREATED",
          to: initial as "READY" | "BLOCKED",
          at: now,
          evidence:
            initial === "READY"
              ? "Independent task ready for host Cursor Task dispatch"
              : `Blocked until dependencies complete: ${s.deps.join(", ")}`,
        },
      ],
      envelope,
      brief,
      host_run_id: null,
      agent_identifier: null,
      submitted_at: null,
      running_at: null,
      completed_at: null,
      result: null,
      errors: [],
    });
  }

  return {
    session_id,
    objective,
    execution_id,
    tasks: records,
    waves: computeHostWaves(records),
    notes: [
      "Wave 0: task-A-research ∥ task-B-viz via host Task",
      "Wave 1: task-C-qa after A and B ingested",
      "Node does not launch Tasks — chat host must",
    ],
  };
}

export const buildHostMultiAgentPlan = buildMergeSortLivePlan;

export function computeHostWaves(tasks: HostTaskRecord[]): HostWave[] {
  const remaining = new Set(tasks.map((t) => t.task_id));
  const completed = new Set<string>();
  const byId = new Map(tasks.map((t) => [t.task_id, t]));
  const waves: HostWave[] = [];
  let guard = 0;
  while (remaining.size && guard++ < 50) {
    const ready = [...remaining].filter((id) => {
      const t = byId.get(id)!;
      return t.envelope.dependencies.every((d) => completed.has(d));
    });
    if (!ready.length) {
      waves.push({ wave_index: waves.length, task_ids: [...remaining], parallel_eligible: false });
      break;
    }
    ready.sort();
    waves.push({
      wave_index: waves.length,
      task_ids: ready,
      parallel_eligible: ready.length > 1,
    });
    for (const id of ready) {
      remaining.delete(id);
      completed.add(id);
    }
  }
  return waves;
}

export class HostMultiAgentSession {
  plan: HostMultiAgentPlan;
  evidence: HostSessionEvidence;
  private artifactStore: OrchestratorArtifact[] = [];

  constructor(plan: HostMultiAgentPlan, hostIdentifier = "cursor-chat-task") {
    this.plan = plan;
    this.evidence = {
      session_id: plan.session_id,
      host_identifier: hostIdentifier,
      tasks_submitted: 0,
      agents_started: 0,
      completed: 0,
      failed: 0,
      needs_review: 0,
      mock_executions: 0,
      manual_executions: 0,
      host_mediated_executions: 0,
      parallel_verified: false,
      parallel_evidence: [],
      skill_instructions_loaded: plan.tasks.every(
        (t) => t.envelope.skill_instructions.length > 50
      ),
    };
  }

  getTask(task_id: string): HostTaskRecord {
    const t = this.plan.tasks.find((x) => x.task_id === task_id);
    if (!t) throw new Error(`Unknown task ${task_id}`);
    return t;
  }

  markSubmitted(task_id: string, host_run_id: string, evidence: string): void {
    const t = this.getTask(task_id);
    if (t.state === "BLOCKED") {
      throw new Error(`Cannot submit blocked task ${task_id}`);
    }
    if (t.state === "READY") {
      transitionHostTask(t, "SUBMITTED", evidence);
    }
    t.host_run_id = host_run_id;
    this.evidence.tasks_submitted += 1;
  }

  markRunning(task_id: string, agent_identifier: string, evidence: string): void {
    const t = this.getTask(task_id);
    if (t.state === "READY") {
      transitionHostTask(t, "SUBMITTED", "Submitted immediately before run");
      this.evidence.tasks_submitted += 1;
    }
    if (t.state === "SUBMITTED") {
      transitionHostTask(t, "RUNNING", evidence);
    }
    t.agent_identifier = agent_identifier;
    this.evidence.agents_started += 1;
  }

  acceptHostResult(opts: {
    task_id: string;
    payload: HostRawAgentPayload;
    host_run_id: string;
    host_confirmation: string;
  }): void {
    const t = this.getTask(opts.task_id);
    if (t.state === "READY") {
      transitionHostTask(t, "SUBMITTED", "Host returned result; recording submit");
      this.evidence.tasks_submitted += 1;
    }
    if (t.state === "SUBMITTED") {
      transitionHostTask(
        t,
        "RUNNING",
        `Host agent started (result delivery): ${opts.host_run_id}`
      );
      this.evidence.agents_started += 1;
    }

    const ingested = adaptHostAgentResult({
      record: t,
      payload: opts.payload,
      host_run_id: opts.host_run_id,
      host_confirmation: opts.host_confirmation,
      host_identifier: this.evidence.host_identifier,
    });

    t.result = ingested;
    t.host_run_id = opts.host_run_id;
    this.artifactStore.push(...ingested.artifacts);
    this.evidence.host_mediated_executions += 1;

    if (ingested.status === "COMPLETED") {
      transitionHostTask(
        t,
        "COMPLETED",
        `Validated host result ingested; artifacts=${ingested.artifacts.length}`
      );
      assertNotInferredComplete(t);
      this.evidence.completed += 1;
      this.releaseDependents(t.task_id);
    } else if (ingested.status === "PARTIAL") {
      transitionHostTask(t, "PARTIAL", "Partial host result preserved");
      this.evidence.needs_review += 1;
    } else {
      transitionHostTask(t, "FAILED", ingested.errors.join(";") || "Host result FAILED");
      this.evidence.failed += 1;
    }
  }

  acceptHostResultFromText(opts: {
    task_id: string;
    text: string;
    host_run_id: string;
    host_confirmation: string;
  }): void {
    const parsed = parseHostAgentResponse(opts.text);
    if (!parsed) {
      const t = this.getTask(opts.task_id);
      t.errors.push("Failed to parse Agent JSON response");
      if (t.state === "READY") {
        transitionHostTask(t, "SUBMITTED", "Submit before fail");
        this.evidence.tasks_submitted += 1;
      }
      if (t.state === "SUBMITTED") {
        transitionHostTask(t, "RUNNING", "Host agent ran but response unparseable");
        this.evidence.agents_started += 1;
      }
      transitionHostTask(t, "FAILED", "Unparseable host Agent response");
      this.evidence.failed += 1;
      return;
    }
    parsed.execution_id = this.plan.execution_id;
    parsed.task_id = opts.task_id;
    this.acceptHostResult({
      task_id: opts.task_id,
      payload: parsed,
      host_run_id: opts.host_run_id,
      host_confirmation: opts.host_confirmation,
    });
  }

  private releaseDependents(completedId: string): void {
    for (const t of this.plan.tasks) {
      if (t.state !== "BLOCKED") continue;
      if (!t.envelope.dependencies.includes(completedId)) continue;
      const done = t.envelope.dependencies.every((d) => {
        const dep = this.plan.tasks.find((x) => x.task_id === d);
        return dep?.state === "COMPLETED";
      });
      if (done) {
        const inputs = this.plan.tasks
          .filter((x) => t.envelope.dependencies.includes(x.task_id) && x.result)
          .flatMap((x) => x.result!.artifacts);
        t.envelope.inputs = inputs.map((a) => ({
          artifact_id: a.artifact_id,
          artifact_type: a.artifact_type,
          content_reference: a.content_reference,
          validation_status: a.validation_status,
        }));
        t.brief = buildHostAgentBrief(t.envelope);
        transitionHostTask(t, "READY", `Dependencies completed including ${completedId}`);
      }
    }
  }

  recordParallelEvidence(note: string): void {
    this.evidence.parallel_evidence.push(note);
    if (/same message|parallel launch|overlap|simultaneous/i.test(note)) {
      this.evidence.parallel_verified = true;
    }
  }

  runSupervisor() {
    const fakeTasks = this.plan.tasks.map((t) => ({
      task_id: t.task_id,
      parent_task_id: null,
      objective: t.envelope.objective,
      assigned_skill: t.skill_id,
      assigned_agent_role: t.envelope.role,
      input_artifacts: [] as string[],
      expected_outputs: t.envelope.expected_outputs,
      dependencies: t.envelope.dependencies,
      priority: 1,
      estimated_complexity: "medium" as const,
      acceptance_criteria: t.envelope.acceptance_criteria,
      status:
        t.state === "COMPLETED"
          ? ("COMPLETED" as const)
          : t.state === "FAILED"
            ? ("FAILED" as const)
            : t.state === "BLOCKED"
              ? ("BLOCKED" as const)
              : ("NEEDS_REVIEW" as const),
      retries: 0,
      loaded_skill: {
        skill_id: t.skill_id,
        name: t.skill_id,
        folder: "",
        skill_md_path: "",
        skill_md_content: t.envelope.skill_instructions,
        content_bytes: t.envelope.skill_instructions.length,
        loaded_at: t.envelope.created_at,
        version_hint: t.envelope.skill_version_hash,
        ok: true,
      },
      skill_result: t.result
        ? {
            skill_id: t.skill_id,
            status:
              t.result.status === "COMPLETED" ? ("COMPLETED" as const) : ("FAILED" as const),
            output: t.result.outputs,
            evidence: t.result.evidence,
            validation_status:
              t.result.status === "COMPLETED" ? ("PASSED" as const) : ("FAILED" as const),
            errors: t.result.errors,
            artifact_references: t.result.artifacts.map((a) => ({
              id: a.artifact_id,
              kind: a.artifact_type,
              produced_by_skill: a.source_skill,
            })),
            unresolved_issues: [] as string[],
          }
        : undefined,
    }));

    const report = supervise({
      tasks: fakeTasks,
      artifacts: this.artifactStore,
      requireScience: true,
    });
    this.evidence.supervisor = report;
    return report;
  }

  getArtifacts(): OrchestratorArtifact[] {
    return this.artifactStore.slice();
  }
}

export type { HostRawAgentPayload };
