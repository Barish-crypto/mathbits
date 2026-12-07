/**
 * CreativeQualityGovernor — gates on real M20 Production QA evidence.
 * Never invents pass rates. Fail-closed for auto-advance claims when UNAVAILABLE.
 */
import { listReports, loadReport } from "../productionQa/store.js";
import type { ProductionQaReport } from "../productionQa/types.js";
import type { QualityGovernorResult } from "./types.js";

export class CreativeQualityGovernor {
  evaluate(opts?: { qaReportId?: string; topic?: string }): QualityGovernorResult {
    const reports = listReports(20);
    let report: ProductionQaReport | null = opts?.qaReportId ? loadReport(opts.qaReportId) : null;
    if (!report && reports.length > 0) {
      report = loadReport(reports[0]!.id);
    }

    if (!report) {
      return {
        decision: "recommend_only",
        score: null,
        qaReportId: null,
        honestyNote:
          "No M20 Production QA report available — quality auto-advance blocked; recommend_only",
        evidence: [
          {
            source: "productionQa.store",
            detail: "empty report index",
            status: "UNAVAILABLE",
          },
        ],
        fabricatedMetrics: false,
      };
    }

    const overall = report.overallStatus;
    const score =
      typeof report.overallScore === "number" && Number.isFinite(report.overallScore)
        ? report.overallScore
        : null;
    const id = report.id;

    if (overall === "FAILED" || (score !== null && score < 0.4)) {
      return {
        decision: "block",
        score,
        qaReportId: id,
        honestyNote: `M20 QA overallStatus=${overall} — blocking autopilot advance for topic=${opts?.topic || "?"}`,
        evidence: [
          {
            source: "productionQa.report",
            detail: `id=${id}; overallStatus=${overall}; overallScore=${String(score)}`,
            status: "VERIFIED",
          },
        ],
        fabricatedMetrics: false,
      };
    }

    if (
      overall === "PASSED" ||
      overall === "PASSED_WITH_WARNINGS" ||
      (score !== null && score >= 0.6)
    ) {
      return {
        decision: "allow",
        score,
        qaReportId: id,
        honestyNote: "M20 QA evidence supports allowing planned creative advance",
        evidence: [
          {
            source: "productionQa.report",
            detail: `id=${id}; overallStatus=${overall}; overallScore=${String(score)}`,
            status: "VERIFIED",
          },
        ],
        fabricatedMetrics: false,
      };
    }

    return {
      decision: "recommend_only",
      score,
      qaReportId: id,
      honestyNote: "M20 QA inconclusive — recommend_only (no fabricated pass)",
      evidence: [
        {
          source: "productionQa.report",
          detail: `id=${id}; overallStatus=${overall}; overallScore=${String(score)}`,
          status: "INSUFFICIENT_EVIDENCE",
        },
      ],
      fabricatedMetrics: false,
    };
  }
}

export const creativeQualityGovernor = new CreativeQualityGovernor();
