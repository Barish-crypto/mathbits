/**
 * ProductionEfficiencyAnalyzer — M20 QA report efficiency; no invented scores.
 */
import { businessIntelligenceDataLayer, labeled } from "./businessIntelligenceDataLayer.js";
import type { ProductionEfficiencyReport } from "./types.js";

export class ProductionEfficiencyAnalyzer {
  analyze(limit = 40): ProductionEfficiencyReport {
    const summaries = businessIntelligenceDataLayer.qaReportSummaries(limit);
    if (!summaries.length) {
      return {
        reportCount: labeled(0, "MEASURED", "No M20 production QA reports indexed", ["production_qa"]),
        passedCount: labeled(0, "MEASURED", "No reports", ["production_qa"]),
        failedCount: labeled(0, "MEASURED", "No reports", ["production_qa"]),
        qaPassRate: labeled(null, "INSUFFICIENT_EVIDENCE", "Cannot compute pass rate without reports"),
        avgScore: labeled(null, "UNAVAILABLE", "No inspector scores available"),
        spendCents: 0,
        honestyNote: "Reuse M20 Production QA only — Missing ≠ inventing pass rates",
        fabricatedMetrics: false,
        sources: ["production_qa"],
      };
    }
    let passed = 0;
    let failed = 0;
    const scores: number[] = [];
    for (const s of summaries) {
      const status = String(s.overallStatus || "").toUpperCase();
      if (status === "PASSED" || status === "PASSED_WITH_WARNINGS") passed += 1;
      else if (status === "FAILED") failed += 1;
      const full = businessIntelligenceDataLayer.loadQa(s.id);
      if (full && typeof full.overallScore === "number" && Number.isFinite(full.overallScore)) {
        scores.push(full.overallScore);
      }
    }
    const decided = passed + failed;
    const passRate =
      decided > 0
        ? labeled(passed / decided, "DERIVED", `passed/(passed+failed) from ${decided} reports`, [
            "production_qa",
          ])
        : labeled(null, "INSUFFICIENT_EVIDENCE", "Reports present but none PASSED/FAILED classified");
    const avgScore =
      scores.length > 0
        ? labeled(
            scores.reduce((a, b) => a + b, 0) / scores.length,
            "DERIVED",
            `Mean overallScore across ${scores.length} reports`,
            ["production_qa"]
          )
        : labeled(null, "UNAVAILABLE", "overallScore absent on loaded reports");
    return {
      reportCount: labeled(summaries.length, "MEASURED", "M20 report index", ["production_qa"]),
      passedCount: labeled(passed, "MEASURED", "PASSED / PASSED_WITH_WARNINGS", ["production_qa"]),
      failedCount: labeled(failed, "MEASURED", "FAILED", ["production_qa"]),
      qaPassRate: passRate,
      avgScore,
      spendCents: 0,
      honestyNote: "Efficiency from M20 statuses only; never invent retention or revenue",
      fabricatedMetrics: false,
      sources: ["production_qa", ...summaries.slice(0, 5).map((s) => s.id)],
    };
  }
}

export const productionEfficiencyAnalyzer = new ProductionEfficiencyAnalyzer();
