/**
 * ResultValidation — evidence-bound validation; never fabricates pass.
 * Owned functionally by QAInspectorAgent.
 */
import type { DagNode, StudioProduction, ValidationReport } from "./types.js";

export class ResultValidation {
  validate(production: StudioProduction): ValidationReport {
    const findings: ValidationReport["findings"] = [];
    const nodes = production.dag.nodes;

    const failed = nodes.filter((n) => n.status === "failed");
    const blocked = nodes.filter((n) => n.status === "blocked");
    const completed = nodes.filter((n) => n.status === "completed");
    const skipped = nodes.filter((n) => n.status === "skipped");
    const pending = nodes.filter(
      (n) =>
        n.status === "pending" ||
        n.status === "ready" ||
        n.status === "running" ||
        n.status === "awaiting_approval"
    );

    if (failed.length) {
      for (const n of failed) {
        findings.push({
          code: "NODE_FAILED",
          severity: "fail",
          message: `${n.group} failed${n.error ? `: ${n.error}` : ""}`,
          evidence: n.evidence,
        });
      }
    }
    if (blocked.length) {
      for (const n of blocked) {
        findings.push({
          code: "NODE_BLOCKED",
          severity: "fail",
          message: `${n.group} blocked by upstream failure`,
          evidence: n.evidence,
        });
      }
    }
    if (pending.length && production.mode !== "MANUAL" && production.mode !== "ASSISTED") {
      findings.push({
        code: "NODES_INCOMPLETE",
        severity: "warn",
        message: `${pending.length} node(s) not finished`,
        evidence: pending.flatMap((n) => n.evidence).slice(0, 6),
      });
    }

    // Honesty: completed without package id is PARTIAL evidence
    for (const n of completed) {
      if (!n.packageId && n.group !== "metadata") {
        findings.push({
          code: "MISSING_PACKAGE_ID",
          severity: "warn",
          message: `${n.group} completed without packageId — treat as PARTIALLY_VERIFIED`,
          evidence: n.evidence,
        });
      }
    }

    if (!completed.length && !skipped.length) {
      findings.push({
        code: "NO_COMPLETED_NODES",
        severity: production.mode === "MANUAL" ? "info" : "warn",
        message: "No responsibility-group nodes completed yet",
        evidence: [
          {
            source: "result_validation",
            detail: `mode=${production.mode}; status=${production.status}`,
            status: "VERIFIED",
          },
        ],
      });
    }

    const hasFail = findings.some((f) => f.severity === "fail");
    const hasWarn = findings.some((f) => f.severity === "warn");
    const evidenceCoverage = hasFail
      ? ("INSUFFICIENT_EVIDENCE" as const)
      : completed.length >= 4
        ? ("VERIFIED" as const)
        : completed.length > 0
          ? ("PARTIALLY_VERIFIED" as const)
          : hasWarn
            ? ("INSUFFICIENT_EVIDENCE" as const)
            : ("UNAVAILABLE" as const);

    const ok =
      !hasFail &&
      (production.mode === "MANUAL" ||
        production.mode === "ASSISTED" ||
        (completed.length > 0 && pending.length === 0));

    return {
      ok,
      findings,
      evidenceCoverage,
      fabricatedStatus: false,
      spendCents: 0,
    };
  }

  summarizeNodes(nodes: DagNode[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const n of nodes) out[n.group] = n.status;
    return out;
  }
}
