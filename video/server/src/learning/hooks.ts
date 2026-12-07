/**
 * M22–M24 (+ M21/M20/M17.1) feedback hooks — real package signals only.
 */
import type { EvidenceRef, MilestoneHookSummary } from "./types.js";

export interface LearningHookInput {
  strategyPackageId?: string;
  strategyThesis?: string;
  creativePackageId?: string;
  creativeFeedbackCodes?: string[];
  continuityPackageId?: string;
  continuityValid?: boolean | null;
  cinematicPackageId?: string;
  cinematicPreset?: string;
  cinematicEncodeClaim?: string;
  qaReportId?: string;
  qaOverall?: string | null;
  promptSourceUsed?: string;
}

export function collectMilestoneHooks(input: LearningHookInput): MilestoneHookSummary[] {
  const now = new Date().toISOString();
  const hooks: MilestoneHookSummary[] = [];

  const push = (
    milestone: MilestoneHookSummary["milestone"],
    packageId: string | undefined,
    signals: EvidenceRef[]
  ) => {
    hooks.push({
      milestone,
      packageId,
      signals,
      ingested: signals.length > 0 && signals.every((s) => s.status !== "UNAVAILABLE"),
    });
  };

  if (input.strategyPackageId || input.strategyThesis) {
    push("M22", input.strategyPackageId, [
      {
        source: "strategy",
        detail: input.strategyThesis
          ? `thesis=${input.strategyThesis.slice(0, 120)}`
          : `package=${input.strategyPackageId}`,
        status: "PARTIALLY_VERIFIED",
        at: now,
      },
    ]);
  } else {
    push("M22", undefined, [
      {
        source: "strategy",
        detail: "no strategy package supplied",
        status: "UNAVAILABLE",
        at: now,
      },
    ]);
  }

  if (input.creativePackageId || (input.creativeFeedbackCodes || []).length) {
    push("M21", input.creativePackageId, [
      {
        source: "creative",
        detail: `codes=${(input.creativeFeedbackCodes || []).slice(0, 5).join(",") || "none"}`,
        status: "PARTIALLY_VERIFIED",
        at: now,
      },
    ]);
  }

  if (input.continuityPackageId || input.continuityValid != null) {
    push("M23", input.continuityPackageId, [
      {
        source: "continuity",
        detail: `valid=${String(input.continuityValid)}`,
        status: input.continuityValid == null ? "INSUFFICIENT_EVIDENCE" : "VERIFIED",
        at: now,
      },
    ]);
  } else {
    push("M23", undefined, [
      {
        source: "continuity",
        detail: "no continuity package supplied",
        status: "UNAVAILABLE",
        at: now,
      },
    ]);
  }

  if (input.cinematicPackageId || input.cinematicPreset) {
    push("M24", input.cinematicPackageId, [
      {
        source: "cinematic",
        detail: `preset=${input.cinematicPreset || "?"};encode=${input.cinematicEncodeClaim || "unknown"}`,
        status: "PARTIALLY_VERIFIED",
        at: now,
      },
    ]);
  } else {
    push("M24", undefined, [
      {
        source: "cinematic",
        detail: "no cinematic package supplied",
        status: "UNAVAILABLE",
        at: now,
      },
    ]);
  }

  if (input.qaReportId || input.qaOverall) {
    push("M20", input.qaReportId, [
      {
        source: "production_qa",
        detail: `overall=${input.qaOverall || "unknown"};id=${input.qaReportId || ""}`,
        status: input.qaOverall ? "VERIFIED" : "INSUFFICIENT_EVIDENCE",
        at: now,
      },
    ]);
  }

  if (input.promptSourceUsed) {
    push("M17.1", undefined, [
      {
        source: "prompt_intelligence",
        detail: `sourceUsed=${input.promptSourceUsed}`,
        status: "PARTIALLY_VERIFIED",
        at: now,
      },
    ]);
  }

  return hooks;
}

export function cinematicSignalsFromHooks(hooks: MilestoneHookSummary[]): EvidenceRef[] {
  return hooks.filter((h) => h.milestone === "M24").flatMap((h) => h.signals);
}

export function continuitySignalsFromHooks(hooks: MilestoneHookSummary[]): EvidenceRef[] {
  return hooks.filter((h) => h.milestone === "M23").flatMap((h) => h.signals);
}

export function strategySignalsFromHooks(hooks: MilestoneHookSummary[]): EvidenceRef[] {
  return hooks.filter((h) => h.milestone === "M22").flatMap((h) => h.signals);
}
