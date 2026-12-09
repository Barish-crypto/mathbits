/**
 * M7.3 Phases K, L, M & O — Assumption & Limitation Engine,
 * Independent Validation Summary & Graduated M4 Downstream Production Policy
 *
 * Non-negotiable honesty invariants:
 * - Never remove assumptions from equations or models.
 * - Never present analogy as physical mechanism.
 * - Never present uncertainty as established fact; allow disclosed uncertainty where appropriate.
 * - Two runs of the same LLM/heuristic are NOT independent verification.
 */

import type {
  M73AssumptionRecord,
  M73AssumptionType,
  M73ClaimProductionRole,
  M73ClaimType,
  M73DownstreamProductionImpact,
  M73IndependentMethodEntry,
  M73IndependentValidationSummary,
  M73ReasoningVerdict,
} from "./types.js";

function inferAssumptionType(domain: string, text: string): M73AssumptionType {
  const t = text.toLowerCase();
  if (/vacuum|frictionless|idealized|flat ground|point mass|massless|uniform/i.test(t)) return "IDEALIZATION";
  if (/approx|quasi-static|small angle|vsepr|lewis|linearized|perturbation|first-order/i.test(t)) return "APPROXIMATION";
  if (/irradiance|temperature|drought|atmosphere|habitat|environment|gas-phase/i.test(t)) return "ENVIRONMENTAL";
  if (domain === "mathematics") return "MATHEMATICAL";
  if (domain === "physics" || domain === "astronomy") return "PHYSICAL";
  if (domain === "chemistry") return "CHEMICAL";
  if (domain === "biology" || domain === "neuroscience") return "BIOLOGICAL";
  if (domain === "statistics" || domain === "economics") return "STATISTICAL";
  if (domain === "computer_science" || domain === "artificial_intelligence") return "COMPUTATIONAL";
  return "APPROXIMATION";
}

/**
 * Phase K: Extract, structure, and detect missing assumptions that would make an
 * educational explanation misleading if silently omitted.
 */
export function extractAndAuditAssumptions(opts: {
  domain: string;
  claimText: string;
  userAssumptions: string[];
  engineConditions: string[];
}): { assumptions: M73AssumptionRecord[]; missingAssumptions: string[] } {
  const claimLower = opts.claimText.toLowerCase();
  const seen = new Set<string>();
  const assumptions: M73AssumptionRecord[] = [];
  const missingAssumptions: string[] = [];

  const addRecord = (desc: string, source: string, explicitlyStated: boolean, sensitivity: "LOW" | "MEDIUM" | "HIGH") => {
    const key = desc.toLowerCase().trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    assumptions.push({
      assumption_id: `asmp-${assumptions.length + 1}`,
      assumption_type: inferAssumptionType(opts.domain, desc),
      description: desc,
      source,
      reason: "Required to keep scientific claim within its actual regime of validity.",
      validity_conditions: [desc],
      consequences_if_omitted:
        "Omitting this condition can mislead learners into assuming universal validity beyond the model's domain.",
      sensitivity,
      known_limitations: [],
      explicitly_stated_in_claim: explicitlyStated,
    });
    if (!explicitlyStated) {
      missingAssumptions.push(desc);
    }
  };

  for (const ua of opts.userAssumptions) {
    addRecord(ua, "user_or_claim_input", true, "MEDIUM");
  }

  for (const cond of opts.engineConditions) {
    // Check whether key nouns from the required condition appear in the claim or explicit assumptions
    const tokens = cond
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5);
    const allStatedText = `${claimLower} ${opts.userAssumptions.join(" ").toLowerCase()}`;
    const mentioned = tokens.length > 0 && tokens.some((tok) => allStatedText.includes(tok));
    addRecord(cond, "m73_domain_validator", mentioned, mentioned ? "MEDIUM" : "HIGH");
  }

  return { assumptions, missingAssumptions };
}

/**
 * Phase M: Honestly classify independent validation across deterministic methods.
 */
export function buildIndependentValidationSummary(
  methods: M73IndependentMethodEntry[]
): M73IndependentValidationSummary {
  const distinctCategories = new Set(methods.map((m) => m.category));
  const deterministicCount = methods.filter(
    (m) => m.category !== "HEURISTIC_AUDIT" && m.result !== "NOT_APPLICABLE"
  ).length;
  const anyDisagree = methods.some((m) => m.result === "DISAGREES");
  const allAgree = methods.length > 0 && !anyDisagree && methods.some((m) => m.result === "AGREES");

  return {
    independent_methods_count: Math.min(methods.length, Math.max(deterministicCount > 0 ? distinctCategories.size : 0, methods.filter((m) => m.independent_from.length > 0).length)),
    methods_agree: allAgree,
    same_model_warning:
      deterministicCount < 2
        ? "Fewer than two independent deterministic verification methods ran; heuristic/single-method checks do not constitute independent formal proof."
        : null,
    methods,
  };
}

/**
 * Phase O: Graduated M4 downstream video production impact policy.
 * Does NOT blindly block every uncertain claim; distinguishes core facts,
 * qualified approximations, labeled hypotheses, explicit analogies, and invalid claims.
 */
export function deriveDownstreamProductionImpact(opts: {
  verdict: M73ReasoningVerdict;
  claimType: M73ClaimType;
  claimRole?: M73ClaimProductionRole;
  missingAssumptions: string[];
  recommendedCorrection: string | null;
}): M73DownstreamProductionImpact {
  const role: M73ClaimProductionRole =
    opts.claimRole ??
    (opts.claimType === "ANALOGICAL"
      ? "EXPLICIT_ANALOGY"
      : opts.claimType === "INTERPRETIVE"
        ? "OPTIONAL_EXPLANATORY"
        : "CORE_CLAIM");

  if (opts.verdict === "INVALID" || opts.verdict === "CONTRADICTED") {
    return {
      claim_role: role,
      action: "BLOCK_INVALID_CLAIM",
      can_proceed_to_video: false,
      required_on_screen_qualifiers: [],
      recommended_correction: opts.recommendedCorrection ?? "Correct or remove invalid/contradicted claim before video production.",
    };
  }

  if (role === "EXPLICIT_ANALOGY" || opts.claimType === "ANALOGICAL") {
    return {
      claim_role: "EXPLICIT_ANALOGY",
      action: "ALLOW_AS_LABELED_ANALOGY",
      can_proceed_to_video: true,
      required_on_screen_qualifiers: [
        "Label explicitly on screen & in narration as a pedagogical analogy, NOT a literal physical mechanism.",
        ...opts.missingAssumptions.slice(0, 2),
      ],
      recommended_correction: opts.recommendedCorrection,
    };
  }

  if (role === "LABELED_HYPOTHESIS" || role === "UNRESOLVED_QUESTION") {
    return {
      claim_role: role,
      action: "ALLOW_AS_LABELED_HYPOTHESIS",
      can_proceed_to_video: true,
      required_on_screen_qualifiers: [
        "Present explicitly as an open hypothesis / uncertain model rather than established fact.",
      ],
      recommended_correction: opts.recommendedCorrection,
    };
  }

  if (opts.verdict === "VALIDATED" && opts.missingAssumptions.length === 0) {
    return {
      claim_role: role,
      action: "ALLOW_AS_FACT",
      can_proceed_to_video: true,
      required_on_screen_qualifiers: [],
      recommended_correction: null,
    };
  }

  if (
    opts.verdict === "VALIDATED" ||
    opts.verdict === "CONDITIONALLY_VALID" ||
    opts.verdict === "PARTIALLY_VALID"
  ) {
    return {
      claim_role: role,
      action: "ALLOW_WITH_REQUIRED_QUALIFIER",
      can_proceed_to_video: true,
      required_on_screen_qualifiers:
        opts.missingAssumptions.length > 0
          ? opts.missingAssumptions.slice(0, 3).map((a) => `Disclose assumption: ${a}`)
          : ["Disclose model scope and approximation boundaries on screen."],
      recommended_correction: opts.recommendedCorrection,
    };
  }

  // INSUFFICIENT_EVIDENCE / NOT_FORMALLY_VERIFIED / UNSUPPORTED_DOMAIN
  return {
    claim_role: role,
    action: role === "OPTIONAL_EXPLANATORY" ? "ALLOW_AS_LABELED_HYPOTHESIS" : "NEEDS_EVIDENCE_REVIEW",
    can_proceed_to_video: role === "OPTIONAL_EXPLANATORY",
    required_on_screen_qualifiers: [
      `Epistemic status: ${opts.verdict}. Do not present as established scientific fact without supporting evidence.`,
    ],
    recommended_correction: opts.recommendedCorrection ?? "Attach verified empirical or formal evidence before presenting as core fact.",
  };
}
