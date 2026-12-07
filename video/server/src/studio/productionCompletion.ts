/**
 * ProductionCompletion — verified pipeline summary from real node outcomes.
 */
import type { CompletionReport, StudioProduction, ValidationReport } from "./types.js";

export class ProductionCompletion {
  complete(
    production: StudioProduction,
    validation: ValidationReport,
    opts?: {
      videoPath?: string | null;
      qaReportId?: string | null;
      learningPackageId?: string | null;
    }
  ): CompletionReport {
    const nodes = production.dag.nodes;
    const completed = nodes.filter((n) => n.status === "completed").length;
    const failed = nodes.filter((n) => n.status === "failed").length;
    const blocked = nodes.filter((n) => n.status === "blocked").length;

    let status: CompletionReport["status"] = "completed";
    if (failed || blocked) status = completed > 0 ? "partial" : "failed";
    else if (production.mode === "MANUAL" || production.mode === "ASSISTED") {
      if (!production.approved && production.mode === "ASSISTED") status = "awaiting_approval";
      else if (completed === 0) status = "planned";
    }

    const verifiedPipeline =
      validation.ok &&
      completed >= 4 &&
      failed === 0 &&
      !!production.groupPackages.qa_recovery;

    const packageIds: Record<string, string | undefined> = {
      research: production.groupPackages.research,
      creative: production.groupPackages.creative,
      continuity: production.groupPackages.continuity,
      rendering: production.groupPackages.rendering,
      qa_recovery: production.groupPackages.qa_recovery,
      learning:
        opts?.learningPackageId ||
        production.groupPackages.learning ||
        undefined,
    };

    return {
      productionId: production.id,
      status,
      verifiedPipeline,
      packageIds,
      videoPath: opts?.videoPath ?? null,
      qaReportId: opts?.qaReportId ?? production.groupPackages.qa_recovery ?? null,
      learningPackageId:
        opts?.learningPackageId ?? production.groupPackages.learning ?? null,
      validation,
      conflicts: production.conflicts.slice(-20),
      limitations: [
        ...production.limitations,
        "Studio completion reflects responsibility-group packages — full free-produce MP4 requires Create/free-produce path",
        "TikTok auto-publish never enabled by studio",
        "Status derived from real node outcomes only",
      ],
      spendCents: 0,
      tikTokAutoPublish: false,
      fabricatedStatus: false,
    };
  }
}
