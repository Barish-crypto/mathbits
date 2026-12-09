/**
 * M7.4 Phases C & D — Audience & Knowledge Level Engine + 10-Factor Concept Difficulty Analyzer
 *
 * Non-negotiable honesty invariants:
 * - Never equate audience level with intelligence.
 * - Clearly mark when audience profile is defaulted.
 * - Distinguish deterministically computed features, rule-based estimates, and unknown info.
 * - Never fabricate empirical cognitive-load measurements.
 */

import type { TopicUnderstandingPlan } from "../m71/types.js";
import type {
  M74AudienceLevel,
  M74AudienceProfile,
  M74ConceptDifficultyFactor,
  M74CreateConfig,
  M74DifficultyProfile,
  M74ExplanationDepth,
  M74RepresentationType,
} from "./types.js";

const DEFAULT_DEPTH_BY_AUDIENCE: Record<M74AudienceLevel, M74ExplanationDepth> = {
  CHILD: "VERY_SIMPLE",
  BEGINNER: "SIMPLE",
  GENERAL_PUBLIC: "STANDARD",
  HIGH_SCHOOL: "STANDARD",
  UNIVERSITY: "DETAILED",
  PROFESSIONAL: "ADVANCED",
  RESEARCHER: "EXPERT_LEVEL",
  EXPERT: "EXPERT_LEVEL",
};

const AUDIENCE_SPECS: Record<
  M74AudienceLevel,
  {
    prior: string[];
    vocab: M74AudienceProfile["vocabulary_tier"];
    mathPrereq: string[];
    abstraction: M74AudienceProfile["abstraction_ceiling"];
    techDepth: M74AudienceProfile["technical_depth"];
  }
> = {
  CHILD: {
    prior: ["Everyday physical observations", "Basic counting & comparisons"],
    vocab: "EVERYDAY",
    mathPrereq: ["Arithmetic comparisons (more/less, equal)"],
    abstraction: "CONCRETE",
    techDepth: "LOW",
  },
  BEGINNER: {
    prior: ["Everyday intuition", "Basic arithmetic and graphs"],
    vocab: "EVERYDAY",
    mathPrereq: ["Ratios, basic algebra, reading 2D charts"],
    abstraction: "CONCRETE",
    techDepth: "LOW",
  },
  GENERAL_PUBLIC: {
    prior: ["General secondary literacy", "Everyday scientific concepts"],
    vocab: "FOUNDATIONAL_SCIENCE",
    mathPrereq: ["Algebraic relationships & basic percentages"],
    abstraction: "SEMI_ABSTRACT",
    techDepth: "MODERATE",
  },
  HIGH_SCHOOL: {
    prior: ["High-school algebra, geometry, basic physics/chemistry/biology"],
    vocab: "FOUNDATIONAL_SCIENCE",
    mathPrereq: ["Functions, trigonometry, introductory calculus/vectors"],
    abstraction: "SEMI_ABSTRACT",
    techDepth: "MODERATE",
  },
  UNIVERSITY: {
    prior: ["Undergraduate calculus, linear algebra, core disciplinary laws"],
    vocab: "ACADEMIC",
    mathPrereq: ["Multivariable calculus, differential equations, probability/linear algebra"],
    abstraction: "ABSTRACT",
    techDepth: "HIGH",
  },
  PROFESSIONAL: {
    prior: ["Applied engineering/scientific practice", "Quantitative modeling"],
    vocab: "ACADEMIC",
    mathPrereq: ["Applied mathematics, numerical stability, systems analysis"],
    abstraction: "ABSTRACT",
    techDepth: "HIGH",
  },
  RESEARCHER: {
    prior: ["Graduate mathematical & experimental formalism", "Primary literature conventions"],
    vocab: "SPECIALIST",
    mathPrereq: ["Formal proofs, statistical mechanics / tensor / functional analysis as applicable"],
    abstraction: "HIGHLY_FORMAL",
    techDepth: "RESEARCH",
  },
  EXPERT: {
    prior: ["Specialist domain mastery", "Edge-case & model-boundary rigor"],
    vocab: "SPECIALIST",
    mathPrereq: ["Full disciplinary formalism, asymptotics, boundary conditions"],
    abstraction: "HIGHLY_FORMAL",
    techDepth: "RESEARCH",
  },
};

function inferAudienceFromCustomDescription(desc: string): M74AudienceLevel | null {
  const t = desc.toLowerCase();
  if (/\b(child|kid|elementary|primary school|age\s*[6-9]|10-year)\b/.test(t)) return "CHILD";
  if (/\b(beginner|newcomer|no background|never studied|introductory)\b/.test(t)) return "BEGINNER";
  if (/\b(high\s*school|secondary|ap\s|grade\s*1[012]|teen)\b/.test(t)) return "HIGH_SCHOOL";
  if (/\b(university|undergraduate|college|bachelor|sophomore|junior)\b/.test(t)) return "UNIVERSITY";
  if (/\b(engineer|developer|practitioner|professional|industry)\b/.test(t)) return "PROFESSIONAL";
  if (/\b(researcher|phd|doctoral|grad\s*student|physicist|chemist)\b/.test(t)) return "RESEARCHER";
  if (/\b(expert|specialist|advanced\s*theorist)\b/.test(t)) return "EXPERT";
  if (/\b(general\s*public|curious\s*adult|documentary)\b/.test(t)) return "GENERAL_PUBLIC";
  return null;
}

export function buildAudienceProfile(opts: {
  topic: string;
  config?: M74CreateConfig;
  language?: string;
  durationSec?: number;
}): M74AudienceProfile {
  const cfg = opts.config ?? {};
  const inferred = cfg.custom_audience_description
    ? inferAudienceFromCustomDescription(cfg.custom_audience_description)
    : null;
  const wasDefaulted = !cfg.audience_level && !inferred;
  const level: M74AudienceLevel = cfg.audience_level ?? inferred ?? "GENERAL_PUBLIC";
  const depth: M74ExplanationDepth = cfg.explanation_depth ?? DEFAULT_DEPTH_BY_AUDIENCE[level];
  const spec = AUDIENCE_SPECS[level];

  const duration = Math.max(30, Math.min(opts.durationSec ?? 75, 600));
  return {
    audience_level: level,
    explanation_depth: depth,
    custom_description: cfg.custom_audience_description?.trim() || null,
    was_defaulted: wasDefaulted,
    default_disclosure: wasDefaulted
      ? "Target audience was not specified; defaulted to GENERAL_PUBLIC / STANDARD depth. You can adapt audience level and depth without altering scientific truth."
      : null,
    prior_knowledge_assumed: [...spec.prior],
    vocabulary_tier: spec.vocab,
    mathematical_prerequisites: [...spec.mathPrereq],
    abstraction_ceiling: spec.abstraction,
    technical_depth: spec.techDepth,
    desired_learning_outcome: `Build an accurate, ${depth.toLowerCase().replace(/_/g, " ")} mental model of ${opts.topic} appropriate for ${level.toLowerCase().replace(/_/g, " ")} viewers while preserving scientific truth and model boundaries.`,
    language: opts.language ?? "en",
    available_duration_sec: duration,
    respect_note:
      "Audience level calibrates prior vocabulary and mathematical prerequisites, NEVER viewer intelligence. Underlying scientific truth is preserved across all levels.",
  };
}

/**
 * Phase D — 10-Factor Concept Difficulty Analyzer
 * Uses deterministic graph/M7.1 structural signals + transparent rule-based estimates.
 */
export function analyzeConceptDifficulty(opts: {
  topic: string;
  domain: string;
  m71Plan: TopicUnderstandingPlan;
  audience: M74AudienceProfile;
  misconceptionsCount: number;
}): M74DifficultyProfile {
  const t = opts.topic.toLowerCase();
  const conceptCount = Math.max(1, opts.m71Plan.concept_decomposition.concepts.length);
  const prereqCount = opts.m71Plan.prerequisite_graph.edges.length;
  const maxDepth = Math.max(1, opts.m71Plan.prerequisite_graph.max_depth);

  const clamp = (x: number) => Number(Math.max(0, Math.min(1, x)).toFixed(3));

  const highMathTopic = /fourier|relativity|orbital|quantum|entropy|backprop|gradient|integral|differential|faraday|maxwell/i.test(t);
  const spatialTopic = /relativity|spacetime|orbital|molecule|vsepr|magnetic|flux|induction|geometry|3d|wave|projectile/i.test(t);
  const temporalTopic = /evolution|selection|photosynthesis|calvin|induction|backprop|sort|entropy|dynamic|oscillat/i.test(t);
  const counterintuitiveTopic = /entropy|relativity|quantum|orbital|evolution|lenz|gibbs|faraday|gravity/i.test(t);

  const factors: M74ConceptDifficultyFactor[] = [
    {
      factor: "ABSTRACTION",
      estimate_0_to_1: clamp(
        opts.m71Plan.complexity_analysis.abstraction_level === "HIGHLY_FORMAL"
          ? 0.9
          : opts.m71Plan.complexity_analysis.abstraction_level === "ABSTRACT"
            ? 0.75
            : opts.m71Plan.complexity_analysis.abstraction_level === "SEMI_ABSTRACT"
              ? 0.5
              : 0.3
      ),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: `Derived from M7.1 abstraction level (${opts.m71Plan.complexity_analysis.abstraction_level}).`,
    },
    {
      factor: "PREREQUISITE_DEPTH",
      estimate_0_to_1: clamp(maxDepth / 5),
      provenance: "DETERMINISTIC_COMPUTED",
      rationale: `Deterministic M7.1 prerequisite DAG depth=${maxDepth}, edges=${prereqCount}.`,
    },
    {
      factor: "MATHEMATICAL_DEMAND",
      estimate_0_to_1: clamp(highMathTopic ? 0.82 : opts.domain === "mathematics" || opts.domain === "physics" ? 0.65 : 0.35),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: highMathTopic
        ? "Topic involves formal calculus, linear algebra, statistical mechanics, or wavefunctions."
        : `Domain baseline estimate for ${opts.domain}.`,
    },
    {
      factor: "VOCABULARY_COMPLEXITY",
      estimate_0_to_1: clamp(0.3 + Math.min(0.6, conceptCount * 0.08)),
      provenance: "DETERMINISTIC_COMPUTED",
      rationale: `Computed from ${conceptCount} decomposed domain concepts.`,
    },
    {
      factor: "CONCEPTUAL_NOVELTY",
      estimate_0_to_1: clamp(counterintuitiveTopic ? 0.78 : 0.45),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: "Rule-based estimate of departure from everyday sensory intuition.",
    },
    {
      factor: "INTERACTING_VARIABLES",
      estimate_0_to_1: clamp(0.25 + Math.min(0.65, (conceptCount + prereqCount) * 0.06)),
      provenance: "DETERMINISTIC_COMPUTED",
      rationale: `Computed from concept graph connectivity (${conceptCount} concepts, ${prereqCount} dependency edges).`,
    },
    {
      factor: "SPATIAL_REASONING",
      estimate_0_to_1: clamp(spatialTopic ? 0.78 : 0.3),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: spatialTopic ? "Requires 2D/3D geometry, vector fields, or orbital spatial visualization." : "Primarily symbolic/sequential.",
    },
    {
      factor: "TEMPORAL_REASONING",
      estimate_0_to_1: clamp(temporalTopic ? 0.72 : 0.32),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: temporalTopic ? "Involves multi-stage processes, feedback, or time-evolving states." : "Primarily static structural relations.",
    },
    {
      factor: "COUNTERINTUITIVE_BEHAVIOR",
      estimate_0_to_1: clamp(counterintuitiveTopic ? 0.85 : 0.35),
      provenance: "RULE_BASED_ESTIMATE",
      rationale: counterintuitiveTopic ? "Known to contradict naive everyday heuristics if assumptions are unstated." : "Aligns reasonably with concrete intuition.",
    },
    {
      factor: "MISCONCEPTION_RISK",
      estimate_0_to_1: clamp(0.25 + Math.min(0.65, opts.misconceptionsCount * 0.2)),
      provenance: "DETERMINISTIC_COMPUTED",
      rationale: `Computed from ${opts.misconceptionsCount} tracked domain misconception(s).`,
    },
  ];

  const composite = clamp(factors.reduce((acc, f) => acc + f.estimate_0_to_1, 0) / factors.length);
  const overallBand: M74DifficultyProfile["overall_band"] =
    composite >= 0.75 ? "VERY_HIGH" : composite >= 0.58 ? "HIGH" : composite >= 0.38 ? "MODERATE" : "LOW";

  const mainSources = factors
    .filter((f) => f.estimate_0_to_1 >= 0.65)
    .sort((a, b) => b.estimate_0_to_1 - a.estimate_0_to_1)
    .map((f) => `${f.factor}: ${f.rationale}`);

  const prereqGaps: string[] = [];
  if (
    highMathTopic &&
    (opts.audience.audience_level === "CHILD" ||
      opts.audience.audience_level === "BEGINNER" ||
      opts.audience.audience_level === "GENERAL_PUBLIC")
  ) {
    prereqGaps.push(
      `Audience (${opts.audience.audience_level}) likely lacks formal calculus/tensor prerequisites; introduce intuition and visual mechanism before any symbolic form.`
    );
  }
  if (maxDepth >= 3 && opts.audience.available_duration_sec < 60) {
    prereqGaps.push(
      `Prerequisite depth (${maxDepth}) is tight for a ${opts.audience.available_duration_sec}s video; focus on core prerequisite bridge.`
    );
  }

  const suggestedSeq = opts.m71Plan.prerequisite_graph.topological_order.length
    ? [...opts.m71Plan.prerequisite_graph.topological_order]
    : opts.m71Plan.concept_decomposition.concepts.map((c) => c.canonical_name);

  const reps: M74RepresentationType[] = ["DIAGRAM"];
  if (spatialTopic) reps.push("ANIMATION_2D");
  if (highMathTopic && opts.audience.technical_depth !== "LOW") reps.push("MATHEMATICAL_EQUATION", "GRAPH");
  if (opts.domain === "chemistry") reps.push("MOLECULAR_VISUALIZATION");
  if (opts.domain === "physics") reps.push("PHYSICAL_SIMULATION");
  if (opts.domain === "computer_science") reps.push("ALGORITHM_VISUALIZATION");

  return {
    overall_band: overallBand,
    composite_estimate_0_to_1: composite,
    provenance_disclaimer:
      "Structural difficulty indicators combine deterministic graph metrics with rule-based pedagogical estimates — NOT measured human cognitive load or learner comprehension.",
    factors,
    main_difficulty_sources: mainSources.length ? mainSources : ["Balanced conceptual complexity across factors."],
    prerequisite_gaps_for_audience: prereqGaps,
    suggested_explanation_sequence: suggestedSeq,
    recommended_representations: [...new Set(reps)],
  };
}
