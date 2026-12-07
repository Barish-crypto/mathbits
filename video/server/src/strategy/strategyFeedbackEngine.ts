/**
 * StrategyFeedbackEngine — consume real QA / content signals when present.
 * engagementMetrics always null.
 */
import type { StrategyFeedback, StrategyFeedbackItem } from "./types.js";
import type { ProductionQaReport } from "../productionQa/types.js";

export class StrategyFeedbackEngine {
  fromSignals(input: {
    qaReport?: ProductionQaReport | null;
    qaReportId?: string;
    contentPassed?: boolean | null;
    contentScore?: number | null;
  }): StrategyFeedback {
    const items: StrategyFeedbackItem[] = [];

    if (input.qaReport) {
      const overall = String(input.qaReport.overallStatus || "");
      items.push({
        code: "qa_overall",
        severity: /FAIL/i.test(overall) ? "action" : /WARN/i.test(overall) ? "warn" : "info",
        message: `Production QA overall=${overall || "unknown"}`,
        suggestedAction: /FAIL/i.test(overall)
          ? "Revise strategy idea toward clearer beats / fewer risky claims"
          : "Keep editorial honesty constraints in next package",
        status: "PARTIALLY_VERIFIED",
      });
      for (const f of (input.qaReport.findings || []).slice(0, 5)) {
        const evidenceKind = f.evidence?.[0]?.kind;
        items.push({
          code: String(f.code || f.inspectorId || "qa_finding"),
          severity:
            f.severity === "failure" || f.severity === "critical" ? "action" : "warn",
          message: String(f.message || "QA finding"),
          suggestedAction:
            f.suggestedAction || "Feed finding into next ContentIdea constraints",
          status: evidenceKind === "measured" ? "VERIFIED" : "PARTIALLY_VERIFIED",
        });
      }
    } else if (input.qaReportId) {
      items.push({
        code: "qa_missing",
        severity: "warn",
        message: `qaReportId=${input.qaReportId} not loaded`,
        suggestedAction: "Re-run with a resolvable M20 report id",
        status: "INSUFFICIENT_EVIDENCE",
      });
    } else {
      items.push({
        code: "qa_absent",
        severity: "info",
        message: "No Production QA report supplied for this strategy run",
        suggestedAction: "Optional: pass qaReportId after a free-produce/M20 run",
        status: "UNAVAILABLE",
      });
    }

    if (typeof input.contentPassed === "boolean") {
      items.push({
        code: "content_gate",
        severity: input.contentPassed ? "info" : "action",
        message: `Content gate passed=${input.contentPassed}${
          typeof input.contentScore === "number" ? ` score=${input.contentScore}` : ""
        }`,
        suggestedAction: input.contentPassed
          ? "Reuse winning outline pillars"
          : "Simplify idea outline / reduce unsupported claims",
        status: "PARTIALLY_VERIFIED",
      });
    }

    items.push({
      code: "no_fake_engagement",
      severity: "info",
      message: "Strategy feedback never invents views/likes/watch-time",
      suggestedAction: "Keep engagementMetrics null in UI and APIs",
      status: "VERIFIED",
    });

    return {
      items,
      qaReportId: input.qaReport?.id || input.qaReportId,
      overallFromQa: input.qaReport?.overallStatus,
      engagementMetrics: null,
      honestyNote:
        "Feedback is evidence-labeled. Engagement predictions are unavailable by policy.",
    };
  }
}
