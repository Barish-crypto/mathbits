/**
 * M5 Phase E — Autonomous Production Planning Intelligence.
 *
 * Bridges verified M5 research + explanation plans into reproducible M4.3/M4.5
 * production configurations with full decision traceability and schema validation.
 */
import crypto from "node:crypto";
import type { M43Orientation } from "../m43/types.js";
import type { M45VariantType } from "../m45/types.js";
import type {
  M5AutonomousProductionPlan,
  M5ExplanationPlan,
  M5ProductionDecision,
  M5ResearchPackage,
  M5ResourceBudget,
} from "./types.js";

export const DEFAULT_M5_RESOURCE_BUDGET: M5ResourceBudget = {
  freeLocalOnly: true,
  allowPaidProviders: false,
  maxVariants: 2,
  maxRefinementIterations: 1,
  maxTotalRenderMs: 360_000,
  maxMemoryMb: 2048,
  maxAgentConcurrency: 3,
};

export function buildAutonomousProductionPlan(opts: {
  research: M5ResearchPackage;
  explanation: M5ExplanationPlan;
  orientation?: M43Orientation;
  targetDurationSec?: number;
  variantTypes?: M45VariantType[];
  budget?: Partial<M5ResourceBudget>;
}): M5AutonomousProductionPlan {
  const domainId = opts.research.plan.domainId ?? "mathematics";
  const conceptId = opts.research.plan.conceptId ?? opts.research.plan.topic;
  const orientation: M43Orientation = opts.orientation ?? "vertical_9x16";
  const targetDurationSec = Math.max(45, Math.min(65, opts.targetDurationSec ?? 52));
  const budget: M5ResourceBudget = {
    ...DEFAULT_M5_RESOURCE_BUDGET,
    ...opts.budget,
    freeLocalOnly: true,
    allowPaidProviders: false,
  };

  const fallbackVariants: M45VariantType[] =
    domainId === "mathematics"
      ? ["scientific", "cinematic"]
      : domainId === "physics"
        ? ["scientific", "technical"]
        : ["scientific", "conceptual"];
  const variantTypes: M45VariantType[] = (
    opts.variantTypes && opts.variantTypes.length > 0 ? opts.variantTypes : fallbackVariants
  ).slice(0, Math.max(1, budget.maxVariants));

  const uses3D = domainId === "physics" || domainId === "biology";
  const visualStrategy = uses3D ? `3d_scientific_simulation (${domainId}/${conceptId})` : `2d_analytical_construction (${domainId}/${conceptId})`;
  const animationMethod = uses3D ? "M4.4 CPU 3D Z-buffer + live scientific HUD" : "M4.4 2D RGBA + SVG progressive draw-on";
  const cameraStrategy = uses3D ? "3D perspective orbit with anti-clipping bounds" : "Stable 2D coordinate plane with progressive focus zoom";
  const audioStrategy = "Free local Vietnamese TTS (edge-tts with Windows SAPI fallback) + AAC 48kHz normalization";

  const evidenceRefs = opts.research.sources.map((s) => s.sourceId);
  const planId = `m5-prodplan-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

  const decisions: M5ProductionDecision[] = [
    {
      decisionId: `${planId}-d1-domain`,
      stage: "domain_and_objective",
      inputs: [`topic="${opts.research.plan.topic}"`, `verifiedClaims=${opts.research.claims.filter((c) => c.verificationStatus === "VERIFIED").length}`],
      selectedOption: `${domainId}/${conceptId}`,
      alternatives: ["Generic slideshow without scientific model (rejected — violates M4.2/M5 fidelity)"],
      reasoning: "Grounded directly in verified M4.2 domain model and M5 research claims.",
      constraints: ["Zero fabricated equations", "Preserve explicit scope limitations"],
      evidenceReferences: evidenceRefs,
      expectedResult: "Scientifically traceable visual explanation.",
      validationMethod: "M4.2 validateScientificConsistency + M5 Independent QA",
    },
    {
      decisionId: `${planId}-d2-visual`,
      stage: "visual_and_animation",
      inputs: [`domainId=${domainId}`, `primaryStrategy=${opts.explanation.primaryStrategy}`],
      selectedOption: `${visualStrategy} via ${animationMethod}`,
      alternatives: uses3D ? ["Static 2D schematic"] : ["Decorative 3D extrusion (rejected — reduces planar slope precision)"],
      reasoning: "Applies M4.5 simplicity-first principle: 2D for planar calculus, 3D where spatial depth clarifies mechanics/organelles.",
      constraints: ["1080x1920 @ 30fps", "CPU software render (FREE/LOCAL-FIRST)"],
      evidenceReferences: opts.explanation.supportingEvidenceIds,
      expectedResult: "Readable scientific motion synchronized with authoritative timeline.",
      validationMethod: "M4.4 verifyScientificMotionSync + FFmpeg QC",
    },
    {
      decisionId: `${planId}-d3-variants`,
      stage: "variants_and_budget",
      inputs: [`requestedVariants=[${variantTypes.join(",")}]`, `maxVariants=${budget.maxVariants}`],
      selectedOption: `Render ${variantTypes.length} variant(s): ${variantTypes.join(", ")}`,
      alternatives: ["Unlimited variant fan-out (rejected — violates local CPU resource budget)"],
      reasoning: "Controlled variant comparison under strict $0.00 FREE/LOCAL-FIRST ceiling.",
      constraints: [`maxTotalRenderMs=${budget.maxTotalRenderMs}`, "allowPaidProviders=false"],
      evidenceReferences: evidenceRefs,
      expectedResult: "Reproducible multi-strategy output with hard-blocker comparison.",
      validationMethod: "M4.5 verifyVariantsDifferMeaningfully + M5 ResourceTelemetry",
    },
  ];

  const plan: M5AutonomousProductionPlan = {
    version: "m5.0",
    planId,
    topic: opts.research.plan.topic,
    domainId,
    conceptId,
    educationalObjective: `Giải thích chính xác, trực quan và có nguồn kiểm chứng về ${opts.research.plan.topic} (${opts.explanation.primaryStrategy}).`,
    narrativeStrategy: opts.explanation.primaryStrategy,
    visualStrategy,
    animationMethod,
    cameraStrategy,
    audioStrategy,
    targetDurationSec,
    orientation,
    variantTypes,
    qualityRequirements: [
      "1080x1920 @ 30fps H.264 + AAC 48kHz",
      "Duration strictly 45–65 seconds",
      "Vietnamese narration + synchronized subtitles",
      "Zero critical scientific or technical hard blockers",
      "Human pedagogical/aesthetic approval remains NOT_VERIFIED",
    ],
    resourceBudget: budget,
    decisions,
    schemaValidated: false,
    createdAt: new Date().toISOString(),
  };

  plan.schemaValidated = validateProductionPlanSchema(plan).ok;
  return plan;
}

export function validateProductionPlanSchema(plan: M5AutonomousProductionPlan): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!plan.topic?.trim()) errors.push("Missing topic");
  if (!plan.domainId || !plan.conceptId) errors.push("Missing verified domainId or conceptId");
  if (plan.targetDurationSec < 45 || plan.targetDurationSec > 65) {
    errors.push(`targetDurationSec=${plan.targetDurationSec} outside [45..65]s`);
  }
  if (plan.resourceBudget.allowPaidProviders) {
    errors.push("Paid providers are strictly disallowed under FREE/LOCAL-FIRST policy");
  }
  if (plan.variantTypes.length === 0 || plan.variantTypes.length > plan.resourceBudget.maxVariants) {
    errors.push(`variantTypes count ${plan.variantTypes.length} violates budget maxVariants=${plan.resourceBudget.maxVariants}`);
  }
  if (plan.decisions.length < 3) {
    errors.push("Production plan must record >= 3 traceable decisions");
  }
  return { ok: errors.length === 0, errors };
}
