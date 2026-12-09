/**
 * M7.4 Phases B & P — Adaptive Explanation Intelligence Engine Orchestrator
 *
 * Composes:
 * - M7.1 Universal Topic Understanding (domain, concepts, prerequisite DAG, complexity, skills)
 * - M7.2 Deep Research Intelligence (optional linked research_run_id evidence)
 * - M7.3 Universal Scientific Reasoning (HARD GATE claim, equation & analogy validation)
 * - M6.2 Workflow DAG Validator (wf-m74-<id>)
 * - M6.4 Artifact Registry (versioned immutable SHA256 ExplanationPlan artifacts)
 * - M6.5 Traceability Engine (source -> evidence -> explanation claim provenance)
 * - M6.8 Telemetry Store
 * - M4.3 / M4.5 / M6.7 production handoff guidance (ZERO second video pipeline)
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
import { getSharedM71Engine } from "../m71/index.js";
import { getSharedM72Engine } from "../m72/index.js";
import { getSharedM73Engine } from "../m73/index.js";
import type { AuthUser } from "../security/authMiddleware.js";
import { analyzeConceptDifficulty, buildAudienceProfile } from "./audienceAndDifficulty.js";
import { buildTopicPedagogicalPack } from "./examplesAnalogiesMisconceptions.js";
import { adaptEquationsForAudience, evaluateCognitiveLoadAndPacing } from "./mathVisualPacing.js";
import { evaluateExplanationQuality, runBoundedExplanationRefinement } from "./qualityAndRefinement.js";
import { buildProgressiveExplanationSegments, selectExplanationStrategies } from "./strategyAndBuilder.js";
import {
  M74_SCHEMA_VERSION,
  type ExplanationPlan,
  type M74AnalogyItem,
  type M74GenerateRequest,
} from "./types.js";

function ensureM74Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS m74_explanation_plans (
      explanation_id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      topic TEXT NOT NULL,
      domain TEXT NOT NULL,
      audience_level TEXT NOT NULL,
      explanation_depth TEXT NOT NULL,
      owner_id TEXT NOT NULL,
      idempotency_key TEXT,
      status TEXT NOT NULL,
      version INTEGER NOT NULL,
      m64_artifact_id TEXT,
      plan_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_m74_owner_created ON m74_explanation_plans(owner_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_m74_idempotency ON m74_explanation_plans(owner_id, idempotency_key);
  `);
}

function buildAndValidateM62ExplanationDag(explanationId: string, domain: string): {
  workflow_id: string;
  dag_valid: boolean;
  node_count: number;
  validation_errors: string[];
} {
  const now = new Date().toISOString();
  const wf: WorkflowDefinition = {
    id: `wf-m74-${explanationId}`,
    name: `M7.4 Adaptive Explanation Pipeline (${domain})`,
    description: "M7.1/M7.2 Context -> Audience & Strategy Planning -> M7.3 Scientific Hard Gate & Refinement",
    version: "1.0.0",
    nodes: [
      {
        id: "m74_context_and_audience",
        name: "M7.1/M7.2 Context & Audience Difficulty Analysis",
        type: "TASK",
        description: "Reuse M7.1 concepts/prerequisites and M7.2 evidence; build audience & 10-factor difficulty profile",
        handler_key: "m74.audience_difficulty",
        input_contract: { contract_type: "m74.in", required_fields: ["topic"] },
        output_contract: { contract_type: "m74.context", required_fields: ["audience_profile", "difficulty_profile"] },
        dependencies: [],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["audience_profile"] },
      },
      {
        id: "m74_build_progressive_plan",
        name: "Strategy, Progressive Segments, Analogies & Math Adaptation",
        type: "TASK",
        description: "Build progressive explanation segments, traceable examples, bounded analogies & visual recommendations",
        handler_key: "m74.segment_builder",
        input_contract: { contract_type: "m74.context", required_fields: ["audience_profile", "difficulty_profile"] },
        output_contract: { contract_type: "m74.draft", required_fields: ["explanation_segments", "equations"] },
        dependencies: ["m74_context_and_audience"],
        execution_mode: "LOCAL",
        timeout_ms: 10_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["explanation_segments"] },
      },
      {
        id: "m74_quality_and_m73_gate",
        name: "M7.3 Scientific Accuracy Hard Gate & Bounded Refinement",
        type: "VALIDATION",
        description: "Validate key claims with M7.3, score 14 quality dimensions, run bounded versioned refinement & persist M6.4/M6.5",
        handler_key: "m74.quality_gate",
        input_contract: { contract_type: "m74.draft", required_fields: ["explanation_segments", "equations"] },
        output_contract: { contract_type: "m74.plan", required_fields: ["status", "quality_report"] },
        dependencies: ["m74_build_progressive_plan"],
        execution_mode: "LOCAL",
        timeout_ms: 15_000,
        retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
        resource_requirements: { cpu_units: 1, ram_mb: 128, gpu_required: false },
        failure_policy: "FAIL_FAST",
        validation_policy: { required_output_fields: ["quality_report"], scientific_hard_gate: true },
      },
    ],
    edges: [
      { id: "e-m74-1", from: "m74_context_and_audience", to: "m74_build_progressive_plan", dependency_type: "DATA" },
      { id: "e-m74-2", from: "m74_build_progressive_plan", to: "m74_quality_and_m73_gate", dependency_type: "DATA" },
    ],
    input_schema: { contract_type: "m74.wf.in", required_fields: ["topic"] },
    output_schema: { contract_type: "m74.wf.out", required_fields: ["status", "quality_report"] },
    resource_requirements: { cpu_units: 1, ram_mb: 256, gpu_required: false },
    retry_policy: { max_attempts: 1, initial_delay_ms: 100, maximum_delay_ms: 100, backoff_strategy: "FIXED", retryable_error_categories: [] },
    validation_rules: ["DAG_ACYCLIC", "SCIENTIFIC_HARD_GATE"],
    execution_policy: { max_concurrency: 1, allow_parallel: false, fallback_to_sequential: true, max_subworkflow_depth: 1, fail_fast_on_scientific_error: true },
    timeout_policy: { workflow_timeout_ms: 45_000, default_node_timeout_ms: 15_000 },
    created_at: now,
    updated_at: now,
  };

  const v = validateWorkflowDefinition(wf);
  return {
    workflow_id: wf.id,
    dag_valid: v.valid,
    node_count: wf.nodes.length,
    validation_errors: v.diagnostics.filter((d) => d.severity === "ERROR").map((d) => `${d.error_code}: ${d.explanation}`),
  };
}

export class AdaptiveExplanationIntelligenceEngine {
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
    ensureM74Schema(this.db);
  }

  async generateExplanationPlan(req: M74GenerateRequest): Promise<ExplanationPlan> {
    if (!req.topic || !req.topic.trim()) {
      throw Object.assign(new Error("topic (non-empty string) is required for M7.4 Adaptive Explanation."), {
        code: "VALIDATION_ERROR",
      });
    }

    const ownerId = req.owner_id ?? "system";
    if (req.idempotency_key && req.persist !== false) {
      const existing = this.db
        .prepare(`SELECT plan_json FROM m74_explanation_plans WHERE owner_id = ? AND idempotency_key = ? LIMIT 1`)
        .get(ownerId, req.idempotency_key) as { plan_json?: string } | undefined;
      if (existing?.plan_json) {
        return JSON.parse(existing.plan_json) as ExplanationPlan;
      }
    }

    const t0 = Date.now();
    const explanationId = `expl-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
    const traceId = `tr-m74-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;

    // 1. Reuse M7.1 Universal Topic Understanding
    const m71 = getSharedM71Engine({ db: this.db });
    const m71Plan = await m71.generateUnderstandingPlan({
      topic: req.topic.trim(),
      domain_hint: req.domain,
      language: req.language ?? "en",
      persist: false,
      owner_id: ownerId,
    });
    const domain = req.domain?.trim().toLowerCase() || m71Plan.domain_classification.primary_domain.domain_id || "general";

    // 2. Reuse M7.2 Deep Research Evidence when research_run_id is provided
    const evidenceRefs: ExplanationPlan["evidence_references"] = [];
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
              summary: ev.exact_quote_or_paraphrase.slice(0, 180),
              provenance: `M7.2 (${ev.evidence_scope})`,
            });
          }
        }
      } catch {
        /* non-fatal */
      }
    }

    // 3. Build Audience Profile (Phase C)
    const audience = buildAudienceProfile({
      topic: req.topic.trim(),
      config: req.config,
      language: req.language ?? "en",
      durationSec: req.duration_sec ?? 75,
    });

    // 4. Build Topic Pedagogical Pack (Phases G, H, I) + Reuse M7.3 Scientific Reasoning (HARD GATE)
    const m73 = getSharedM73Engine({ db: this.db });
    const pack = buildTopicPedagogicalPack({
      topic: req.topic.trim(),
      domain,
      audience,
      m73,
    });
    const effectiveDomain = req.domain?.trim().toLowerCase() || pack.canonicalDomain || domain;

    // Validate core claims + any injected negative/adversarial claims via M7.3!
    const m73Validations: ExplanationPlan["scientific_validation_references"] = [];
    const allM73Payloads = [
      ...pack.m73VerificationPayloads,
      ...(req.injected_claims_for_validation ?? []).map((c) => ({
        claim: c.claim,
        domain: effectiveDomain,
        claim_type: c.claim_type ?? "MODEL_BASED",
        structured_input: c.structured_input,
      })),
    ];

    for (const p of allM73Payloads) {
      const rc = m73.validateClaim({
        claim: p.claim,
        domain: p.domain,
        claim_type: p.claim_type as any,
        assumptions: (p as any).assumptions ?? [],
        structured_input: p.structured_input as any,
        owner_id: ownerId,
        persist: false,
      });
      m73Validations.push({
        reasoning_case_id: rc.reasoning_case_id,
        claim: rc.original_claim,
        verdict: rc.verdict,
        downstream_action: rc.downstream_impact.action,
        counterexamples_count: rc.counterexamples.length,
      });
    }

    // Handle optional injected analogy (for negative testing / user custom analogy validation)
    const analogies: M74AnalogyItem[] = pack.analogies.map((a) => ({ ...a }));
    if (req.injected_analogy) {
      const inj = req.injected_analogy;
      const claimText = inj.claims_literal_mechanism
        ? `${inj.source_concept} literally is the exact physical mechanism of ${inj.target_concept}.`
        : `${inj.source_concept} is a bounded pedagogical analogy for ${inj.target_concept}.`;
      const rc = m73.validateClaim({
        claim: claimText,
        domain: effectiveDomain,
        claim_type: "ANALOGICAL",
        owner_id: ownerId,
        persist: false,
      });
      m73Validations.push({
        reasoning_case_id: rc.reasoning_case_id,
        claim: rc.original_claim,
        verdict: rc.verdict,
        downstream_action: rc.downstream_impact.action,
        counterexamples_count: rc.counterexamples.length,
      });
      analogies.push({
        analogy_id: `an-injected-${analogies.length + 1}`,
        category: "EVERYDAY",
        target_concept: inj.target_concept,
        familiar_source_concept: inj.source_concept,
        similarity_mapping: [{ source_feature: inj.source_concept, target_feature: inj.target_concept }],
        differences: inj.claims_literal_mechanism ? [] : ["Differs in underlying physical mechanism and mathematical formalism."],
        applicable_conditions: ["Illustrative introduction only"],
        known_failure_points: inj.claims_literal_mechanism ? [] : ["Breaks down beyond qualitative intuition."],
        misconceptions_it_may_create: ["Overextending analogy into literal mechanism."],
        scientific_validation: {
          status: rc.verdict === "INVALID" ? "INVALID_MISREPRESENTED_AS_MECHANISM" : "VALID_WITH_BOUNDARIES",
          m73_case_id: rc.reasoning_case_id,
          note: rc.verdict_rationale,
        },
        recommended_duration_sec: 10,
        visual_representation: "DIAGRAM",
        never_replaces_mechanism_notice: "Analogy never replaces the validated scientific mechanism.",
      });
    }

    // 5. Phase D — 10-Factor Concept Difficulty Analyzer
    const difficultyProfile = analyzeConceptDifficulty({
      topic: req.topic.trim(),
      domain: effectiveDomain,
      m71Plan,
      audience,
      misconceptionsCount: pack.misconceptions.length,
    });

    // 6. Phases E, F, J, K, O — Strategy, Equations & Progressive Segments
    const strat = selectExplanationStrategies({
      topic: req.topic.trim(),
      domain: effectiveDomain,
      audience,
      config: req.config,
    });
    const equations = adaptEquationsForAudience({
      equations: pack.equations,
      audience,
      mathDepth: req.config?.math_depth,
    });
    const learningObjectives = [
      `Accurately explain the core concept and mechanism of ${req.topic.trim()} for ${audience.audience_level.toLowerCase().replace(/_/g, " ")} viewers.`,
      `Distinguish verified mechanisms from analogies and prevent common misconceptions about ${req.topic.trim()}.`,
      `State the explicit assumptions and boundaries where the presented model of ${req.topic.trim()} stops applying.`,
    ];

    const draftSegments = buildProgressiveExplanationSegments({
      topic: req.topic.trim(),
      domain: effectiveDomain,
      audience,
      pack,
      equations,
      analogies: req.config?.analogy_preference === "NONE" ? [] : analogies,
      primaryStrategy: strat.primary_strategy,
      secondaryStrategies: strat.secondary_strategies,
      selectedLevels: strat.selected_progressive_levels,
      styles: strat.selected_styles,
      config: req.config,
      evidenceIds: evidenceRefs.map((e) => e.evidence_id),
      validationCaseIds: m73Validations.map((v) => v.reasoning_case_id),
    });

    const draftPacing = evaluateCognitiveLoadAndPacing({
      segments: draftSegments,
      targetDurationSec: audience.available_duration_sec,
      maxPrereqDepth: Math.max(1, m71Plan.prerequisite_graph.max_depth),
      pacingPreference: req.config?.pacing_preference,
    });

    const evalFn = (segs: typeof draftSegments, pac: typeof draftPacing) =>
      evaluateExplanationQuality({
        audience,
        learningObjectives,
        prerequisites: pack.prerequisites,
        segments: segs,
        examples: pack.examples,
        analogies: req.config?.analogy_preference === "NONE" ? [] : analogies,
        misconceptions: pack.misconceptions,
        equations,
        pacing: pac,
        uncertaintyNotes: pack.uncertaintyNotes,
        limitations: pack.limitations,
        m73Validations,
      });

    const draftQuality = evalFn(draftSegments, draftPacing);

    // 7. Phase N — Bounded Versioned Refinement Loop
    const refined = runBoundedExplanationRefinement({
      initialSegments: draftSegments,
      initialPacing: draftPacing,
      initialQuality: draftQuality,
      maxIterations: req.max_refinement_iterations ?? 2,
      targetDurationSec: audience.available_duration_sec,
      maxPrereqDepth: Math.max(1, m71Plan.prerequisite_graph.max_depth),
      evaluateWith: evalFn,
    });

    const m62Workflow = buildAndValidateM62ExplanationDag(explanationId, effectiveDomain);
    const canonicalSkills = [
      ...new Set([
        ...m71Plan.skill_integration.map((s) => s.skill_id),
        "educational-scriptwriter",
        "storyboard-architect",
        "scientific-accuracy-fact-checker",
      ]),
    ];

    const requiredDisclaimers = [
      ...pack.limitations.slice(0, 2),
      ...(audience.was_defaulted && audience.default_disclosure ? [audience.default_disclosure] : []),
      ...(analogies.length > 0 ? [analogies[0]!.never_replaces_mechanism_notice] : []),
    ];

    const nowIso = new Date().toISOString();
    const plan: ExplanationPlan = {
      schema_version: M74_SCHEMA_VERSION,
      explanation_id: explanationId,
      topic_id: m71Plan.plan_id,
      topic: req.topic.trim(),
      domain: effectiveDomain,
      audience_profile: audience,
      learning_objectives: learningObjectives,
      prerequisite_concepts: pack.prerequisites,
      core_concepts: pack.coreConcepts,
      concept_dependencies: pack.prerequisites.flatMap((pr) =>
        pr.required_for.map((target) => ({ from: pr.concept_id, to: target, relation: "REQUIRES" }))
      ),
      explanation_strategy: strat,
      difficulty_profile: difficultyProfile,
      narrative_structure: {
        m45_structure_id: strat.m45_narrative_alignment,
        hook_question: `What is actually happening inside ${req.topic.trim()} — and where do simplified explanations break down?`,
        arc_stages: refined.finalSegments.map((s) => `${s.explanation_level}: ${s.purpose}`),
        closing_synthesis: `Summary of ${req.topic.trim()} calibrated for ${audience.audience_level} with explicit scientific boundaries preserved.`,
      },
      examples: pack.examples,
      analogies: req.config?.analogy_preference === "NONE" ? [] : analogies,
      visual_recommendations: refined.finalSegments.map((s) => s.visual_representation),
      equations,
      misconceptions: pack.misconceptions,
      evidence_references: evidenceRefs,
      scientific_validation_references: m73Validations,
      uncertainty_notes: pack.uncertaintyNotes,
      limitations: pack.limitations,
      explanation_segments: refined.finalSegments,
      pacing_report: refined.finalPacing,
      assessment_checks: pack.misconceptions.map((mc, idx) => ({
        check_id: `chk-${idx + 1}`,
        concept_id: mc.concept_id,
        prompt: `Why is the statement "${mc.misconception_statement}" scientifically incomplete or wrong?`,
        target_misconception_or_objective: mc.misconception_id,
        expected_reasoning_key: mc.correct_explanation,
      })),
      quality_report: refined.finalQuality,
      refinement_history: refined.history,
      m4_m6_handoff: {
        m43_script_guidance: refined.finalSegments.map(
          (s) => `[${s.explanation_level} | ${s.estimated_duration}s] ${s.key_message}`
        ),
        m45_director_strategy: `${strat.primary_strategy} -> ${strat.m45_narrative_alignment} (${strat.selected_styles.join("+")})`,
        m67_recommended_template_family:
          effectiveDomain === "mathematics"
            ? "math_derivation_explainer"
            : effectiveDomain === "physics"
              ? "physics_simulation_explainer"
              : effectiveDomain === "chemistry"
                ? "chemistry_molecular_explainer"
                : effectiveDomain === "biology"
                  ? "biology_mechanism_explainer"
                  : "universal_scientific_explainer",
        canonical_skills_used: canonicalSkills,
        can_proceed_to_video: refined.finalQuality.scientific_accuracy_hard_gate_passed,
        required_on_screen_disclaimers: requiredDisclaimers,
      },
      m62_workflow: m62Workflow,
      persistence: {
        m64_artifact_id: null,
        m64_content_hash: null,
        m65_claim_ids: [],
        m68_trace_id: traceId,
      },
      version: refined.version,
      status: refined.finalQuality.overall_status,
      owner_id: ownerId,
      created_at: nowIso,
    };

    // 8. Persist to EXISTING M6.5, M6.4, M6.8 & SQLite history
    if (req.persist !== false) {
      let m64ArtifactId: string | null = null;
      let m64Hash: string | null = null;
      const m65ClaimIds: string[] = [];

      try {
        const srcId = "src-m74-explanation-engine";
        if (!this.m65.getSource(srcId)) {
          this.m65.registerSource({
            id: srcId,
            title: "M7.4 Adaptive Explanation Intelligence Engine (M7.1+M7.2+M7.3 Composed Plan)",
            author_or_org: "Universal Education AI (Local Runtime)",
            location_ref: "server/src/m74/explanationEngine.ts",
            source_type: "EDUCATIONAL_RESOURCE",
            relevant_location: `${effectiveDomain}/${audience.audience_level}`,
            reliability_assessment: "HIGH",
            consulted: true,
          });
        }
        const evStatus = plan.quality_report.scientific_accuracy_hard_gate_passed ? "PARTIALLY_VERIFIED" : "CONTRADICTED";
        const ev = this.m65.registerEvidence({
          source_id: srcId,
          source_location: `explanation:${explanationId}:v${plan.version}`,
          finding: `M7.4 ExplanationPlan (${audience.audience_level}/${audience.explanation_depth}, strategy=${strat.primary_strategy}, hard_gate=${plan.quality_report.scientific_accuracy_hard_gate_passed})`,
          evidence_type: "educational_synthesis",
          verification_status: evStatus,
          actor: ownerId,
        });
        const cl = this.m65.registerClaim({
          claim_text: `Adaptive explanation plan for ${plan.topic} (${audience.audience_level}/${audience.explanation_depth}) preserving core scientific truth`,
          canonical_concept: `${effectiveDomain}:${pack.key}`,
          claim_type: "fact",
          domain: effectiveDomain,
          source_references: [srcId],
          evidence_references: [ev.id],
          verification_status: evStatus,
          verification_method: "m74_quality_and_m73_hard_gate",
          limitations: plan.limitations,
          actor: ownerId,
        });
        m65ClaimIds.push(cl.id);
      } catch {
        /* non-fatal */
      }

      try {
        const art = this.m64.registerArtifact({
          job_id: req.job_id ?? explanationId,
          owner_id: ownerId,
          type: "RESEARCH_DOCUMENT",
          name: `m74_explanation_${explanationId}_v${plan.version}.json`,
          description: `M7.4 ExplanationPlan (${plan.topic}, ${audience.audience_level}/${audience.explanation_depth}, status=${plan.status})`,
          content: Buffer.from(JSON.stringify(plan, null, 2), "utf8"),
          declared_mime_type: "application/json",
          producer: "m74.adaptive_explanation_engine",
          metadata: {
            schema_version: "1.0",
            domain: effectiveDomain,
            topic: plan.topic.slice(0, 120),
            language: audience.language,
            attributes: {
              m74_schema_version: M74_SCHEMA_VERSION,
              explanation_id: explanationId,
              audience_level: audience.audience_level,
              explanation_depth: audience.explanation_depth,
              status: plan.status,
              version: plan.version,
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
          correlation_id: explanationId,
          job_id: req.job_id ?? explanationId,
          workflow_id: m62Workflow.workflow_id,
          node_id: "m74_quality_and_m73_gate",
          stage_name: `m74:${effectiveDomain}:${audience.audience_level}`,
          kind: "STAGE_EXECUTION",
          attempt: 1,
          queue_wait_ms: 0,
        });
        this.telemetry.finishSpan(sp.span_id, {
          status: plan.quality_report.scientific_accuracy_hard_gate_passed ? "SUCCEEDED" : "BLOCKED",
          error_message: plan.quality_report.blocking_issues[0] ?? null,
          execution_duration_ms: Date.now() - t0,
        });
      } catch {
        /* non-fatal */
      }

      plan.persistence = {
        m64_artifact_id: m64ArtifactId,
        m64_content_hash: m64Hash,
        m65_claim_ids: m65ClaimIds,
        m68_trace_id: traceId,
      };

      this.db
        .prepare(
          `INSERT OR REPLACE INTO m74_explanation_plans
           (explanation_id, topic_id, topic, domain, audience_level, explanation_depth, owner_id, idempotency_key, status, version, m64_artifact_id, plan_json, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          explanationId,
          plan.topic_id,
          plan.topic,
          plan.domain,
          audience.audience_level,
          audience.explanation_depth,
          ownerId,
          req.idempotency_key ?? null,
          plan.status,
          plan.version,
          m64ArtifactId,
          JSON.stringify(plan),
          nowIso
        );
    }

    return plan;
  }

  getExplanationPlanById(
    explanationId: string,
    user: AuthUser
  ): { found: boolean; allowed: boolean; plan?: ExplanationPlan } {
    const row = this.db
      .prepare(`SELECT owner_id, plan_json FROM m74_explanation_plans WHERE explanation_id = ? LIMIT 1`)
      .get(explanationId) as { owner_id: string; plan_json: string } | undefined;
    if (!row) return { found: false, allowed: false };
    if (user.role !== "admin" && row.owner_id !== user.id) return { found: true, allowed: false };
    return { found: true, allowed: true, plan: JSON.parse(row.plan_json) as ExplanationPlan };
  }

  listExplanationPlans(user: AuthUser, limit = 50): Array<{
    explanation_id: string;
    topic: string;
    domain: string;
    audience_level: string;
    explanation_depth: string;
    status: string;
    version: number;
    m64_artifact_id: string | null;
    owner_id: string;
    created_at: string;
  }> {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    return user.role === "admin"
      ? (this.db
          .prepare(
            `SELECT explanation_id, topic, domain, audience_level, explanation_depth, status, version, m64_artifact_id, owner_id, created_at
             FROM m74_explanation_plans ORDER BY created_at DESC LIMIT ?`
          )
          .all(safeLimit) as any[])
      : (this.db
          .prepare(
            `SELECT explanation_id, topic, domain, audience_level, explanation_depth, status, version, m64_artifact_id, owner_id, created_at
             FROM m74_explanation_plans WHERE owner_id = ? ORDER BY created_at DESC LIMIT ?`
          )
          .all(user.id, safeLimit) as any[]);
  }
}
