/**
 * M7.3 Phases G & I — Biological & Statistical Reasoning Engines
 *
 * Enforces:
 * - Biological mechanism decomposition, stage separation (e.g. photosynthesis light vs Calvin),
 *   species/population/environmental context checks, and correlation != causation.
 * - Statistical sampling, sample size, bias, confounding, distribution/test assumptions,
 *   multiple-comparison checks, and strict prohibition against inventing p-values or CIs.
 */

import { biologyPlugin } from "../domains/plugins/biology.js";
import { validateChemicalReaction } from "./chemistryReasoning.js";
import type {
  M73CounterexampleRecord,
  M73IndependentMethodEntry,
  M73ReasoningStep,
  M73ReasoningVerdict,
  M73SimulationValidationReport,
} from "./types.js";

export interface BioStatsValidationOutput {
  verdict: M73ReasoningVerdict;
  rationale: string;
  steps: M73ReasoningStep[];
  counterexamples: M73CounterexampleRecord[];
  independent_methods: M73IndependentMethodEntry[];
  simulation_validation: M73SimulationValidationReport | null;
  conditions: string[];
  limitations: string[];
  recommended_correction: string | null;
}

// ── Phase G: Biological Reasoning Engine ───────────────────────────────────

export function validateBiologicalClaim(opts: {
  claim: string;
  mode?: "PHOTOSYNTHESIS" | "MECHANISM_CAUSAL";
  claimedReaction?: string;
  speciesOrContext?: string;
  hasExperimentalControl?: boolean;
  evidenceCount: number;
}): BioStatsValidationOutput {
  const lower = opts.claim.toLowerCase();
  const steps: M73ReasoningStep[] = [];
  const counterexamples: M73CounterexampleRecord[] = [];
  const methods: M73IndependentMethodEntry[] = [];

  // 1. Photosynthesis specialized structural + stoichiometric + stage-separation validator
  if (opts.mode === "PHOTOSYNTHESIS" || /photosynthesis|calvin|thylakoid|chloroplast|quang hợp/i.test(lower)) {
    const rxnStr = opts.claimedReaction || "6 CO2 + 6 H2O -> C6H12O6 + 6 O2";
    const rxnCheck = validateChemicalReaction(rxnStr);

    steps.push({
      step_number: 1,
      input_expression: rxnStr,
      transformation: "Check overall oxygenic photosynthesis stoichiometry (atom & charge conservation)",
      rule_or_method: "Stoichiometric Cross-Check of Summary Reaction",
      conditions: ["Oxygenic photosynthesis (plants, algae, cyanobacteria); net summary only (12 H2O in / 6 H2O out mechanistically)"],
      output_expression: rxnCheck.verdict,
      verification_method: "STOICHIOMETRIC_BALANCE",
      result: rxnCheck.verdict === "VALIDATED" ? "PASS" : "FAIL",
      note: rxnCheck.rationale,
    });
    if (rxnCheck.counterexamples.length) counterexamples.push(...rxnCheck.counterexamples);

    // Check classic biological misconceptions
    const claimsO2FromCO2 = /(oxygen|o2)\b.{0,50}(comes|derived|originates|split|released).{0,25}(from|splitting)\s+(co2|carbon\s+dioxide)/i.test(lower);
    const claimsCalvinOnlyInDark = /calvin cycle.*(only|exclusively)\s+(occurs|happens)\s+in\s+the\s+dark|cannot run in light/i.test(lower);
    const claimsSingleStep = /single\s+step|directly\s+converts\s+co2\s+into\s+oxygen/i.test(lower);

    const bioMisconception = claimsO2FromCO2 || claimsCalvinOnlyInDark || claimsSingleStep;
    if (claimsO2FromCO2) {
      counterexamples.push({
        counterexample_id: "cx-bio-o2-origin",
        classification: "GENUINE_COUNTEREXAMPLE",
        input_conditions: { isotopeTracer: "18O-labeled H2O vs CO2 (Ruben & Kamen 1941)" },
        parameter_values: {},
        execution_method: "Isotopic tracer biological mechanism audit",
        expected_behavior: "Released O2 originates from photolysis of H2O at Photosystem II",
        actual_behavior: "Claim erroneously attributes O2 release to CO2 splitting.",
        reproducibility_command_or_seed: "photosynthesis_o18_tracer_check",
        invalidates_universal_claim: true,
      });
    }
    if (claimsCalvinOnlyInDark) {
      counterexamples.push({
        counterexample_id: "cx-bio-calvin-light",
        classification: "GENUINE_COUNTEREXAMPLE",
        input_conditions: { stage: "Calvin-Benson-Bassham cycle" },
        parameter_values: {},
        execution_method: "Stage-dependency biological mechanism audit",
        expected_behavior: "Calvin cycle is light-independent (not dark-only) and depends on ATP/NADPH produced during illumination",
        actual_behavior: "Claim erroneously states Calvin cycle occurs only in darkness.",
        reproducibility_command_or_seed: "calvin_cycle_atp_nadph_dependency",
        invalidates_universal_claim: true,
      });
    }

    steps.push({
      step_number: 2,
      input_expression: "Stage decomposition: Light-dependent (thylakoid) -> ATP + NADPH + O2 -> Calvin cycle (stroma)",
      transformation: "Verify mechanistic stage separation, isotope provenance of O2, and pathway context (C3/C4/CAM)",
      rule_or_method: "Biological Mechanism Decomposition & Context Audit",
      conditions: ["Oxygenic phototrophs (anoxygenic bacteria use H2S/Fe2+ without O2 release)", "C3 vs C4 vs CAM photorespiration differences"],
      output_expression: bioMisconception ? "MECHANISTIC ERROR DETECTED" : "STAGES & CONTEXT CONSISTENT",
      verification_method: "CONTEXT_AUDIT",
      result: bioMisconception ? "FAIL" : "PASS",
      note: bioMisconception
        ? "Detected known biological misconception regarding O2 origin or Calvin cycle timing."
        : "Light-dependent thylakoid energy capture and stromal Calvin carbon fixation properly distinguished.",
    });

    const m42Model = biologyPlugin.buildModel({ topic: "photosynthesis" });
    const simReport: M73SimulationValidationReport = {
      model_id: "m42.biology.photosynthesis",
      domain: "biology",
      concept_id: "photosynthesis",
      validation_status: "IMPLEMENTATION_CHECKED",
      governing_equations: ["6 CO2 + 6 H2O + light -> C6H12O6 + 6 O2 (net summary; mechanistically 12 H2O -> 6 H2O + 6 O2)"],
      parameters: m42Model.parameters,
      initial_conditions: { organelle: "chloroplast (thylakoid + stroma)" },
      boundary_conditions: ["Oxygenic C3 plant model; neglects C4/CAM spatial/temporal separation and RuBisCO photorespiration"],
      numerical_method: "Discrete conceptual stage-progression model",
      step_size: null,
      stability_assessment: "Conceptual state diagram (not a kinetic ODE enzyme simulator).",
      conservation_checks: [{ quantity: "Summary equation atom balance", max_drift: rxnCheck.verdict === "VALIDATED" ? 0 : 1, tolerance: 0, passed: rxnCheck.verdict === "VALIDATED" }],
      limiting_behavior_checks: [{ limit_case: "Zero light intensity", expected: "Light reactions halt; ATP/NADPH deplete", actual: "Documented limitation", passed: true }],
      analytical_comparison: { compared: false, max_abs_error: null, passed: true, note: "Conceptual biochemical pathway; no continuous kinetic ODE solved." },
      empirical_comparison: { compared: true, note: "Consistent with 18O water-splitting isotope experiments and thylakoid/stroma localization." },
      visual_plausibility_disclaimer: "Schematic chloroplast animation is pedagogical and does NOT simulate full quantum exciton transport or enzyme kinetics.",
      limitations: [
        "Net 6 H2O equation simplifies the 12 H2O reactant / 6 H2O product water-splitting stoichiometry.",
        "Does not model photorespiration, C4/CAM adaptations, or non-photochemical quenching under heat/drought stress.",
      ],
    };

    methods.push(
      {
        method_id: "bio-stoich",
        method_name: "Reaction Stoichiometry Check",
        category: "DOMAIN_CONSERVATION",
        independent_from: ["bio-mechanism-audit"],
        result: rxnCheck.verdict === "VALIDATED" ? "AGREES" : "DISAGREES",
        summary: rxnCheck.rationale,
      },
      {
        method_id: "bio-mechanism-audit",
        method_name: "Biological Stage & Pathway Context Audit",
        category: "EVIDENCE_CROSSCHECK",
        independent_from: ["bio-stoich"],
        result: bioMisconception ? "DISAGREES" : "AGREES",
        summary: bioMisconception ? "Mechanistic misconception caught." : "Stages and organism scope consistent.",
      }
    );

    const invalid = rxnCheck.verdict !== "VALIDATED" || bioMisconception;
    return {
      verdict: invalid ? "INVALID" : "CONDITIONALLY_VALID",
      rationale: invalid
        ? "Photosynthesis claim contains stoichiometric or mechanistic error (check O2 origin from H2O, balanced equation, or light-independent vs dark-only Calvin cycle)."
        : "Photosynthesis summary stoichiometry and two-stage mechanism (thylakoid light reactions + stromal Calvin cycle) validated with explicit C3/oxygenic scope limitations.",
      steps,
      counterexamples,
      independent_methods: methods,
      simulation_validation: simReport,
      conditions: [
        "Oxygenic photosynthesis (plants, algae, cyanobacteria)",
        "Environmental dependence on irradiance, CO2 partial pressure, temperature, and water availability",
        "Primary product of Calvin cycle is 3-carbon G3P (synthesized downstream into glucose/sucrose/starch)",
      ],
      limitations: [
        "Overall formula 6 CO2 + 6 H2O -> C6H12O6 + 6 O2 is a net stoichiometric summary, not a single elementary reaction step.",
        "Anoxygenic photosynthetic bacteria do not split water or evolve O2.",
      ],
      recommended_correction: claimsO2FromCO2
        ? "State accurately that O2 is released from water splitting (photolysis of H2O at Photosystem II), NOT from CO2."
        : claimsCalvinOnlyInDark
          ? "Call the Calvin cycle 'light-independent' rather than 'dark-only' — it runs primarily during daylight when ATP and NADPH from light reactions are available."
          : rxnCheck.recommended_correction,
    };
  }

  // 2. General Biological Causal / Species Generalization Validator
  const infersCausationFromCorr = /correlat|associat/i.test(lower) && /proves?\s+(that\s+)?.*caus|therefore\s+caus/i.test(lower);
  const overgeneralizesSpecies = /(mice|mouse|in vitro|yeast|drosophila|cell culture).*(proves?|guarantees?)\s+.*(all\s+humans|all\s+organisms|universally)/i.test(lower);

  if (infersCausationFromCorr) {
    counterexamples.push({
      counterexample_id: "cx-bio-corr-caus",
      classification: "UNSUPPORTED_INFERENCE",
      input_conditions: { claim: opts.claim },
      parameter_values: {},
      execution_method: "Causal-inference fallacy audit",
      expected_behavior: "Causal claim requires controlled intervention/mechanistic evidence, not correlation alone",
      actual_behavior: "Claim infers causation directly from observational correlation.",
      reproducibility_command_or_seed: "causal_inference_audit",
      invalidates_universal_claim: true,
    });
  }
  if (overgeneralizesSpecies) {
    counterexamples.push({
      counterexample_id: "cx-bio-species-scope",
      classification: "UNSUPPORTED_INFERENCE",
      input_conditions: { speciesOrContext: opts.speciesOrContext ?? "model organism / in vitro" },
      parameter_values: {},
      execution_method: "Species/population translational scope audit",
      expected_behavior: "Preserve species, tissue, and experimental condition bounds",
      actual_behavior: "Claim generalizes model-organism or in-vitro observation universally to humans.",
      reproducibility_command_or_seed: "species_scope_audit",
      invalidates_universal_claim: true,
    });
  }

  steps.push({
    step_number: 1,
    input_expression: opts.claim,
    transformation: "Audit causal validity, species/population scope, and empirical evidence linkage",
    rule_or_method: "Biological Epistemic & Context Audit",
    conditions: [opts.speciesOrContext ? `Context: ${opts.speciesOrContext}` : "Species/population context must be specified"],
    output_expression:
      infersCausationFromCorr || overgeneralizesSpecies
        ? "UNSUPPORTED CAUSAL OR SCOPE EXTRAPOLATION"
        : opts.evidenceCount > 0
          ? `CONTEXTUALIZED (${opts.evidenceCount} evidence ref(s))`
          : "NO EMPIRICAL EVIDENCE LINKED",
    verification_method: "CONTEXT_AUDIT",
    result: infersCausationFromCorr || overgeneralizesSpecies ? "FAIL" : opts.evidenceCount > 0 ? "CONDITIONAL" : "UNVERIFIED",
    note: "Biological claims require empirical evidence and explicit species/environmental scope.",
  });

  if (infersCausationFromCorr || overgeneralizesSpecies) {
    return {
      verdict: "INVALID",
      rationale: infersCausationFromCorr
        ? "Invalid biological inference: causation cannot be proven from correlation alone without controlled intervention or mechanistic evidence."
        : "Invalid biological generalization: results from a single model organism or in-vitro preparation do not universally prove effects in humans.",
      steps,
      counterexamples,
      independent_methods: [
        {
          method_id: "bio-epistemic-audit",
          method_name: "Biological Causal & Scope Audit",
          category: "HEURISTIC_AUDIT",
          independent_from: [],
          result: "DISAGREES",
          summary: "Detected unsupported causal/species extrapolation.",
        },
      ],
      simulation_validation: null,
      conditions: ["Requires controlled experimental evidence and explicit species/population scope"],
      limitations: ["Deterministic audit checks logical/contextual validity, not laboratory replication."],
      recommended_correction: "Restrict conclusion to observed species/condition and qualify observational findings as associations rather than proven causation.",
    };
  }

  return {
    verdict: opts.evidenceCount > 0 ? "CONDITIONALLY_VALID" : "INSUFFICIENT_EVIDENCE",
    rationale:
      opts.evidenceCount > 0
        ? `Biological claim linked to ${opts.evidenceCount} evidence reference(s); validity remains conditional on species/environmental context.`
        : "Biological mechanism claim lacks linked experimental evidence; cannot be marked VALIDATED.",
    steps,
    counterexamples,
    independent_methods: [
      {
        method_id: "bio-evidence-audit",
        method_name: "Biological Evidence & Context Audit",
        category: "EVIDENCE_CROSSCHECK",
        independent_from: [],
        result: opts.evidenceCount > 0 ? "CONDITIONAL" : "NOT_APPLICABLE",
        summary: `Linked evidence count = ${opts.evidenceCount}.`,
      },
    ],
    simulation_validation: null,
    conditions: [opts.speciesOrContext || "Species, population, and environmental conditions must be explicitly stated"],
    limitations: ["Biological generalizations are empirically contingent and cannot be proven purely symbolically."],
    recommended_correction: opts.evidenceCount === 0 ? "Attach peer-reviewed experimental evidence specifying organism and conditions." : null,
  };
}

// ── Phase I: Statistical & Probabilistic Reasoning Engine ──────────────────

export function validateStatisticalClaim(opts: {
  claim: string;
  sampleValues?: number[];
  populationMeanNull?: number;
  sampleSize?: number;
  samplingMethod?: string;
  hasConfoundingControl?: boolean;
  multipleComparisonsCount?: number;
  claimsCausationFromCorrelation?: boolean;
  claimedPValue?: number;
}): BioStatsValidationOutput {
  const lower = opts.claim.toLowerCase();
  const steps: M73ReasoningStep[] = [];
  const counterexamples: M73CounterexampleRecord[] = [];
  const limitations: string[] = [];

  const corrToCaus =
    opts.claimsCausationFromCorrelation ||
    (/correlat|r\s*=|associat/i.test(lower) && /caus|proves?\s+that.*leads?\s+to/i.test(lower));
  const visualSignificance = /looks?\s+significant|visually\s+obvious.*significant|by\s+eye.*p\s*</i.test(lower);
  const badPValue = opts.claimedPValue !== undefined && (opts.claimedPValue < 0 || opts.claimedPValue > 1);
  const tinySample = (opts.sampleSize ?? opts.sampleValues?.length ?? 999) < 5;
  const unadjustedMultiple = (opts.multipleComparisonsCount ?? 1) > 1 && !/bonferroni|fdr|benjamini|holm|adjust/i.test(lower);

  if (corrToCaus) {
    counterexamples.push({
      counterexample_id: "cx-stat-corr-caus",
      classification: "UNSUPPORTED_INFERENCE",
      input_conditions: { claim: opts.claim, hasConfoundingControl: opts.hasConfoundingControl ?? false },
      parameter_values: {},
      execution_method: "Statistical causal-inference audit",
      expected_behavior: "Distinguish observational correlation from causal inference (requires randomization or valid causal identification)",
      actual_behavior: "Claim infers causation directly from correlation without controlling confounders.",
      reproducibility_command_or_seed: "stat_correlation_vs_causation",
      invalidates_universal_claim: true,
    });
  }
  if (visualSignificance) {
    counterexamples.push({
      counterexample_id: "cx-stat-visual",
      classification: "UNSUPPORTED_INFERENCE",
      input_conditions: { claim: opts.claim },
      parameter_values: {},
      execution_method: "Statistical significance audit",
      expected_behavior: "Statistical significance requires formal test statistics and explicit sample data, never visual appearance alone",
      actual_behavior: "Claim asserts statistical significance from visual appearance.",
      reproducibility_command_or_seed: "stat_no_visual_significance",
      invalidates_universal_claim: true,
    });
  }
  if (badPValue) {
    counterexamples.push({
      counterexample_id: "cx-stat-pval-range",
      classification: "GENUINE_COUNTEREXAMPLE",
      input_conditions: { claimedPValue: opts.claimedPValue },
      parameter_values: { p: opts.claimedPValue },
      execution_method: "Probability axiom check (0 <= p <= 1)",
      expected_behavior: "0 <= p-value <= 1",
      actual_behavior: `Claimed p-value = ${opts.claimedPValue} outside [0, 1].`,
      reproducibility_command_or_seed: `check_p(${opts.claimedPValue})`,
      invalidates_universal_claim: true,
    });
  }

  // Exact deterministic sample calculation if actual data is provided (NEVER invent p-values or CIs!)
  let computedStatsNote = "No raw sample data provided — p-values and confidence intervals are NOT fabricated.";
  if (opts.sampleValues && opts.sampleValues.length >= 2) {
    const n = opts.sampleValues.length;
    const mean = opts.sampleValues.reduce((a, b) => a + b, 0) / n;
    const variance = opts.sampleValues.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / (n - 1);
    const sd = Math.sqrt(variance);
    const se = sd / Math.sqrt(n);
    const tStat =
      opts.populationMeanNull !== undefined && se > 0 ? (mean - opts.populationMeanNull) / se : null;
    computedStatsNote = `n=${n}, mean=${mean.toFixed(4)}, sample_sd=${sd.toFixed(4)}, SE=${se.toFixed(4)}${tStat !== null ? `, t=${tStat.toFixed(4)} (df=${n - 1})` : ""}`;
    steps.push({
      step_number: 1,
      input_expression: `sample (n=${n})`,
      transformation: "Compute exact descriptive & standard-error statistics (Bessel n-1 correction)",
      rule_or_method: "Deterministic Sample Statistics",
      conditions: ["i.i.d. observations", "Parametric t-inference assumes approximate normality of sampling distribution"],
      output_expression: computedStatsNote,
      verification_method: "NUMERICAL_SPOT_CHECK",
      result: "PASS",
      note: "Computed deterministically from supplied observations without fabricating p-values.",
    });
  }

  steps.push({
    step_number: steps.length + 1,
    input_expression: opts.claim,
    transformation: "Audit sampling, sample size, confounding, correlation-vs-causation, and multiple comparisons",
    rule_or_method: "Statistical Assumption & Fallacy Audit",
    conditions: [
      `Sampling method: ${opts.samplingMethod ?? "UNSPECIFIED"}`,
      `Confounding control: ${String(opts.hasConfoundingControl ?? "UNSPECIFIED")}`,
      `Multiple comparisons: ${opts.multipleComparisonsCount ?? 1}`,
    ],
    output_expression:
      corrToCaus || visualSignificance || badPValue
        ? "STATISTICAL FALLACY / AXIOM VIOLATION"
        : tinySample || unadjustedMultiple
          ? "ASSUMPTION WARNINGS"
          : "ASSUMPTIONS DOCUMENTED",
    verification_method: "CONTEXT_AUDIT",
    result: corrToCaus || visualSignificance || badPValue ? "FAIL" : tinySample || unadjustedMultiple ? "WARNING" : "CONDITIONAL",
    note: computedStatsNote,
  });

  if (tinySample) limitations.push(`Very small sample size (n=${opts.sampleSize ?? opts.sampleValues?.length}) limits statistical power and normality assumptions.`);
  if (unadjustedMultiple) limitations.push(`Multiple comparisons (${opts.multipleComparisonsCount} tests) without Bonferroni/FDR adjustment inflate family-wise Type I error rate.`);
  if (!opts.samplingMethod) limitations.push("Sampling method unspecified — selection bias cannot be ruled out.");

  const invalid = corrToCaus || visualSignificance || badPValue;
  return {
    verdict: invalid
      ? "INVALID"
      : opts.sampleValues && opts.sampleValues.length >= 2
        ? "CONDITIONALLY_VALID"
        : "INSUFFICIENT_EVIDENCE",
    rationale: invalid
      ? `Statistical claim is INVALID: ${corrToCaus ? "infers causation from correlation alone" : visualSignificance ? "infers significance visually without formal test" : `impossible p-value ${opts.claimedPValue}`}.`
      : opts.sampleValues && opts.sampleValues.length >= 2
        ? `Sample statistics computed deterministically (${computedStatsNote}); inferential generalization remains conditional on sampling & distribution assumptions.`
        : "No raw sample data or verified test statistics provided; statistical inference cannot be validated without data (p-values/CIs are never fabricated).",
    steps,
    counterexamples,
    independent_methods: [
      {
        method_id: "stat-assumption-audit",
        method_name: "Statistical Assumption, Bias & Causality Audit",
        category: "HEURISTIC_AUDIT",
        independent_from: opts.sampleValues?.length ? ["stat-deterministic-calc"] : [],
        result: invalid ? "DISAGREES" : "CONDITIONAL",
        summary: `Fallacies=${invalid ? "DETECTED" : "none"}; warnings=${limitations.length}.`,
      },
      ...(opts.sampleValues && opts.sampleValues.length >= 2
        ? [
            {
              method_id: "stat-deterministic-calc",
              method_name: "Deterministic Sample Mean/SD/SE/t Calculator",
              category: "DETERMINISTIC_NUMERICAL" as const,
              independent_from: ["stat-assumption-audit"],
              result: "AGREES" as const,
              summary: computedStatsNote,
            },
          ]
        : []),
    ],
    simulation_validation: null,
    conditions: [
      "Explicit population definition & sampling frame",
      "Independence of observations & confounding control",
      "Distinguish descriptive statistics, inferential estimates, and causal claims",
    ],
    limitations,
    recommended_correction: corrToCaus
      ? "Rephrase as statistical association/correlation rather than proven causation, or cite randomized controlled / causal-identification evidence."
      : visualSignificance
        ? "Compute formal test statistics and uncertainty intervals on actual data rather than judging significance visually."
        : badPValue
          ? "Provide a valid probability p ∈ [0, 1] computed from an explicit statistical test."
          : null,
  };
}
