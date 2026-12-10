/**
 * M7.9 — Universal Educational Quality Optimization Engine (`EducationalQualityOptimizationEngine`).
 *
 * Orchestrates 10-dimension evidence-based educational quality evaluation,
 * hard scientific & technical gating (never averaging away critical blockers),
 * M6.5 traceability, bounded autonomous optimization with regression rollback,
 * version comparisons, and honest human review governance.
 */

import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getSharedM65Engine } from "../m65/index.js";
import { evaluateAllDimensions } from "./dimensionEvaluators.js";
import {
  applySafeBoundedRepair,
  compareQualityVersions,
  diagnoseRootCauses,
  planMultiObjectiveRecommendations,
} from "./diagnosisAndOptimization.js";
import {
  M79_RUBRIC_VERSION,
  M79_SCHEMA_VERSION,
  type M79ArtifactInput,
  type M79EducationalQualityReport,
  type M79HumanReviewStatus,
  type M79OptimizationStep,
  type M79OverallStatus,
  type M79VersionComparisonReport,
} from "./types.js";

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(5).toString("hex")}`;
}

export class EducationalQualityOptimizationEngine {
  private readonly db: DatabaseSync;

  constructor(opts?: { db?: DatabaseSync }) {
    this.db = opts?.db ?? new DatabaseSync(":memory:");
    this.ensureSchema();
  }

  private ensureSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS m79_quality_reports (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        topic TEXT NOT NULL,
        version INTEGER NOT NULL,
        overall_status TEXT NOT NULL,
        report_json TEXT NOT NULL,
        input_json TEXT NOT NULL,
        idempotency_key TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS m79_human_reviews (
        review_id TEXT PRIMARY KEY,
        report_id TEXT NOT NULL,
        reviewer_id TEXT NOT NULL,
        decision TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS m79_optimizations (
        opt_id TEXT PRIMARY KEY,
        original_report_id TEXT NOT NULL,
        final_report_id TEXT NOT NULL,
        owner_id TEXT NOT NULL,
        history_json TEXT NOT NULL,
        comparison_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  /**
   * Evaluate educational quality across 10 independent dimensions.
   * Scientific blockers, missing essential objectives, or corrupted MP4s
   * CANNOT be averaged away by high scores in other dimensions.
   */
  async evaluate(
    input: M79ArtifactInput,
    opts?: { version?: number; parentReportId?: string | null; idempotencyKey?: string }
  ): Promise<M79EducationalQualityReport> {
    if (opts?.idempotencyKey) {
      const prev = this.db
        .prepare(`SELECT report_json FROM m79_quality_reports WHERE idempotency_key = ?`)
        .get(opts.idempotencyKey) as { report_json: string } | undefined;
      if (prev) return JSON.parse(prev.report_json) as M79EducationalQualityReport;
    }

    const { dimensions, findings, objectiveCoverageMatrix, mp4Probe } = await evaluateAllDimensions(input);

    const criticalFindings = findings.filter((f) => f.severity === "HARD_BLOCKER");
    const majorDefects = findings.filter((f) => f.severity === "MAJOR_DEFECT");
    const warnings = findings.filter((f) => f.severity === "WARNING");
    const improvementOpportunities = findings.filter((f) => f.severity === "IMPROVEMENT");
    const rootCauseDiagnoses = diagnoseRootCauses(findings);
    const optimizationRecommendations = planMultiObjectiveRecommendations(findings);

    const requiredCategories: string[] = [];
    if ((input.claims || []).some((c) => c.highRisk)) requiredCategories.push("high_risk_scientific_claim");
    if (findings.some((f) => f.humanReviewRequired)) requiredCategories.push("flagged_defect_review");
    if (input.humanReviewRequired) requiredCategories.push("configured_final_human_approval");

    const humanReviewStatus: M79HumanReviewStatus =
      requiredCategories.length > 0 ? "PENDING" : "NOT_REQUIRED";

    // Strict non-averaging overall status rules
    let overallStatus: M79OverallStatus;
    let statusRationale: string;

    if (criticalFindings.length > 0) {
      overallStatus = "BLOCKED";
      statusRationale = `Hard blocker(s) present [${criticalFindings.map((f) => f.code).join(", ")}] — cannot be offset by high scores in other dimensions.`;
    } else if (majorDefects.length > 0) {
      overallStatus = "NEEDS_REVISION";
      statusRationale = `${majorDefects.length} major educational defect(s) detected [${majorDefects.map((f) => f.code).join(", ")}].`;
    } else if (dimensions.technical_delivery_quality.status === "NOT_VERIFIED") {
      overallStatus = "PARTIAL";
      statusRationale = "Educational content checks passed, but final MP4 technical delivery is NOT_VERIFIED (no MP4 provided).";
    } else if (humanReviewStatus === "PENDING") {
      overallStatus = "NOT_VERIFIED";
      statusRationale = `Automated checks passed, but required human review (${requiredCategories.join(", ")}) remains PENDING.`;
    } else if (warnings.length > 0 || dimensions.simulation_quality.status === "PARTIAL") {
      overallStatus = "APPROVED_WITH_WARNINGS";
      statusRationale = `All hard gates and major checks passed with ${warnings.length} warning(s) and honest M7.6 PARTIAL disclosure.`;
    } else {
      overallStatus = "APPROVED";
      statusRationale = "All 10 evaluated dimensions passed hard gates, major checks, and technical media integrity.";
    }

    const reportId = makeId("m79-rep");
    const jobId = input.jobId || makeId("m79-job");
    const ownerId = input.ownerId || "system";
    const topicId = input.topicId || input.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48);

    const evaluatedArtifacts: M79EducationalQualityReport["evaluatedArtifacts"] = [
      {
        kind: "explanation_segments",
        ref: `${(input.explanationSegments || []).length} segments`,
        sha256: crypto.createHash("sha256").update(JSON.stringify(input.explanationSegments || [])).digest("hex"),
        status: (input.explanationSegments || []).length > 0 ? "INSPECTED" : "MISSING",
      },
      {
        kind: "storyboard_scenes",
        ref: `${(input.scenes || []).length} scenes`,
        sha256: crypto.createHash("sha256").update(JSON.stringify(input.scenes || [])).digest("hex"),
        status: (input.scenes || []).length > 0 ? "INSPECTED" : "MISSING",
      },
    ];
    if (mp4Probe) {
      evaluatedArtifacts.push({
        kind: "final_mp4",
        ref: mp4Probe.mp4Path,
        sha256: mp4Probe.mp4Sha256,
        status: !mp4Probe.mp4Exists ? "MISSING" : mp4Probe.corrupted ? "CORRUPTED" : "INSPECTED",
      });
    }

    const report: M79EducationalQualityReport = {
      id: reportId,
      schemaVersion: M79_SCHEMA_VERSION,
      rubricVersion: M79_RUBRIC_VERSION,
      version: opts?.version ?? 1,
      parentReportId: opts?.parentReportId ?? null,
      jobId,
      ownerId,
      videoArtifactId: input.video?.videoArtifactId || null,
      videoSha256: mp4Probe?.mp4Sha256 ?? null,
      topicId,
      topic: input.topic,
      domain: input.domain || "general_science",
      targetAudience: input.targetAudience || "general_learners",
      learningObjectives: input.learningObjectives,
      evaluationProfile: `${input.durationMode || "standard"}:${input.targetAudience || "general_learners"}`,
      evaluatedArtifacts,
      evaluationDimensions: dimensions,
      objectiveCoverageMatrix,
      criticalFindings,
      majorDefects,
      warnings,
      improvementOpportunities,
      rootCauseDiagnoses,
      optimizationRecommendations,
      unresolvedRisks: [
        "Automated educational evaluation does NOT prove human learner comprehension or retention",
        "Voice naturalness, prosody & subtle pronunciation remain NOT_VERIFIED without human listening",
        ...(dimensions.simulation_quality.status === "PARTIAL"
          ? ["M7.6 full simulation orchestration is PARTIAL on disk"]
          : []),
      ],
      humanReview: {
        status: humanReviewStatus,
        requiredCategories,
        reviewerId: null,
        reviewedAt: null,
        notes: null,
        humanApprovalFabricated: false,
      },
      measuredMediaSummary: mp4Probe,
      learnerComprehensionClaimed: false,
      overallStatus,
      statusRationale,
      createdAt: new Date().toISOString(),
    };

    // Persist report + best-effort M6.5 traceability link
    this.db
      .prepare(
        `INSERT INTO m79_quality_reports (id, job_id, owner_id, topic, version, overall_status, report_json, input_json, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        report.id,
        report.jobId,
        report.ownerId,
        report.topic,
        report.version,
        report.overallStatus,
        JSON.stringify(report),
        JSON.stringify(input),
        opts?.idempotencyKey ?? null,
        report.createdAt
      );

    try {
      const m65 = getSharedM65Engine({ db: this.db } as any) as any;
      if (m65 && typeof m65.registerSource === "function") {
        m65.registerSource({
          title: `M7.9 Educational Quality Evaluation — ${report.topic}`,
          source_type: "internal_measurement",
          consulted: true,
        });
      }
    } catch {
      // Non-fatal if M6.5 schema not initialized on standalone in-memory DB
    }

    return report;
  }

  /**
   * Bounded Autonomous Quality Optimization Loop:
   * Evaluate -> Diagnose -> Plan -> Safe Repair -> Revalidate -> Regression Guard -> Compare.
   * Preserves previous valid versions and NEVER bypasses scientific hard gates.
   */
  async optimize(
    input: M79ArtifactInput,
    opts?: {
      maxIterations?: number;
      /** Optional custom repair mutator (used in adversarial testing to prove regression rollback). */
      customRepairHook?: (current: M79ArtifactInput, findings: any[]) => M79ArtifactInput;
    }
  ): Promise<{
    originalReport: M79EducationalQualityReport;
    finalReport: M79EducationalQualityReport;
    finalInput: M79ArtifactInput;
    history: M79OptimizationStep[];
    comparison: M79VersionComparisonReport;
    iterationsExecuted: number;
    maxIterationsReached: boolean;
  }> {
    const maxIterations = Math.max(1, Math.min(5, opts?.maxIterations ?? 2));
    const originalReport = await this.evaluate(input, { version: 1 });
    let currentInput = JSON.parse(JSON.stringify(input)) as M79ArtifactInput;
    let currentReport = originalReport;
    const history: M79OptimizationStep[] = [];
    let maxIterationsReached = false;

    for (let iter = 1; iter <= maxIterations; iter++) {
      const actionable = [...currentReport.criticalFindings, ...currentReport.majorDefects, ...currentReport.warnings];
      if (
        actionable.length === 0 ||
        currentReport.overallStatus === "APPROVED" ||
        currentReport.overallStatus === "APPROVED_WITH_WARNINGS"
      ) {
        break;
      }

      const prevReport = currentReport;
      const prevInput = JSON.parse(JSON.stringify(currentInput)) as M79ArtifactInput;
      let candidateInput: M79ArtifactInput;
      let repairsApplied: M79OptimizationStep["repairsApplied"];
      let tradeOffDecision: string;

      if (opts?.customRepairHook) {
        candidateInput = opts.customRepairHook(prevInput, actionable);
        repairsApplied = [
          {
            category: "custom_repair_hook",
            target: "artifact",
            reason: "External repair candidate under M7.9 regression guard",
            caveatsPreserved: true,
          },
        ];
        tradeOffDecision = "Guarded against scientific regressions";
      } else {
        const rep = applySafeBoundedRepair(prevInput, actionable);
        if (rep.repairsApplied.length === 0) {
          maxIterationsReached = true;
          break;
        }
        candidateInput = rep.repaired;
        repairsApplied = rep.repairsApplied;
        tradeOffDecision = rep.tradeOffDecision;
      }

      const candidateReport = await this.evaluate(candidateInput, {
        version: prevReport.version + 1,
        parentReportId: prevReport.id,
      });

      // Regression guard: if repair introduced a NEW scientific hard blocker or worsened blocker count, revert!
      const prevSciBlockers = prevReport.criticalFindings.filter(
        (f) => f.dimension === "scientific_accuracy"
      ).length;
      const newSciBlockers = candidateReport.criticalFindings.filter(
        (f) => f.dimension === "scientific_accuracy"
      ).length;
      const regressed =
        newSciBlockers > prevSciBlockers ||
        candidateReport.criticalFindings.length > prevReport.criticalFindings.length;

      history.push({
        iteration: iter,
        beforeReportId: prevReport.id,
        afterReportId: candidateReport.id,
        repairsApplied,
        tradeOffDecision,
        revalidationStatus: candidateReport.overallStatus,
        revertedDueToRegression: regressed,
      });

      if (regressed) {
        // Revert cleanly to preserve previous valid version!
        currentInput = prevInput;
        currentReport = prevReport;
        break;
      }

      currentInput = candidateInput;
      currentReport = candidateReport;
      if (iter === maxIterations && (currentReport.criticalFindings.length > 0 || currentReport.majorDefects.length > 0)) {
        maxIterationsReached = true;
      }
    }

    const beforeDur = (input.scenes || []).reduce((s, x) => s + (x.endSec - x.startSec), 0);
    const afterDur = (currentInput.scenes || []).reduce((s, x) => s + (x.endSec - x.startSec), 0);
    const comparison = compareQualityVersions(originalReport, currentReport, afterDur - beforeDur);

    this.db
      .prepare(
        `INSERT INTO m79_optimizations (opt_id, original_report_id, final_report_id, owner_id, history_json, comparison_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        makeId("opt"),
        originalReport.id,
        currentReport.id,
        originalReport.ownerId,
        JSON.stringify(history),
        JSON.stringify(comparison),
        new Date().toISOString()
      );

    return {
      originalReport,
      finalReport: currentReport,
      finalInput: currentInput,
      history,
      comparison,
      iterationsExecuted: history.length,
      maxIterationsReached,
    };
  }

  /**
   * Record an authentic human review decision (never fabricated automatically).
   */
  submitHumanReview(opts: {
    reportId: string;
    reviewerId: string;
    decision: "APPROVED" | "REJECTED" | "NEEDS_CHANGES";
    notes?: string;
  }): M79EducationalQualityReport | null {
    const row = this.db
      .prepare(`SELECT report_json FROM m79_quality_reports WHERE id = ?`)
      .get(opts.reportId) as { report_json: string } | undefined;
    if (!row) return null;

    const report = JSON.parse(row.report_json) as M79EducationalQualityReport;
    const now = new Date().toISOString();
    report.humanReview = {
      ...report.humanReview,
      status: opts.decision,
      reviewerId: opts.reviewerId,
      reviewedAt: now,
      notes: opts.notes || null,
      humanApprovalFabricated: false,
    };

    // Never allow human approval to override a scientific hard blocker
    if (opts.decision === "APPROVED" && report.criticalFindings.length === 0 && report.majorDefects.length === 0) {
      report.overallStatus =
        report.warnings.length > 0 ? "APPROVED_WITH_WARNINGS" : "APPROVED";
      report.statusRationale = `Human reviewer ${opts.reviewerId} approved after automated hard gates passed.`;
    } else if (opts.decision === "REJECTED") {
      report.overallStatus = "BLOCKED";
      report.statusRationale = `Rejected by human reviewer ${opts.reviewerId}: ${opts.notes || "no notes"}`;
    } else if (opts.decision === "NEEDS_CHANGES") {
      report.overallStatus = "NEEDS_REVISION";
      report.statusRationale = `Human reviewer ${opts.reviewerId} requested changes.`;
    }

    this.db
      .prepare(`UPDATE m79_quality_reports SET overall_status = ?, report_json = ? WHERE id = ?`)
      .run(report.overallStatus, JSON.stringify(report), report.id);

    this.db
      .prepare(
        `INSERT INTO m79_human_reviews (review_id, report_id, reviewer_id, decision, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(makeId("rev"), report.id, opts.reviewerId, opts.decision, opts.notes || null, now);

    return report;
  }

  getReportById(
    reportId: string,
    ownerScope?: { isAdmin: boolean; userId: string }
  ): { found: boolean; allowed: boolean; report: M79EducationalQualityReport | null; input?: M79ArtifactInput } {
    const row = this.db
      .prepare(`SELECT owner_id, report_json, input_json FROM m79_quality_reports WHERE id = ?`)
      .get(reportId) as { owner_id: string; report_json: string; input_json: string } | undefined;
    if (!row) return { found: false, allowed: false, report: null };
    if (ownerScope && !ownerScope.isAdmin && row.owner_id !== ownerScope.userId) {
      return { found: true, allowed: false, report: null };
    }
    return {
      found: true,
      allowed: true,
      report: JSON.parse(row.report_json) as M79EducationalQualityReport,
      input: JSON.parse(row.input_json) as M79ArtifactInput,
    };
  }

  listReports(opts?: { ownerScope?: { isAdmin: boolean; userId: string }; limit?: number }) {
    const lim = Math.max(1, Math.min(100, opts?.limit ?? 25));
    const rows =
      opts?.ownerScope && !opts.ownerScope.isAdmin
        ? (this.db
            .prepare(
              `SELECT id, job_id as jobId, topic, version, overall_status as overallStatus, created_at as createdAt
               FROM m79_quality_reports WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
            )
            .all(opts.ownerScope.userId, lim) as any[])
        : (this.db
            .prepare(
              `SELECT id, job_id as jobId, topic, version, overall_status as overallStatus, created_at as createdAt
               FROM m79_quality_reports ORDER BY created_at DESC LIMIT ?`
            )
            .all(lim) as any[]);
    return rows;
  }

  listOptimizations(ownerScope?: { isAdmin: boolean; userId: string }) {
    const rows =
      ownerScope && !ownerScope.isAdmin
        ? (this.db
            .prepare(
              `SELECT opt_id as optId, original_report_id as originalReportId, final_report_id as finalReportId, history_json as historyJson, comparison_json as comparisonJson, created_at as createdAt
               FROM m79_optimizations WHERE owner_id = ? ORDER BY created_at DESC LIMIT 50`
            )
            .all(ownerScope.userId) as any[])
        : (this.db
            .prepare(
              `SELECT opt_id as optId, original_report_id as originalReportId, final_report_id as finalReportId, history_json as historyJson, comparison_json as comparisonJson, created_at as createdAt
               FROM m79_optimizations ORDER BY created_at DESC LIMIT 50`
            )
            .all() as any[]);
    return rows.map((r) => ({
      optId: r.optId,
      originalReportId: r.originalReportId,
      finalReportId: r.finalReportId,
      history: JSON.parse(r.historyJson),
      comparison: JSON.parse(r.comparisonJson),
      createdAt: r.createdAt,
    }));
  }
}

const m79Cache = new WeakMap<DatabaseSync, EducationalQualityOptimizationEngine>();
let fallbackM79: EducationalQualityOptimizationEngine | null = null;

export function getSharedM79Engine(opts?: { db?: DatabaseSync }): EducationalQualityOptimizationEngine {
  if (opts?.db) {
    let eng = m79Cache.get(opts.db);
    if (!eng) {
      eng = new EducationalQualityOptimizationEngine({ db: opts.db });
      m79Cache.set(opts.db, eng);
    }
    return eng;
  }
  if (!fallbackM79) fallbackM79 = new EducationalQualityOptimizationEngine();
  return fallbackM79;
}
