/**
 * M6.5 Phase K — Configurable Scientific Review Gates.
 *
 * Non-negotiable gate rule:
 *   NO AVERAGE SCORE MAY HIDE A CRITICAL SCIENTIFIC ERROR.
 *   Human-only pedagogical/scientific judgments ALWAYS remain `NOT_VERIFIED`.
 */
import type {
  M65Claim,
  M65ContradictionFinding,
  M65SceneIssue,
  M65ScientificGateConfig,
  M65ScientificGateResult,
  M65ScriptIssue,
  M65TemporalValidationIssue,
  M65VisualValidation,
} from "./types.js";

export const DEFAULT_SCIENTIFIC_GATE_CONFIG: M65ScientificGateConfig = {
  block_on_critical_contradiction: true,
  block_on_unsupported_critical_claim: true,
  require_analogy_distinction: true,
  require_model_assumptions_visible: true,
  require_temporal_integrity: true,
};

export function evaluateScientificGate(opts: {
  claims: M65Claim[];
  scriptIssues: M65ScriptIssue[];
  sceneIssues: M65SceneIssue[];
  visualValidations: M65VisualValidation[];
  temporalIssues: M65TemporalValidationIssue[];
  contradictions: M65ContradictionFinding[];
  config?: Partial<M65ScientificGateConfig>;
}): M65ScientificGateResult {
  const cfg: M65ScientificGateConfig = { ...DEFAULT_SCIENTIFIC_GATE_CONFIG, ...opts.config };
  const criticalBlockers: string[] = [];
  const warnings: string[] = [];
  const requiredLabels: string[] = [];
  let needsResearch = false;

  // 1. Critical contradicted claims always block production
  for (const c of opts.claims) {
    if (c.critical && c.verification_status === "CONTRADICTED" && cfg.block_on_critical_contradiction) {
      criticalBlockers.push(`Critical claim ${c.id} is CONTRADICTED: "${c.claim_text.slice(0, 100)}"`);
    }
    if (
      c.critical &&
      (c.verification_status === "UNVERIFIED" || c.evidence_references.length === 0) &&
      cfg.block_on_unsupported_critical_claim
    ) {
      needsResearch = true;
      criticalBlockers.push(`Critical claim ${c.id} lacks verified supporting evidence`);
    }
    if (c.verification_status === "DISPUTED" || c.verification_status === "PARTIALLY_VERIFIED") {
      requiredLabels.push(`Label uncertainty/scope on claim ${c.id} (${c.verification_status})`);
    }
  }

  // 2. Contradiction detector findings
  for (const f of opts.contradictions) {
    if (f.severity === "CRITICAL" && cfg.block_on_critical_contradiction) {
      criticalBlockers.push(`[${f.category}] ${f.description}`);
    } else {
      warnings.push(`[${f.category}] ${f.description}`);
    }
  }

  // 3. Script issues (analogies presented as fact, unsupported equations/facts, contradictions)
  for (const si of opts.scriptIssues) {
    if (si.code === "ANALOGY_PRESENTED_AS_FACT" && cfg.require_analogy_distinction) {
      criticalBlockers.push(`Segment ${si.segment_id}: ${si.message}`);
    } else if (si.severity === "CRITICAL") {
      if (si.code === "CLAIM_WITHOUT_EVIDENCE" || si.code === "FACTUAL_STATEMENT_MISSING_CLAIM") {
        needsResearch = true;
      }
      criticalBlockers.push(`Segment ${si.segment_id} [${si.code}]: ${si.message}`);
    } else {
      warnings.push(`Segment ${si.segment_id} [${si.code}]: ${si.message}`);
      if (si.code === "MISSING_LIMITATIONS") {
        requiredLabels.push(`Disclose model limitations in segment ${si.segment_id}`);
      }
    }
  }

  // 4. Scene issues
  for (const sci of opts.sceneIssues) {
    if (sci.severity === "CRITICAL") {
      criticalBlockers.push(`Scene ${sci.scene_id} [${sci.code}]: ${sci.message}`);
    } else {
      warnings.push(`Scene ${sci.scene_id} [${sci.code}]: ${sci.message}`);
      if (sci.code === "MISLEADING_SCALE_UNDISCLOSED") {
        requiredLabels.push(`Add illustrative scale label to scene ${sci.scene_id}`);
      }
      if (sci.code === "MISSING_MODEL_ASSUMPTIONS" && cfg.require_model_assumptions_visible) {
        requiredLabels.push(`Display model assumptions in scene ${sci.scene_id}`);
      }
    }
  }

  // 5. Visual model validations
  for (const vv of opts.visualValidations) {
    if (vv.verdict === "CONTRADICTED" || !vv.states_match_model || !vv.geometry_consistent) {
      criticalBlockers.push(`Visual model ${vv.model_id} failed scientific validation (${vv.verdict})`);
    } else if (cfg.require_model_assumptions_visible && vv.assumptions.length === 0) {
      warnings.push(`Visual model ${vv.model_id} has no declared assumptions`);
    }
    if (!vv.simplifications_documented && vv.known_limitations.length > 0) {
      requiredLabels.push(`Document simplifications for visual model ${vv.model_id}`);
    }
  }

  // 6. Temporal traceability issues
  if (cfg.require_temporal_integrity) {
    for (const ti of opts.temporalIssues) {
      if (ti.severity === "CRITICAL") {
        criticalBlockers.push(`Timeline ${ti.interval_id} [${ti.code}]: ${ti.message}`);
      } else {
        warnings.push(`Timeline ${ti.interval_id} [${ti.code}]: ${ti.message}`);
      }
    }
  }

  let gateDecision: M65ScientificGateResult["gate_decision"] = "PASS";
  let verdict: M65ScientificGateResult["verdict"] = "VERIFIED";

  if (criticalBlockers.length > 0) {
    const hasHardContradiction =
      opts.claims.some((c) => c.critical && c.verification_status === "CONTRADICTED") ||
      opts.contradictions.some((f) => f.severity === "CRITICAL") ||
      opts.sceneIssues.some((s) => s.code === "SCENE_REPRESENTS_CONTRADICTED_CLAIM") ||
      opts.temporalIssues.some((t) => t.severity === "CRITICAL");
    if (hasHardContradiction) {
      gateDecision = "BLOCKED";
      verdict = "CONTRADICTED";
    } else if (needsResearch) {
      gateDecision = "NEEDS_RESEARCH";
      verdict = "UNVERIFIED";
    } else {
      gateDecision = "BLOCKED";
      verdict = "UNVERIFIED";
    }
  } else if (requiredLabels.length > 0 || warnings.length > 0) {
    gateDecision = "PASS_WITH_LABELS";
    verdict = opts.claims.every((c) => c.verification_status === "VERIFIED") ? "VERIFIED" : "PARTIALLY_VERIFIED";
  }

  return {
    gate_decision: gateDecision,
    verdict,
    human_review_status: "NOT_VERIFIED",
    critical_blockers: criticalBlockers,
    warnings,
    required_labels: requiredLabels,
    evaluated_at: new Date().toISOString(),
  };
}
