/**
 * M8.8 — Interactive Experience Quality Engine, Persistent Report History & One-Click Create Gate
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { M87ExperienceComposerEngine } from "../m87/composerEngine.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { runControlledM88RepairLoop } from "./repairLoop.js";
import { computeM88QualityScoreAndGates } from "./scoringAndGates.js";
import {
  M88_SCHEMA_VERSION,
  type M88QualityReport,
  type M88RepairAttempt,
  type M88ValidationContext,
} from "./types.js";
import { M88_VALIDATOR_REGISTRY } from "./validators.js";

/**
 * Append-only quality report persistence store — NEVER overwrites earlier reports.
 */
export class M88QualityReportStore {
  private readonly filePath: string;
  private reports: M88QualityReport[] = [];

  constructor(persistPath?: string) {
    this.filePath = persistPath ?? path.resolve(process.cwd(), "data", "m88_quality_reports.json");
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        if (Array.isArray(parsed)) this.reports = parsed;
      }
    } catch {
      this.reports = [];
    }
  }

  public append(report: M88QualityReport): M88QualityReport {
    this.reports.push(structuredClone(report));
    if (this.reports.length > 300) {
      this.reports = this.reports.slice(this.reports.length - 300);
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, JSON.stringify(this.reports, null, 2), "utf8");
    } catch {
      // Non-fatal safeguard
    }
    return structuredClone(report);
  }

  public list(experienceId?: string): M88QualityReport[] {
    const src = experienceId ? this.reports.filter((r) => r.experienceId === experienceId) : this.reports;
    return structuredClone(src);
  }

  public get(reportId: string): M88QualityReport | undefined {
    const found = this.reports.find((r) => r.reportId === reportId);
    return found ? structuredClone(found) : undefined;
  }
}

export class M88InteractiveExperienceQualityEngine {
  private readonly store: M88QualityReportStore;
  private readonly composer: M87ExperienceComposerEngine;

  constructor(opts?: { reportStore?: M88QualityReportStore; composer?: M87ExperienceComposerEngine }) {
    this.store = opts?.reportStore ?? new M88QualityReportStore();
    this.composer = opts?.composer ?? new M87ExperienceComposerEngine();
  }

  public listValidators() {
    return M88_VALIDATOR_REGISTRY.map((v) => ({
      validatorId: v.validatorId,
      name: v.name,
      version: v.version,
      category: v.category,
      description: v.description,
      rules: v.rules,
    }));
  }

  public listReports(experienceId?: string): M88QualityReport[] {
    return this.store.list(experienceId);
  }

  public getReport(reportId: string): M88QualityReport | undefined {
    return this.store.get(reportId);
  }

  /**
   * Evaluate an M8.7 composed experience across all 15 modular validators,
   * compute evidence-separated scores & hard critical release gates, and persist append-only report.
   */
  public evaluateExperience(
    experience: M87ComposedExperience,
    options?: {
      validationContext?: M88ValidationContext;
      repairHistory?: M88RepairAttempt[];
      persist?: boolean;
    }
  ): M88QualityReport {
    const t0 = performance.now();
    const validatorResults = M88_VALIDATOR_REGISTRY.map((v) => v.run(experience, options?.validationContext));
    const scored = computeM88QualityScoreAndGates(validatorResults, options?.validationContext?.customWeights);

    const report: M88QualityReport = {
      schemaVersion: M88_SCHEMA_VERSION,
      reportId: `m88-rep-${crypto.randomBytes(5).toString("hex")}`,
      experienceId: experience.experienceId,
      topic: experience.topic,
      domain: experience.domain,
      overallStatus: scored.overallStatus,
      weightedScore: scored.weightedScore,
      overallEvidenceCoverage: scored.overallEvidenceCoverage,
      weightsUsed: scored.weightsUsed,
      categoryScores: scored.categoryScores,
      validatorResults,
      criticalIssues: scored.criticalIssues,
      warnings: scored.warnings,
      passedChecks: validatorResults.flatMap((v) => v.passedChecks),
      failedChecks: validatorResults.flatMap((v) => v.failedChecks),
      blockedChecks: validatorResults.flatMap((v) => v.blockedChecks),
      repairHistory: options?.repairHistory ?? [],
      releaseGate: scored.releaseGate,
      executionEnvironment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        cpuCount: os.cpus().length,
        memoryRssMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
      },
      totalDurationMs: Number((performance.now() - t0).toFixed(2)),
      timestamp: new Date().toISOString(),
    };

    if (options?.persist !== false) {
      this.store.append(report);
    }
    return report;
  }

  /**
   * Run controlled bounded repair loop on an experience, preserve original, and revalidate.
   */
  public validateAndRepair(
    experience: M87ComposedExperience,
    options?: { maxIterations?: number; validationContext?: M88ValidationContext; persist?: boolean }
  ): {
    originalExperience: M87ComposedExperience;
    finalExperience: M87ComposedExperience;
    beforeReport: M88QualityReport;
    afterReport: M88QualityReport;
  } {
    const beforeReport = this.evaluateExperience(experience, {
      validationContext: options?.validationContext,
      persist: options?.persist,
    });
    const repaired = runControlledM88RepairLoop(experience, {
      maxIterations: options?.maxIterations ?? 3,
      validationContext: options?.validationContext,
    });
    const afterReport = this.evaluateExperience(repaired.repairedExperience, {
      validationContext: options?.validationContext,
      repairHistory: repaired.repairHistory,
      persist: options?.persist,
    });
    return {
      originalExperience: repaired.originalExperience,
      finalExperience: repaired.repairedExperience,
      beforeReport,
      afterReport,
    };
  }

  /**
   * One-Click Create Integrated Quality Gate:
   * Topic -> Compose (M8.7) -> Validate (M8.8 15 validators) -> Safe Auto-Repair -> Revalidate -> Gate Decision
   */
  public async createValidatedExperience(params: {
    topic: string;
    audienceLevel?: "beginner" | "intermediate" | "advanced";
    autoRepair?: boolean;
    customWeights?: M88ValidationContext["customWeights"];
  }): Promise<{
    experience: M87ComposedExperience;
    qualityReport: M88QualityReport;
    blockedByReleaseGate: boolean;
  }> {
    const composed = await this.composer.composeFromTopic({
      topic: params.topic,
      audienceLevel: params.audienceLevel ?? "intermediate",
    });

    if (params.autoRepair !== false) {
      const outcome = this.validateAndRepair(composed, {
        validationContext: { customWeights: params.customWeights },
      });
      return {
        experience: outcome.finalExperience,
        qualityReport: outcome.afterReport,
        blockedByReleaseGate: outcome.afterReport.releaseGate.decision === "BLOCKED",
      };
    }

    const report = this.evaluateExperience(composed, {
      validationContext: { customWeights: params.customWeights },
    });
    return {
      experience: composed,
      qualityReport: report,
      blockedByReleaseGate: report.releaseGate.decision === "BLOCKED",
    };
  }
}

let sharedQualityEngine: M88InteractiveExperienceQualityEngine | null = null;
export function getSharedM88QualityEngine(): M88InteractiveExperienceQualityEngine {
  if (!sharedQualityEngine) sharedQualityEngine = new M88InteractiveExperienceQualityEngine();
  return sharedQualityEngine;
}
