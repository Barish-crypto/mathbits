/**
 * M7.3 Phases B, C, N & O — Universal Scientific Reasoning Engine Orchestrator
 *
 * Routes claims to deterministic domain-specific validators, validates M6.2 workflow DAGs,
 * integrates M7.1/M7.2 evidence, persists verdicts in EXISTING M6.4 & M6.5 registries,
 * records M6.8 observability spans/logs, and outputs graduated M4 production impact.
 */

import crypto from "node:crypto";
import os from "node:os";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "../db/index.js";
import { validateWorkflowDefinition } from "../m62/dagValidator.js";
import type { WorkflowDefinition } from "../m62/types.js";
import { getSharedM64Registry, type UniversalArtifactRegistry } from "../m64/index.js";
import { getSharedM65Engine, type UniversalKnowledgeTraceabilityEngine } from "../m65/index.js";
import { M68TelemetryStore } from "../m68/telemetryStore.js";
import { getSharedM72Engine } from "../m72/index.js";
import type { AuthUser } from "../security/authMiddleware.js";
import {
  buildIndependentValidationSummary,
  deriveDownstreamProductionImpact,
  extractAndAuditAssumptions,
} from "./assumptionsAndCounterexamples.js";
import { validateBiologicalClaim, validateStatisticalClaim } from "./bioAndStatsReasoning.js";
import { validateChemicalReaction, validateMolecularGeometryAndBonding } from "./chemistryReasoning.js";
import { validateM42SimulationModel, validateMergeSortClaim } from "./compAndSimReasoning.js";
import {
  validateDerivativeClaim,
  validateFourierSeries,
  validateMatrixMultiplication,
  validateSeriesConvergence,
  validateSymbolicEquivalence,
} from "./mathReasoning.js";
import {
  checkDimensionalConsistency,
  validateFaradayInductionModel,
  validateProjectileMotionModel,
} from "./physicsReasoning.js";
import {
  M73_SCHEMA_VERSION,
  type M73ClaimType,
  type M73CounterexampleRecord,
  type M73IndependentMethodEntry,
  type M73ReasoningStep,
  type M73ReasoningVerdict,
  type M73SimulationValidationReport,
  type M73ValidationRequest,
  type ScientificReasoningCase,
} from "./types.js";

function ensureM73Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m73_reasoning_cases (
      reasoning_case_id TEXT PRIMARY KEY,
      topic_id TEXT,
      research_plan_id TEXT,
      claim_id TEXT,
      owner_id TEXT NOT NULL,
      idempotency_key TEXT,
      domain TEXT NOT NULL,
      claim_type TEXT NOT NULL,
      verdict TEXT NOT NULL,
      m64_artifact_id TEXT,
      case_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m73_owner_created ON m73_reasoning_cases(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_m73_idempotency ON m73_reasoning_cases(owner_id, idempotency_key);
  `);
}

function inferDomainAndClaimType(req: M73ValidationRequest): { domain: string; claimType: M73ClaimType } {
  const s = req.structured_input;
  const text = req.claim.toLowerCase();

  let domain = req.domain?.toLowerCase().trim() || "";
  if (!domain) {
    if (s?.math_mode || /fourier|derivative|chain rule|integral|matrix|series|converge|polynomial/i.test(text)) {
      domain = "mathematics";
    } else if (s?.physics_mode || /projectile|faraday|lenz|electromagnetic|flux|velocity|acceleration|relativity|energy|newton|dimensional/i.test(text)) {
      domain = "physics";
    } else if (s?.chemistry_mode || /h2o|water molecule|vsepr|lewis|stoichiometr|balance|reaction|orbital|valence|mol\b/i.test(text)) {
      domain = "chemistry";
    } else if (s?.biology_mode || /photosynthesis|calvin|thylakoid|chloroplast|dna|protein|cell|species|evolution/i.test(text)) {
      domain = "biology";
    } else if (s?.statistics_mode || /p-value|confidence interval|correlation|sample size|confounding|bonferroni|statistic|distribution/i.test(text)) {
      domain = "statistics";
    } else if (s?.cs_mode || /merge sort|binary search|algorithm|complexity|o\(n|invariant|backpropagation/i.test(text)) {
      domain = "computer_science";
    } else if (/orbit|kepler|planet|black hole|galaxy|light-year|parsec/i.test(text)) {
      domain = "astronomy";
    } else {
      domain = "general";
    }
  }

  let claimType: M73ClaimType = req.claim_type ?? "MODEL_BASED";
  if (!req.claim_type) {
    if (/analogy|like a rubber sheet|like a bowling ball|metaphor/i.test(text)) claimType = "ANALOGICAL";
    else if (domain === "mathematics") claimType = "MATHEMATICAL";
    else if (domain === "physics" || domain === "astronomy") claimType = "PHYSICAL";
    else if (domain === "chemistry") claimType = "CHEMICAL";
    else if (domain === "biology") claimType = "BIOLOGICAL";
    else if (domain === "statistics") claimType = "STATISTICAL";
    else if (domain === "computer_science") claimType = "COMPUTATIONAL";
    else claimType = "EMPIRICAL";
  }

  return { domain, claimType };
}

/**
 * Build and validate a real M6.2 WorkflowDefinition for M7.3 scientific reasoning (zero duplicate DAG engine).
 */
function buildAndValidateM62ReasoningDag(caseId: string, domain: string, claimType: M73ClaimType): {
  workflow_id: string;
  dag_valid: boolean;
  node_count: number;
  validation_errors: string[];
} {
  const now = new Date().toISOString();
  const workflow: WorkflowDefinition = {
    id: `wf-m73-${caseId}`,
    name: `M7.3 Scientific Reasoning DAG (${domain}/${claimType})`,
    description: "Deterministic domain validation -> assumption & counterexample audit -> independent verdict gate",
    version: "1.0.0",
    nodes: [
      {
        id: "m73_route_and_validate",
        name: "Domain Reasoning Method Router",
        type: "TASK",
        description: `Route ${claimType} claim in ${domain} to deterministic validators`,
        handler_key: "m73.domain_router",
        input_contract: { contract_type: "m73.input", required_fields: ["claim", "domain"] },
        output_contract: { contract_type: "m73.domain_out", required_fields: ["steps", "counterexamples", "raw_verdict"] },
        dependencies: [],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["raw_verdict"] },
      },
      {
        id: "m73_assumptions_and_gate",
        name: "Assumption Audit, Independent Validation & M4 Production Gate",
        type: "VALIDATION",
        description: "Audit missing assumptions, compute independent-method matrix, persist M6.4/M6.5 provenance, emit M4 policy",
        handler_key: "m73.verdict_gate",
        input_contract: { contract_type: "m73.gate_in", required_fields: ["steps", "counterexamples", "raw_verdict"] },
        output_contract: { contract_type: "m73.gate_out", required_fields: ["verdict", "downstream_impact"] },
        dependencies: ["m73_route_and_validate"],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "MARK_PARTIAL",
        validation_policy: { required_output_fields: ["verdict"], scientific_hard_gate: true },
      },
    ],
    edges: [
      {
        id: "e-m73-route-to-gate",
        from: "m73_route_and_validate",
        to: "m73_assumptions_and_gate",
        dependency_type: "DATA",
      },
    ],
    input_schema: { contract_type: "m73.wf.in", required_fields: ["claim", "domain"] },
    output_schema: { contract_type: "m73.wf.out", required_fields: ["verdict", "downstream_impact"] },
    resource_requirements: { cpu_units: 1, ram_mb: 256, gpu_required: false },
    retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
    validation_rules: ["DAG_ACYCLIC", "SCIENTIFIC_HARD_GATE"],
    execution_policy: { max_concurrency: 1, allow_parallel: false, fallback_to_sequential: true, max_subworkflow_depth: 1, fail_fast_on_scientific_error: false },
    timeout_policy: { workflow_timeout_ms: 30_000, default_node_timeout_ms: 10_000 },
    created_at: now,
    updated_at: now,
  };

  const val = validateWorkflowDefinition(workflow);
  return {
    workflow_id: workflow.id,
    dag_valid: val.valid,
    node_count: workflow.nodes.length,
    validation_errors: val.diagnostics.filter((d) => d.severity === "ERROR").map((d) => `${d.error_code}: ${d.explanation}`),
  };
}

export class UniversalScientificReasoningEngine {
  private readonly db: DatabaseSync;
  private readonly m64: UniversalArtifactRegistry;
  private readonly m65: UniversalKnowledgeTraceabilityEngine;
  private readonly telemetry: M68TelemetryStore;

  constructor(opts?: {
    db?: DatabaseSync;
    artifactRegistry?: UniversalArtifactRegistry;
    traceabilityEngine?: UniversalKnowledgeTraceabilityEngine;
  }) {
    this.db = opts?.db ?? getDb(process.env.DATABASE_PATH || "./data/reel_factory.db");
    this.m64 = opts?.artifactRegistry ?? getSharedM64Registry({ db: this.db });
    this.m65 = opts?.traceabilityEngine ?? getSharedM65Engine({ db: this.db, artifactRegistry: this.m64 });
    this.telemetry = new M68TelemetryStore({
      db: this.db,
      logDir: path.join(os.tmpdir(), "ueai-m68-logs"),
    });
    ensureM73Schema(this.db);
  }

  /**
   * Execute complete M7.3 Scientific Reasoning validation for any claim, equation, derivation,
   * chemical reaction, biological mechanism, statistical claim, algorithm, or M4.2 simulation.
   */
  validateClaim(req: M73ValidationRequest): ScientificReasoningCase {
    if (!req.claim || !req.claim.trim()) {
      throw Object.assign(new Error("claim string is required for M7.3 scientific reasoning."), {
        code: "VALIDATION_ERROR",
      });
    }

    const ownerId = req.owner_id ?? "system";
    if (req.idempotency_key && req.persist !== false) {
      const existing = this.db
        .prepare(`SELECT case_json FROM m73_reasoning_cases WHERE owner_id = ? AND idempotency_key = ? LIMIT 1`)
        .get(ownerId, req.idempotency_key) as { case_json?: string } | undefined;
      if (existing?.case_json) {
        return JSON.parse(existing.case_json) as ScientificReasoningCase;
      }
    }

    const t0 = Date.now();
    const caseId = `rcase-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const traceId = `tr-m73-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const { domain, claimType } = inferDomainAndClaimType(req);
    const m62Workflow = buildAndValidateM62ReasoningDag(caseId, domain, claimType);

    // Pull evidence from M7.2 research_run_id if provided (Phase O integration)
    const evidenceRefs: ScientificReasoningCase["evidence_references"] = (req.evidence_references ?? []).map((e) => ({
      evidence_id: e.evidence_id,
      source_id: e.source_id,
      summary: e.summary,
      scope: e.scope ?? "USER_LINKED",
    }));
    if (req.research_run_id) {
      try {
        const m72 = getSharedM72Engine({ db: this.db });
        const lookup = m72.getResearchRunById(req.research_run_id, {
          id: ownerId,
          email: `${ownerId}@local`,
          role: ownerId === "system" ? "admin" : "owner",
        });
        if (lookup.found && lookup.allowed && lookup.run) {
          for (const ev of lookup.run.evidence.slice(0, 6)) {
            evidenceRefs.push({
              evidence_id: ev.evidence_id,
              source_id: ev.source_id,
              summary: ev.exact_quote_or_paraphrase.slice(0, 200),
              scope: ev.evidence_scope,
            });
          }
        }
      } catch {
        /* non-fatal */
      }
    }

    // ── Phase C: Extensible Domain Reasoning Method Router ──────────────────
    const s = req.structured_input ?? {};
    let verdict: M73ReasoningVerdict = "NOT_FORMALLY_VERIFIED";
    let rationale = "";
    let steps: M73ReasoningStep[] = [];
    let counterexamples: M73CounterexampleRecord[] = [];
    let independentMethods: M73IndependentMethodEntry[] = [];
    let simValidation: M73SimulationValidationReport | null = null;
    let engineConditions: string[] = [...(req.conditions ?? [])];
    let limitations: string[] = [];
    let recommendedCorrection: string | null = null;
    const validationMethodsUsed: string[] = [];

    try {
      // Explicit analogy guard: NEVER present analogy as physical mechanism!
      if (claimType === "ANALOGICAL" && !s.math_mode && !s.physics_mode && !s.chemistry_mode && !s.cs_mode) {
        validationMethodsUsed.push("analogy_boundary_audit");
        const claimsLiteralMechanism = /literally\s+is|exact\s+physical\s+mechanism|proves?\s+that\s+.*works?\s+by/i.test(req.claim);
        verdict = claimsLiteralMechanism ? "INVALID" : "CONDITIONALLY_VALID";
        rationale = claimsLiteralMechanism
          ? "Analogies cannot be presented as literal physical mechanisms or scientific proof."
          : "Recognized as a pedagogical analogy; valid ONLY when explicitly labeled as an analogy with disclosed breakdown boundaries.";
        steps.push({
          step_number: 1,
          input_expression: req.claim,
          transformation: "Inspect whether analogy is misrepresented as literal mechanism or proof",
          rule_or_method: "Analogical Epistemic Boundary Audit",
          conditions: ["Must be explicitly labeled as pedagogical analogy"],
          output_expression: claimsLiteralMechanism ? "MISREPRESENTED AS MECHANISM" : "LABELED ANALOGY",
          verification_method: "CONTEXT_AUDIT",
          result: claimsLiteralMechanism ? "FAIL" : "CONDITIONAL",
          note: rationale,
        });
        limitations.push("Pedagogical analogies break down outside narrow illustrative regimes and do not prove mechanisms.");
        if (claimsLiteralMechanism) {
          recommendedCorrection = "Reframe explicitly as a teaching analogy and state where the analogy breaks down.";
        }
      } else if (s.simulation_domain && s.simulation_concept && !s.math_mode && !s.physics_mode && !s.chemistry_mode && !s.cs_mode) {
        validationMethodsUsed.push("m42_m44_simulation_validator");
        simValidation = validateM42SimulationModel({
          domain: s.simulation_domain,
          concept: s.simulation_concept,
          params: s.simulation_params,
        });
        verdict =
          simValidation.validation_status === "NOT_VALIDATED"
            ? "UNSUPPORTED_DOMAIN"
            : simValidation.validation_status === "ANALYTICALLY_CHECKED" || simValidation.validation_status === "EMPIRICALLY_COMPARED"
              ? "CONDITIONALLY_VALID"
              : "PARTIALLY_VALID";
        rationale = `Simulation '${simValidation.model_id}' validation status: ${simValidation.validation_status}. ${simValidation.stability_assessment}`;
        engineConditions.push(...simValidation.boundary_conditions);
        limitations.push(...simValidation.limitations, simValidation.visual_plausibility_disclaimer);
      } else if (domain === "mathematics" || s.math_mode) {
        if (s.math_mode === "DERIVATIVE" && s.expression && s.expected_expression) {
          validationMethodsUsed.push("symbolic_differentiation", "finite_difference_spot_check");
          const r = validateDerivativeClaim({
            expression: s.expression,
            claimedDerivative: s.expected_expression,
            variable: s.variable ?? "x",
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.math_mode === "EQUIVALENCE" && s.expression && s.expected_expression) {
          validationMethodsUsed.push("symbolic_ast_simplification", "numerical_counterexample_probe");
          const r = validateSymbolicEquivalence({
            lhs: s.expression,
            rhs: s.expected_expression,
            variable: s.variable ?? "x",
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.math_mode === "FOURIER" || /fourier/i.test(req.claim)) {
          validationMethodsUsed.push("simpson_orthogonality_quadrature", "fourier_partial_sum_reconstruction", "gibbs_counterexample_check");
          const claimsUniversal = /every\s+function|all\s+functions.*converge\s+uniformly|without\s+overshoot|no\s+gibbs/i.test(req.claim);
          const r = validateFourierSeries({
            signal: s.fourier_signal ?? "square",
            harmonics: s.fourier_harmonics ?? 9,
            claimedUniversalPointwiseConvergence: claimsUniversal,
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.math_mode === "SERIES" && s.series_type && s.series_param !== undefined && s.claimed_converges !== undefined) {
          validationMethodsUsed.push("series_convergence_criterion");
          const r = validateSeriesConvergence({
            seriesType: s.series_type,
            param: s.series_param,
            claimedConverges: s.claimed_converges,
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.math_mode === "MATRIX_VECTOR" && s.matrix_a && s.matrix_b && s.claimed_matrix) {
          validationMethodsUsed.push("exact_matrix_product");
          const r = validateMatrixMultiplication({ a: s.matrix_a, b: s.matrix_b, claimed: s.claimed_matrix });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.math_mode === "DERIVATION" && s.derivation_steps?.length) {
          validationMethodsUsed.push("stepwise_symbolic_derivation");
          let allOk = true;
          let stepNum = 1;
          for (const st of s.derivation_steps) {
            const eq = validateSymbolicEquivalence({ lhs: st.input, rhs: st.output, variable: s.variable ?? "x" });
            const stepOk = eq.verdict !== "INVALID";
            if (!stepOk) allOk = false;
            steps.push({
              step_number: stepNum++,
              input_expression: st.input,
              transformation: st.rule,
              rule_or_method: st.rule,
              conditions: [...(st.conditions ?? []), ...eq.conditions],
              output_expression: st.output,
              verification_method: eq.verdict === "VALIDATED" ? "SYMBOLIC_EXACT" : "NUMERICAL_SPOT_CHECK",
              result: stepOk ? (eq.verdict === "VALIDATED" ? "PASS" : "CONDITIONAL") : "FAIL",
              note: eq.rationale,
            });
            counterexamples.push(...eq.counterexamples);
          }
          verdict = allOk ? "CONDITIONALLY_VALID" : "INVALID";
          rationale = allOk
            ? `All ${s.derivation_steps.length} derivation steps checked without counterexample (subject to recorded domain conditions).`
            : "One or more derivation steps failed symbolic/numerical equivalence check.";
        } else {
          validationMethodsUsed.push("math_evidence_audit");
          verdict = evidenceRefs.length > 0 ? "NOT_FORMALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE";
          rationale = "Prose mathematical claim received without structured formal expression; cannot be labeled formally proven without symbolic/formal specification.";
          limitations.push("Provide structured_input (expression/expected_expression/derivation_steps) for deterministic mathematical verification.");
        }
      } else if (domain === "physics" || s.physics_mode) {
        if (s.physics_mode === "DIMENSIONAL" && s.lhs_unit && s.rhs_unit) {
          validationMethodsUsed.push("si_dimensional_algebra");
          const r = checkDimensionalConsistency(s.lhs_unit, s.rhs_unit);
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.physics_mode === "PROJECTILE" || /projectile/i.test(req.claim)) {
          validationMethodsUsed.push("si_dimensional_algebra", "energy_conservation", "m42_projectile_comparison");
          const r = validateProjectileMotionModel(s.projectile_params ?? { v0: 20, angleDeg: 45, g: 9.81 });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, simulation_validation: simValidation, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.physics_mode === "FARADAY" || /faraday|lenz|electromagnetic induction/i.test(req.claim)) {
          validationMethodsUsed.push("si_em_dimensional_algebra", "lenz_sign_conservation", "m42_em_comparison");
          const wrongSignText = /positive\s+sign|without\s+(a\s+)?minus|\+\s*n\s*\*?\s*d/i.test(req.claim);
          const r = validateFaradayInductionModel({
            turnsN: s.faraday_params?.turnsN ?? 10,
            phiMax: s.faraday_params?.phiMax ?? 0.5,
            omega: s.faraday_params?.omega ?? Math.PI,
            signConvention: s.faraday_params?.signConvention ?? (wrongSignText ? "POSITIVE_WRONG" : "NEGATIVE_LENZ"),
            claimedPeakEmf: s.faraday_params?.claimedPeakEmf,
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, simulation_validation: simValidation, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else {
          validationMethodsUsed.push("physics_domain_boundary_audit");
          verdict = evidenceRefs.length > 0 ? "NOT_FORMALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE";
          rationale = "Physical claim outside specialized deterministic solvers (projectile, Faraday, SI units); requires explicit units, equations, or empirical evidence.";
          limitations.push("Full PDE/GR/quantum field solvers are not implemented; do not claim full physical verification.");
        }
      } else if (domain === "chemistry" || s.chemistry_mode) {
        if (s.chemistry_mode === "REACTION_BALANCE" && s.reaction) {
          validationMethodsUsed.push("atom_conservation", "charge_conservation");
          const r = validateChemicalReaction(s.reaction);
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else if (s.chemistry_mode === "MOLECULAR_GEOMETRY" || /h2o|water molecule|vsepr|lewis/i.test(req.claim)) {
          validationMethodsUsed.push("valence_electron_count", "vsepr_model_hierarchy_audit", "m42_chemistry_comparison");
          const r = validateMolecularGeometryAndBonding({
            formula: s.molecule_formula ?? "H2O",
            claimedValenceElectrons: s.claimed_valence_electrons,
            claimedGeometry: s.claimed_geometry,
            claimedBondAngleDeg: s.claimed_bond_angle_deg,
            claimedModelLevel: s.claimed_model_level,
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, simulation_validation: simValidation, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else {
          validationMethodsUsed.push("chemistry_evidence_audit");
          verdict = evidenceRefs.length > 0 ? "NOT_FORMALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE";
          rationale = "Chemical claim lacks structured reaction or molecular specification for deterministic stoichiometry/VSEPR checks.";
        }
      } else if (domain === "biology" || s.biology_mode) {
        validationMethodsUsed.push("biological_mechanism_audit", "species_context_audit");
        const r = validateBiologicalClaim({
          claim: req.claim,
          mode: s.biology_mode,
          claimedReaction: s.claimed_reaction,
          speciesOrContext: s.species_or_context,
          hasExperimentalControl: s.has_experimental_control,
          evidenceCount: evidenceRefs.length,
        });
        ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, simulation_validation: simValidation, limitations, recommended_correction: recommendedCorrection } = r);
        engineConditions.push(...r.conditions);
      } else if (domain === "statistics" || s.statistics_mode) {
        validationMethodsUsed.push("statistical_assumption_audit", ...(s.sample_values?.length ? ["deterministic_sample_stats"] : []));
        const r = validateStatisticalClaim({
          claim: req.claim,
          sampleValues: s.sample_values,
          populationMeanNull: s.population_mean_null,
          sampleSize: s.sample_size,
          samplingMethod: s.sampling_method,
          hasConfoundingControl: s.has_confounding_control,
          multipleComparisonsCount: s.multiple_comparisons_count,
          claimsCausationFromCorrelation: s.claims_causation_from_correlation,
          claimedPValue: s.claimed_p_value,
        });
        ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, limitations, recommended_correction: recommendedCorrection } = r);
        engineConditions.push(...r.conditions);
      } else if (domain === "computer_science" || s.cs_mode) {
        if (s.cs_mode === "MERGE_SORT" || /merge\s*sort/i.test(req.claim)) {
          validationMethodsUsed.push("merge_sort_invariants", "randomized_property_testing", "master_theorem_complexity");
          const r = validateMergeSortClaim({
            claimedComplexity: s.claimed_complexity,
            testInputs: s.test_inputs,
            injectBuggyMerge: s.inject_buggy_merge,
          });
          ({ verdict, rationale, steps, counterexamples, independent_methods: independentMethods, simulation_validation: simValidation, limitations, recommended_correction: recommendedCorrection } = r);
          engineConditions.push(...r.conditions);
        } else {
          validationMethodsUsed.push("cs_evidence_audit");
          verdict = evidenceRefs.length > 0 ? "NOT_FORMALLY_VERIFIED" : "INSUFFICIENT_EVIDENCE";
          rationale = "Computational claim outside Merge Sort deterministic verifier; cannot certify correctness without reference invariants/tests.";
        }
      } else {
        validationMethodsUsed.push("domain_support_check");
        verdict = evidenceRefs.length > 0 ? "NOT_FORMALLY_VERIFIED" : "UNSUPPORTED_DOMAIN";
        rationale = `No dedicated deterministic solver registered for domain '${domain}'; verdict reflects honest capability boundary.`;
        limitations.push(`Domain '${domain}' requires domain-specific evidence review rather than automated formal proof.`);
      }
    } catch (err) {
      verdict = "INVALID";
      rationale = `Deterministic parser/validator rejected malformed input: ${err instanceof Error ? err.message : String(err)}`;
      limitations.push("Check mathematical, unit, or chemical formula syntax.");
    }

    // ── Phase K, M & O: Assumptions, Independent Matrix & M4 Production Impact
    const { assumptions, missingAssumptions } = extractAndAuditAssumptions({
      domain,
      claimText: req.claim,
      userAssumptions: req.assumptions ?? [],
      engineConditions,
    });
    const independentValidation = buildIndependentValidationSummary(independentMethods);
    const downstreamImpact = deriveDownstreamProductionImpact({
      verdict,
      claimType,
      claimRole: req.claim_role,
      missingAssumptions,
      recommendedCorrection,
    });

    const uncertaintyLevel: ScientificReasoningCase["uncertainty"]["level"] =
      verdict === "VALIDATED" && independentValidation.independent_methods_count >= 2
        ? "LOW"
        : verdict === "CONDITIONALLY_VALID" || verdict === "PARTIALLY_VALID"
          ? "MODERATE"
          : verdict === "INVALID" || verdict === "CONTRADICTED"
            ? "LOW"
            : "HIGH";

    const nowIso = new Date().toISOString();
    const reasoningCase: ScientificReasoningCase = {
      schema_version: M73_SCHEMA_VERSION,
      reasoning_case_id: caseId,
      topic_id: req.topic_id ?? null,
      research_plan_id: req.research_plan_id ?? null,
      research_run_id: req.research_run_id ?? null,
      claim_id: req.claim_id ?? null,
      owner_id: ownerId,
      created_at: nowIso,
      domain,
      claim_type: claimType,
      original_claim: req.claim,
      normalized_claim: req.claim.replace(/\s+/g, " ").trim(),
      premises: req.premises ?? [],
      assumptions,
      missing_assumptions: missingAssumptions,
      variables: Object.entries(req.units ?? {}).map(([symbol, unit]) => ({
        symbol,
        meaning: symbol,
        unit,
      })),
      equations: req.equations ?? (s.expression ? [s.expression] : s.reaction ? [s.reaction] : []),
      units: req.units ?? {},
      conditions: [...new Set(engineConditions)],
      boundary_conditions: req.boundary_conditions ?? [],
      evidence_references: evidenceRefs,
      validation_methods: validationMethodsUsed,
      reasoning_steps: steps,
      counterexamples,
      independent_validation: independentValidation,
      simulation_validation: simValidation,
      uncertainty: {
        level: uncertaintyLevel,
        reasons: [
          ...(missingAssumptions.length ? [`${missingAssumptions.length} required assumption(s) not explicitly stated in claim.`] : []),
          ...(independentValidation.same_model_warning ? [independentValidation.same_model_warning] : []),
        ],
        epistemic_boundary:
          "Exposes concise auditable formal steps, equations, and deterministic calculations only; never claims LLM text or animation plausibility as formal proof.",
      },
      verdict,
      verdict_rationale: rationale,
      limitations: [...new Set(limitations)],
      recommended_correction: recommendedCorrection,
      downstream_impact: downstreamImpact,
      m62_workflow: m62Workflow,
      persistence: {
        m64_artifact_id: null,
        m64_content_hash: null,
        m65_claim_id: null,
        m65_evidence_ids: [],
        m68_trace_id: traceId,
      },
    };

    // ── Phase O: Persist into EXISTING M6.5, M6.4, M6.8 & SQLite history ────
    if (req.persist !== false) {
      let m64ArtifactId: string | null = null;
      let m64Hash: string | null = null;
      let m65ClaimId: string | null = null;
      const m65EvIds: string[] = evidenceRefs.map((e) => e.evidence_id);

      try {
        const m65SourceId = "src-m73-deterministic-engine";
        if (!this.m65.getSource(m65SourceId)) {
          this.m65.registerSource({
            id: m65SourceId,
            title: "M7.3 Deterministic Scientific Reasoning Engine (Local Formal & Numerical Validators)",
            author_or_org: "Universal Education AI (Local Deterministic Runtime)",
            location_ref: "server/src/m73/reasoningEngine.ts",
            source_type: "PRIMARY_SOURCE",
            relevant_location: `${domain}/${claimType}`,
            reliability_assessment: "HIGH",
            consulted: true,
          });
        }
        const m65EvStatus =
          verdict === "VALIDATED"
            ? "VERIFIED"
            : verdict === "CONDITIONALLY_VALID" || verdict === "PARTIALLY_VALID"
              ? "PARTIALLY_VERIFIED"
              : verdict === "INVALID" || verdict === "CONTRADICTED"
                ? "CONTRADICTED"
                : "UNVERIFIED";
        const m65Ev = this.m65.registerEvidence({
          source_id: m65SourceId,
          source_location: `case:${caseId}`,
          finding: `M7.3 (${validationMethodsUsed.join(", ") || "audit"}): ${rationale}`,
          evidence_type:
            claimType === "MATHEMATICAL" ? "mathematical_derivation" : "computational_simulation",
          verification_status: m65EvStatus,
          actor: ownerId,
        });
        const m65Cl = this.m65.registerClaim({
          claim_text: reasoningCase.normalized_claim,
          canonical_concept: `${domain}:${claimType}`,
          claim_type:
            claimType === "MATHEMATICAL"
              ? "derivation"
              : claimType === "ANALOGICAL"
                ? "assumption"
                : "fact",
          domain,
          source_references: [m65SourceId],
          evidence_references: [m65Ev.id],
          verification_status: m65EvStatus,
          verification_method: validationMethodsUsed.join(", ") || "m73_audit",
          limitations: reasoningCase.limitations,
          actor: ownerId,
        });
        m65ClaimId = m65Cl.id;
        m65EvIds.push(m65Ev.id);
      } catch {
        /* non-fatal */
      }

      try {
        const art = this.m64.registerArtifact({
          job_id: req.job_id ?? caseId,
          owner_id: ownerId,
          type: "RESEARCH_DOCUMENT",
          name: `m73_reasoning_${caseId}.json`,
          description: `M7.3 Scientific Reasoning Verdict (${verdict}) for ${domain}/${claimType}`,
          content: Buffer.from(JSON.stringify(reasoningCase, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m73.scientific_reasoning_engine",
          metadata: {
            schema_version: "1.0",
            domain,
            topic: reasoningCase.normalized_claim.slice(0, 120),
            language: "en",
            attributes: {
              m73_schema_version: M73_SCHEMA_VERSION,
              reasoning_case_id: caseId,
              verdict,
              downstream_action: downstreamImpact.action,
            },
          },
        });
        m64ArtifactId = art.id;
        m64Hash = art.content_hash;
      } catch {
        /* non-fatal */
      }

      try {
        const sp = this.telemetry.startSpan({
          trace_id: traceId,
          correlation_id: caseId,
          job_id: req.job_id ?? caseId,
          workflow_id: m62Workflow.workflow_id,
          node_id: "m73_assumptions_and_gate",
          stage_name: `m73:${domain}:${claimType}`,
          kind: "STAGE_EXECUTION",
          attempt: 1,
          queue_wait_ms: 0,
        });
        this.telemetry.finishSpan(sp.span_id, {
          status: verdict === "INVALID" || verdict === "CONTRADICTED" ? "BLOCKED" : "SUCCEEDED",
          error_message: verdict === "INVALID" ? rationale : null,
          execution_duration_ms: Date.now() - t0,
        });
      } catch {
        /* non-fatal */
      }

      reasoningCase.persistence = {
        m64_artifact_id: m64ArtifactId,
        m64_content_hash: m64Hash,
        m65_claim_id: m65ClaimId,
        m65_evidence_ids: m65EvIds,
        m68_trace_id: traceId,
      };

      this.db
        .prepare(
          `INSERT OR REPLACE INTO m73_reasoning_cases
           (reasoning_case_id, topic_id, research_plan_id, claim_id, owner_id, idempotency_key, domain, claim_type, verdict, m64_artifact_id, case_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          caseId,
          reasoningCase.topic_id,
          reasoningCase.research_plan_id,
          reasoningCase.claim_id,
          ownerId,
          req.idempotency_key ?? null,
          domain,
          claimType,
          verdict,
          m64ArtifactId,
          JSON.stringify(reasoningCase),
          nowIso
        );
    }

    return reasoningCase;
  }

  getReasoningCaseById(
    caseId: string,
    user: AuthUser
  ): { found: boolean; allowed: boolean; reasoningCase?: ScientificReasoningCase } {
    const row = this.db
      .prepare(`SELECT owner_id, case_json FROM m73_reasoning_cases WHERE reasoning_case_id = ? LIMIT 1`)
      .get(caseId) as { owner_id: string; case_json: string } | undefined;
    if (!row) return { found: false, allowed: false };
    if (user.role !== "admin" && row.owner_id !== user.id) {
      return { found: true, allowed: false };
    }
    return { found: true, allowed: true, reasoningCase: JSON.parse(row.case_json) as ScientificReasoningCase };
  }

  listReasoningCases(user: AuthUser, limit = 50): Array<{
    reasoning_case_id: string;
    domain: string;
    claim_type: string;
    verdict: string;
    m64_artifact_id: string | null;
    owner_id: string;
    created_at: string;
  }> {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    return user.role === "admin"
      ? (this.db
          .prepare(
            `SELECT reasoning_case_id, domain, claim_type, verdict, m64_artifact_id, owner_id, created_at
             FROM m73_reasoning_cases ORDER BY created_at DESC LIMIT ?`
          )
          .all(safeLimit) as any[])
      : (this.db
          .prepare(
            `SELECT reasoning_case_id, domain, claim_type, verdict, m64_artifact_id, owner_id, created_at
             FROM m73_reasoning_cases WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
          )
          .all(user.id, safeLimit) as any[]);
  }
}
