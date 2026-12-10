/**
 * Skill 15 (supreme-ai-orchestrator) — Mandatory QA–Debug–Retest Lifecycle
 * integrating Skill 16 (universal-debugger) and Skill 17 (universal-qa-engineer).
 */
import type { QaDefectRecord, QaFinalVerdict, UniversalQaReport } from "../qa-report.js";
import { validateUniversalQaReport } from "../qa-report.js";

export const SKILL_EXECUTION_STATES = [
  "DISCOVERED",
  "SELECTED",
  "INVOCATION_REQUESTED",
  "EXECUTING",
  "COMPLETED",
  "FAILED",
  "BLOCKED",
  "NOT_AVAILABLE",
  "NOT_INVOKED",
] as const;

export type SkillExecutionState = (typeof SKILL_EXECUTION_STATES)[number];

export interface SkillInvocationRecord {
  skill_id: string;
  skill_name: string;
  state: SkillExecutionState;
  execution_mechanism: "host_native" | "injected_adapter" | "sequential_local" | "none";
  receipt_id?: string;
}

export function createSkillInvocationRecord(
  skillId: string,
  skillName: string,
  presentOnDisk: boolean
): SkillInvocationRecord {
  return {
    skill_id: skillId,
    skill_name: skillName,
    state: presentOnDisk ? "DISCOVERED" : "NOT_AVAILABLE",
    execution_mechanism: "none",
  };
}

export function markSkillSelected(record: SkillInvocationRecord): SkillInvocationRecord {
  if (record.state === "NOT_AVAILABLE") return record;
  return { ...record, state: "SELECTED" };
}

export interface DebuggerFailurePacket {
  original_task: string;
  failure_description: string;
  logs: string[];
  stack_traces: string[];
  failed_test_output: string;
  affected_module: string;
  related_artifacts: string[];
  reproduction_steps: string[];
  defect: QaDefectRecord;
}

export interface DebuggerRepairOutcome {
  defect_id: string;
  root_cause: string;
  files_changed: string[];
  regression_test_added: string;
  repair_attempted: boolean;
}

export interface OrchestratorAuditSummary {
  skills_selected: string[];
  skills_invoked: SkillInvocationRecord[];
  execution_mechanism: string;
  execution_status: "COMPLETED" | "FAILED" | "BLOCKED" | "ESCALATED";
  qa_status: QaFinalVerdict;
  defects_found: QaDefectRecord[];
  debugging_actions: DebuggerRepairOutcome[];
  retest_results: Array<{ cycle: number; verdict: QaFinalVerdict; valid_report: boolean }>;
  remaining_blockers: string[];
  final_acceptance_decision: "ACCEPT" | "BLOCK" | "ESCALATE";
}

export interface QaDebugLifecycleOptions {
  originalTask: string;
  affectedModule: string;
  maxRepairCycles?: number;
  executionMechanism?: "host_native" | "injected_adapter" | "sequential_local";
  runQa: (cycle: number) => {
    report: UniversalQaReport;
    logs?: string[];
    stackTraces?: string[];
    failedTestOutput?: string;
    relatedArtifacts?: string[];
  };
  runDebugger: (packet: DebuggerFailurePacket, cycle: number) => DebuggerRepairOutcome;
}

/**
 * Executes: QA (Skill 17) -> [if FAIL] -> Debugger (Skill 16) -> QA Retest (Skill 17)
 * with bounded repair cycles (default 3) and immediate P0 blocking.
 */
export function runQaDebugRetestLifecycle(opts: QaDebugLifecycleOptions): OrchestratorAuditSummary {
  const maxCycles = Math.max(1, Math.min(opts.maxRepairCycles ?? 3, 5));
  const mechanism = opts.executionMechanism ?? "sequential_local";

  const qaRecord: SkillInvocationRecord = {
    skill_id: "17",
    skill_name: "universal-qa-engineer",
    state: "SELECTED",
    execution_mechanism: mechanism,
  };
  const dbgRecord: SkillInvocationRecord = {
    skill_id: "16",
    skill_name: "universal-debugger",
    state: "NOT_INVOKED",
    execution_mechanism: "none",
  };

  const debuggingActions: DebuggerRepairOutcome[] = [];
  const retestResults: Array<{ cycle: number; verdict: QaFinalVerdict; valid_report: boolean }> = [];
  let latestReport: UniversalQaReport | null = null;
  const remainingBlockers: string[] = [];

  for (let cycle = 0; cycle <= maxCycles; cycle++) {
    qaRecord.state = "EXECUTING";
    const qaRun = opts.runQa(cycle);
    latestReport = qaRun.report;
    const validation = validateUniversalQaReport(qaRun.report);
    retestResults.push({
      cycle,
      verdict: qaRun.report.final_verdict,
      valid_report: validation.valid,
    });

    // QA PASS with schema-valid report -> ACCEPT
    if (qaRun.report.final_verdict === "PASS" && validation.valid) {
      qaRecord.state = "COMPLETED";
      return {
        skills_selected: ["15", "17", ...(dbgRecord.state !== "NOT_INVOKED" ? ["16"] : [])],
        skills_invoked: [qaRecord, dbgRecord],
        execution_mechanism: mechanism,
        execution_status: "COMPLETED",
        qa_status: "PASS",
        defects_found: qaRun.report.open_defects,
        debugging_actions: debuggingActions,
        retest_results: retestResults,
        remaining_blockers: [],
        final_acceptance_decision: "ACCEPT",
      };
    }

    // Immediate block on P0 critical security or data-integrity failures
    const criticalDefects = qaRun.report.open_defects.filter((d) => d.severity === "P0");
    if (criticalDefects.length > 0) {
      qaRecord.state = "BLOCKED";
      remainingBlockers.push(
        ...criticalDefects.map((d) => `P0 BLOCKER [${d.issue_id}]: ${d.actual_behavior}`)
      );
      return {
        skills_selected: ["15", "17"],
        skills_invoked: [qaRecord, dbgRecord],
        execution_mechanism: mechanism,
        execution_status: "BLOCKED",
        qa_status: qaRun.report.final_verdict,
        defects_found: qaRun.report.open_defects,
        debugging_actions: debuggingActions,
        retest_results: retestResults,
        remaining_blockers: remainingBlockers,
        final_acceptance_decision: "BLOCK",
      };
    }

    // Exhausted repair cycles -> ESCALATE
    if (cycle >= maxCycles) {
      qaRecord.state = "FAILED";
      remainingBlockers.push(`Exceeded maximum autonomous repair cycles (${maxCycles})`);
      return {
        skills_selected: ["15", "17", "16"],
        skills_invoked: [qaRecord, dbgRecord],
        execution_mechanism: mechanism,
        execution_status: "ESCALATED",
        qa_status: qaRun.report.final_verdict,
        defects_found: qaRun.report.open_defects,
        debugging_actions: debuggingActions,
        retest_results: retestResults,
        remaining_blockers: remainingBlockers,
        final_acceptance_decision: "ESCALATE",
      };
    }

    // Route structured failure packet to Skill 16 (universal-debugger)
    const primaryDefect: QaDefectRecord = qaRun.report.open_defects[0] ?? {
      issue_id: `QA-AUTO-${cycle + 1}`,
      severity: "P1",
      affected_module: opts.affectedModule,
      reproduction_steps: ["Re-run failing QA suite"],
      expected_behavior: "QA suite passes with valid UNIVERSAL QA REPORT",
      actual_behavior: `QA verdict was ${qaRun.report.final_verdict}`,
      evidence: qaRun.failedTestOutput ?? "See QA report",
      failure_classification: "qa_failure",
      suspected_root_cause: "Pending Debugger investigation",
      recommended_repair: "Investigate root cause and add regression test",
      verification_status: "OPEN",
    };

    const packet: DebuggerFailurePacket = {
      original_task: opts.originalTask,
      failure_description: primaryDefect.actual_behavior,
      logs: qaRun.logs ?? [],
      stack_traces: qaRun.stackTraces ?? [],
      failed_test_output: qaRun.failedTestOutput ?? "",
      affected_module: primaryDefect.affected_module,
      related_artifacts: qaRun.relatedArtifacts ?? qaRun.report.evidence_references,
      reproduction_steps: primaryDefect.reproduction_steps,
      defect: primaryDefect,
    };

    dbgRecord.state = "EXECUTING";
    dbgRecord.execution_mechanism = mechanism;
    const repair = opts.runDebugger(packet, cycle + 1);
    debuggingActions.push(repair);
    dbgRecord.state = repair.repair_attempted ? "COMPLETED" : "FAILED";
  }

  return {
    skills_selected: ["15", "17"],
    skills_invoked: [qaRecord, dbgRecord],
    execution_mechanism: mechanism,
    execution_status: "BLOCKED",
    qa_status: latestReport?.final_verdict ?? "NOT_VERIFIED",
    defects_found: latestReport?.open_defects ?? [],
    debugging_actions: debuggingActions,
    retest_results: retestResults,
    remaining_blockers: remainingBlockers,
    final_acceptance_decision: "BLOCK",
  };
}
