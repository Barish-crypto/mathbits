/**
 * CreativeFeedbackEngine — turn M20 Production QA evidence into creative actions.
 * Owned by QAInspectorAgent; review rounds capped (Manager approves).
 * Never fabricates engagement metrics.
 */
import type { ProductionQaReport } from "../productionQa/types.js";
import type {
  CreativeFeedbackItem,
  CreativeFeedbackReport,
  CreativePackage,
  CreativeReviewRound,
} from "./types.js";
import { MAX_CREATIVE_REVIEW_ROUNDS } from "./types.js";

export class CreativeFeedbackEngine {
  /**
   * Build feedback from an optional real QA report. Missing report → INSUFFICIENT evidence items.
   */
  fromProductionQa(
    qa: ProductionQaReport | null | undefined,
    opts?: { maxRounds?: number; priorPackage?: CreativePackage }
  ): CreativeFeedbackReport {
    const maxRounds = Math.min(
      MAX_CREATIVE_REVIEW_ROUNDS,
      Math.max(1, opts?.maxRounds ?? MAX_CREATIVE_REVIEW_ROUNDS)
    );

    const items: CreativeFeedbackItem[] = [];
    if (!qa) {
      items.push({
        code: "NO_QA_REPORT",
        severity: "info",
        message: "No Production QA report supplied — creative feedback limited",
        evidenceKind: "unavailable",
        suggestedCreativeAction: "Run M20 ProductionQualityIntelligenceCore on real media when available",
        confidence: 0,
      });
    } else {
      for (const finding of qa.findings || []) {
        items.push({
          code: finding.code,
          severity:
            finding.severity === "critical" || finding.severity === "failure"
              ? "failure"
              : finding.severity === "warning"
                ? "warning"
                : "info",
          message: finding.message,
          evidenceKind: finding.evidence?.[0]?.kind || "heuristic",
          suggestedCreativeAction: mapFindingToCreativeAction(finding.code, finding.message),
          sourceInspector: finding.inspectorId,
          confidence: finding.confidence,
        });
      }
      if (!items.length) {
        items.push({
          code: "QA_CLEAN",
          severity: "info",
          message: `QA overall=${qa.overallStatus} — no actionable findings`,
          evidenceKind: "measured",
          suggestedCreativeAction: "Preserve current creative package; optional polish only",
          confidence: qa.confidence,
        });
      }
    }

    const reviewRounds = this.buildBoundedReviewRounds(items, maxRounds);
    return {
      items,
      qaReportId: qa?.id,
      overallFromQa: qa?.overallStatus,
      reviewRounds,
      engagementMetrics: null,
      honestyNote:
        "engagementMetrics is always null — M21 does not invent views/likes/watch-time predictions",
    };
  }

  buildBoundedReviewRounds(
    items: CreativeFeedbackItem[],
    maxRounds: number
  ): CreativeReviewRound[] {
    const actionable = items.filter((i) => i.severity !== "info");
    const rounds: CreativeReviewRound[] = [];
    if (!actionable.length) {
      rounds.push({
        round: 1,
        fromAgent: "QAInspectorAgent",
        toAgent: "ManagerAgent",
        critique: ["No blocking creative issues"],
        changesApplied: [],
        status: "skipped",
      });
      return rounds;
    }

    for (let r = 1; r <= maxRounds; r++) {
      const slice = actionable.slice((r - 1) * 2, r * 2);
      if (!slice.length) break;
      const capped = r === maxRounds && actionable.length > r * 2;
      rounds.push({
        round: r,
        fromAgent: "QAInspectorAgent",
        toAgent: r % 2 === 1 ? "ScriptwriterAgent" : "StoryboardAgent",
        critique: slice.map((s) => `${s.code}: ${s.message}`),
        changesApplied: capped
          ? slice.map((s) => `queued: ${s.suggestedCreativeAction}`)
          : slice.map((s) => s.suggestedCreativeAction),
        status: capped ? "capped" : "applied",
      });
    }
    return rounds;
  }
}

function mapFindingToCreativeAction(code: string, message: string): string {
  const c = code.toLowerCase();
  if (/subtitle|cue/.test(c)) return "Tighten spoken script / subtitle timing to media duration";
  if (/audio|silence|clip/.test(c)) return "Revise AudioDirector ducking/silence budget; re-run M14 engine";
  if (/black|freeze|visual/.test(c)) return "Swap weak plates; strengthen VisualStorytelling search queries";
  if (/narrative|script|hook/.test(c)) return "Rewrite NarrativeDirector beats for clearer hook/payoff";
  if (/cinematic|pacing/.test(c)) return "Adjust EmotionalPacing + cinematography moves (supported only)";
  if (/virtual|scene/.test(c)) return "Simplify VP scene or fall back AdaptiveProductionPlanner method";
  return `Address finding: ${message.slice(0, 120)}`;
}
