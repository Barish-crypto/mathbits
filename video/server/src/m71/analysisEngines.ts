/**
 * M7.1 Phases G, H & I — Complexity Analysis, Misconception & Knowledge Gap Engine,
 * and Honest M4.2/M4.4 Visual Representation Recommender.
 */

import { domainCapabilityMatrix } from "../domains/registry.js";
import type {
  ComplexityAnalysis,
  ComplexityFactorScore,
  ConceptDecompositionResult,
  DomainClassificationResult,
  KnowledgeGapRecord,
  M71AbstractionLevel,
  M71CapabilityStatus,
  M71ComplexityCategory,
  MisconceptionRecord,
  PrerequisiteGraph,
  RepresentationRecommendation,
} from "./types.js";

// ── Phase G: Transparent 9-Factor Complexity & Abstraction Analysis ────────

const ABSTRACTION_SCORE: Record<M71AbstractionLevel, number> = {
  CONCRETE: 0.2,
  SEMI_ABSTRACT: 0.45,
  ABSTRACT: 0.75,
  HIGHLY_FORMAL: 0.95,
  UNKNOWN: 0.5,
};

export function analyzeTopicComplexity(input: {
  topic: string;
  domains: DomainClassificationResult;
  decomposition: ConceptDecompositionResult;
  prereqGraph: PrerequisiteGraph;
}): ComplexityAnalysis {
  const { domains, decomposition, prereqGraph } = input;
  const conceptCount = decomposition.concepts.length;
  const depCount = prereqGraph.edges.length;
  const mathPrereqCount = decomposition.concepts.filter(
    (c) => c.domain === "mathematics" || c.requires_formal_derivation
  ).length;
  const domainBreadth = 1 + domains.supporting_domains.length;
  const causalCount = decomposition.relationships.filter((r) =>
    ["CAUSES", "PRODUCES", "TRANSFORMS_INTO", "GOVERNED_BY"].includes(r.relation_type)
  ).length;

  // Determine dominant abstraction level
  const absValues = decomposition.concepts.map((c) => c.abstraction_level);
  let abstractionLevel: M71AbstractionLevel = "SEMI_ABSTRACT";
  if (absValues.includes("HIGHLY_FORMAL")) abstractionLevel = "HIGHLY_FORMAL";
  else if (absValues.includes("ABSTRACT")) abstractionLevel = "ABSTRACT";
  else if (absValues.every((a) => a === "UNKNOWN")) abstractionLevel = "UNKNOWN";
  else if (absValues.every((a) => a === "CONCRETE")) abstractionLevel = "CONCRETE";

  const lower = input.topic.toLowerCase();
  const dynamicBehavior = /dynamics|induction|oscillat|wave|backprop|reaction|cycle|curvature|conversion|reconstruction|flow/i.test(lower);
  const simulationNeed = /simulation|relativity|curvature|induction|orbital|wave|fourier|backprop|photosynthesis/i.test(lower);
  const unresearchedRatio =
    conceptCount === 0
      ? 1
      : decomposition.concepts.filter((c) =>
          c.evidence_references.every((e) => e.status === "UNRESEARCHED_REQUIRES_M72")
        ).length / conceptCount;

  const factors: ComplexityFactorScore[] = [
    {
      factor_id: "core_concept_count",
      label: "Core concept count",
      raw_value: conceptCount,
      normalized_0_to_1: Math.min(1, conceptCount / 6),
      weight: 0.14,
      epistemic_category: "MEASURED_FACT",
      explanation: `Decomposed into ${conceptCount} structured concept(s).`,
    },
    {
      factor_id: "dependency_count",
      label: "Prerequisite dependency edges",
      raw_value: depCount,
      normalized_0_to_1: Math.min(1, depCount / 6),
      weight: 0.12,
      epistemic_category: "MEASURED_FACT",
      explanation: `${depCount} prerequisite edge(s) with max depth ${prereqGraph.max_depth}.`,
    },
    {
      factor_id: "mathematical_prerequisites",
      label: "Mathematical & formal-derivation load",
      raw_value: mathPrereqCount,
      normalized_0_to_1: Math.min(1, mathPrereqCount / 3),
      weight: 0.15,
      epistemic_category: "DETERMINISTIC_STRUCTURAL_ESTIMATE",
      explanation: `${mathPrereqCount} concept(s) require mathematical background or formal derivation.`,
    },
    {
      factor_id: "domain_breadth",
      label: "Domain breadth",
      raw_value: domainBreadth,
      normalized_0_to_1: Math.min(1, domainBreadth / 4),
      weight: 0.12,
      epistemic_category: "MEASURED_FACT",
      explanation: `Spans ${domainBreadth} domain(s) (${domains.is_interdisciplinary ? "interdisciplinary" : "focused"}).`,
    },
    {
      factor_id: "abstraction_level",
      label: "Abstraction level",
      raw_value: abstractionLevel,
      normalized_0_to_1: ABSTRACTION_SCORE[abstractionLevel],
      weight: 0.15,
      epistemic_category: "DETERMINISTIC_STRUCTURAL_ESTIMATE",
      explanation: `Dominant abstraction level assessed as ${abstractionLevel}.`,
    },
    {
      factor_id: "causal_relationship_count",
      label: "Causal & governing relationships",
      raw_value: causalCount,
      normalized_0_to_1: Math.min(1, causalCount / 4),
      weight: 0.08,
      epistemic_category: "MEASURED_FACT",
      explanation: `${causalCount} causal/transformational/governing relationship edge(s).`,
    },
    {
      factor_id: "dynamic_behavior",
      label: "Dynamic / time-evolving behavior",
      raw_value: dynamicBehavior ? "YES" : "NO",
      normalized_0_to_1: dynamicBehavior ? 0.8 : 0.25,
      weight: 0.08,
      epistemic_category: "DETERMINISTIC_STRUCTURAL_ESTIMATE",
      explanation: dynamicBehavior
        ? "Topic exhibits time-evolving or state-transitioning behavior."
        : "Topic is primarily static or structural.",
    },
    {
      factor_id: "simulation_need",
      label: "Need for visual simulation",
      raw_value: simulationNeed ? "HIGH" : "LOW",
      normalized_0_to_1: simulationNeed ? 0.8 : 0.2,
      weight: 0.08,
      epistemic_category: "DETERMINISTIC_STRUCTURAL_ESTIMATE",
      explanation: simulationNeed
        ? "Benefits significantly from dynamic 2D/3D visual simulation."
        : "Static diagrams or structured text may suffice.",
    },
    {
      factor_id: "evidence_uncertainty",
      label: "Pre-research evidence uncertainty",
      raw_value: Math.round(unresearchedRatio * 100) + "%",
      normalized_0_to_1: unresearchedRatio,
      weight: 0.08,
      epistemic_category: unresearchedRatio > 0.5 ? "UNKNOWN" : "MEASURED_FACT",
      explanation:
        unresearchedRatio > 0
          ? `${Math.round(unresearchedRatio * 100)}% of decomposed concepts await M7.2 sourced evidence.`
          : "All core concepts have local verified M4.2 model bindings.",
    },
  ];

  const composite =
    Math.round(
      factors.reduce((sum, f) => sum + f.normalized_0_to_1 * f.weight, 0) * 1000
    ) / 1000;

  let category: M71ComplexityCategory;
  if (abstractionLevel === "UNKNOWN" && domains.classification_uncertain) {
    category = "UNKNOWN";
  } else if (composite < 0.25) {
    category = "VERY_LOW";
  } else if (composite < 0.42) {
    category = "LOW";
  } else if (composite < 0.62) {
    category = "MEDIUM";
  } else if (composite < 0.78) {
    category = "HIGH";
  } else {
    category = "VERY_HIGH";
  }

  return {
    category,
    abstraction_level: abstractionLevel,
    composite_structural_score: composite,
    factors,
    measured_facts: factors
      .filter((f) => f.epistemic_category === "MEASURED_FACT")
      .map((f) => `${f.label}: ${f.raw_value}`),
    deterministic_structural_estimates: factors
      .filter((f) => f.epistemic_category === "DETERMINISTIC_STRUCTURAL_ESTIMATE")
      .map((f) => `${f.label}: ${f.raw_value} (${f.explanation})`),
    model_generated_judgments: [],
    unknown_information: [
      ...(unresearchedRatio > 0
        ? ["Primary academic citations and quantitative parameter bounds are not yet researched (deferred to M7.2)."]
        : []),
      ...(domains.classification_uncertain ? domains.uncertainty_reasons : []),
    ],
  };
}

// ── Phase H: Misconceptions & Knowledge Gap Engine ─────────────────────────

export function analyzeMisconceptionsAndGaps(input: {
  topic: string;
  domains: DomainClassificationResult;
  decomposition: ConceptDecompositionResult;
  prereqGraph: PrerequisiteGraph;
}): {
  misconceptions: MisconceptionRecord[];
  knowledgeGaps: KnowledgeGapRecord[];
} {
  const { domains, decomposition, prereqGraph } = input;
  const misconceptions: MisconceptionRecord[] = [];
  const knowledgeGaps: KnowledgeGapRecord[] = [];
  let mcIdx = 1;
  let gapIdx = 1;

  for (const c of decomposition.concepts) {
    for (const m of c.misconceptions) {
      misconceptions.push({
        misconception_id: `mc-${mcIdx++}`,
        concept_id: c.concept_id,
        description: m,
        incorrect_interpretation: m,
        correct_interpretation: c.definition,
        why_confusion_occurs:
          c.abstraction_level === "HIGHLY_FORMAL" || c.abstraction_level === "ABSTRACT"
            ? "Over-reliance on everyday physical metaphors or simplified analogies for abstract/mathematical models."
            : "Conflation of distinct mechanism stages or terminological overlap.",
        evidence_basis: {
          status: c.evidence_references.some((e) => e.status === "LOCAL_M42_MODEL")
            ? "DOCUMENTED_PEDAGOGICAL_PATTERN"
            : "REQUIRES_M72_VERIFICATION",
          note: "Flagged for pedagogical clarity; requires source-backed verification during M7.2 research before claiming empirical prevalence.",
        },
        severity:
          c.validation_requirements.length > 0 && /second law|origin|gibbs|rubber|chain_rule/i.test(m)
            ? "CRITICAL_SCIENTIFIC"
            : "MEDIUM",
        recommended_explanation: `Explicitly contrast the misconception against the validated mechanism of ${c.canonical_name} using concrete examples and non-examples.`,
      });
    }

    // Distinguish UNRESEARCHED_INFORMATION vs GENUINE_KNOWLEDGE_GAP
    // Even if a local M4.2 model exists, unresearched primary/textbook citations must still be flagged for M7.2.
    const unresearched =
      c.evidence_references.length === 0 ||
      c.evidence_references.some((e) => e.status === "UNRESEARCHED_REQUIRES_M72");
    if (unresearched) {
      knowledgeGaps.push({
        gap_id: `gap-${gapIdx++}`,
        kind: "MISSING_EVIDENCE",
        classification: "UNRESEARCHED_INFORMATION",
        description: `Concept '${c.canonical_name}' has not yet undergone M7.2 primary/textbook source retrieval.`,
        affected_concepts: [c.concept_id],
        blocking_for_production: domains.primary_domain.capability_status === "UNSUPPORTED",
        recommended_resolution: "Execute M7.2 sourced research and attach verified citations in M6.5.",
      });
    }

    if (c.requires_formal_derivation && c.notation.length === 0) {
      knowledgeGaps.push({
        gap_id: `gap-${gapIdx++}`,
        kind: "MISSING_EQUATION",
        classification: "GENUINE_KNOWLEDGE_GAP",
        description: `Formal derivation required for '${c.canonical_name}', but symbolic equations/notation are missing.`,
        affected_concepts: [c.concept_id],
        blocking_for_production: true,
        recommended_resolution: "Supply verified mathematical equations and boundary conditions before script/animation.",
      });
    }
  }

  for (const mp of prereqGraph.missing_prerequisites) {
    knowledgeGaps.push({
      gap_id: `gap-${gapIdx++}`,
      kind: "MISSING_PREREQUISITE",
      classification: "GENUINE_KNOWLEDGE_GAP",
      description: `Missing prerequisite '${mp.missing_prerequisite_name}' required by '${mp.concept_id}'.`,
      affected_concepts: [mp.concept_id],
      blocking_for_production: false,
      recommended_resolution: "Add prerequisite definition or scope learner assumed knowledge.",
    });
  }

  if (prereqGraph.has_cycle) {
    knowledgeGaps.push({
      gap_id: `gap-${gapIdx++}`,
      kind: "UNSUPPORTED_ASSUMPTION",
      classification: "GENUINE_KNOWLEDGE_GAP",
      description: `Circular prerequisite dependency detected: ${prereqGraph.detected_cycles.map((c) => c.join(" -> ")).join("; ")}`,
      affected_concepts: prereqGraph.detected_cycles.flat(),
      blocking_for_production: true,
      recommended_resolution: "Break circular dependency by identifying the foundational axiom or observational definition.",
    });
  }

  if (domains.classification_uncertain) {
    knowledgeGaps.push({
      gap_id: `gap-${gapIdx++}`,
      kind: "UNCERTAIN_TERMINOLOGY",
      classification: "GENUINE_KNOWLEDGE_GAP",
      description: domains.uncertainty_reasons.join(" "),
      affected_concepts: decomposition.concepts.map((c) => c.concept_id),
      blocking_for_production: domains.primary_domain.domain_id === "general_knowledge",
      recommended_resolution: "Clarify domain context or target discipline with the user before rendering.",
    });
  }

  if (domains.is_interdisciplinary && decomposition.concepts.length >= 2) {
    knowledgeGaps.push({
      gap_id: `gap-${gapIdx++}`,
      kind: "MISSING_MODEL_ASSUMPTIONS",
      classification: "UNRESEARCHED_INFORMATION",
      description:
        "Interdisciplinary topic requires explicit boundary-condition mapping between constituent domains (avoiding false equivalence of shared terms).",
      affected_concepts: decomposition.concepts.map((c) => c.concept_id),
      blocking_for_production: false,
      recommended_resolution: "Document exact mathematical/physical bridge assumptions in M7.2 research.",
    });
  }

  return { misconceptions, knowledgeGaps };
}

// ── Phase I: Honest M4.2/M4.4 Visual Representation Recommender ────────────

export function recommendVisualRepresentations(input: {
  domains: DomainClassificationResult;
  decomposition: ConceptDecompositionResult;
}): RepresentationRecommendation[] {
  const { domains, decomposition } = input;
  const primaryId = domains.primary_domain.domain_id;
  const m42DomainId = domains.primary_domain.m42_domain_id;
  const m42Matrix = domainCapabilityMatrix();
  const m42Entry = m42DomainId ? m42Matrix.find((d) => d.domainId === m42DomainId) : undefined;
  const capFor = (domainId: string): M71CapabilityStatus => {
    const cap = m42Matrix.find((d) => d.domainId === domainId)?.capability;
    if (cap === "IMPLEMENTED") return "IMPLEMENTED";
    if (cap === "PARTIAL") return "PARTIAL";
    if (cap === "EXPERIMENTAL") return "EXPERIMENTAL";
    return "UNSUPPORTED";
  };
  const m42Implemented = m42Entry?.capability === "IMPLEMENTED";
  const m42HasAnySupport = Boolean(m42Entry && m42Entry.capability !== "UNSUPPORTED");
  const allConceptIds = decomposition.concepts.map((c) => c.concept_id);

  const recs: RepresentationRecommendation[] = [];

  // Text explanation: IMPLEMENTED for supported M4 domains, PARTIAL (script-only, no visual plugin) for UNSUPPORTED domains
  recs.push({
    representation_type: "TEXT_EXPLANATION",
    concepts_represented: allConceptIds,
    educational_purpose: "Structured narrative scaffolding with explicit epistemic labels (fact vs. analogy vs. model).",
    required_input_data: ["verified_script_beats", "learning_objectives"],
    capability_requirement: "M4.3 Educational Scriptwriter & Subtitle Engine",
    complexity: "LOW",
    scientific_constraints: ["Label analogies explicitly; never present unverified hypotheses as established facts."],
    support_status: m42HasAnySupport ? "IMPLEMENTED" : "PARTIAL",
    m4_renderer_note: m42HasAnySupport
      ? "Supported natively across M4.3 narration + subtitle pipeline."
      : "Script text only; this domain has no verified M4.2/M4.4 visual plugin.",
  });

  // Mathematical equations when notation/derivation exists
  const mathConcepts = decomposition.concepts.filter((c) => c.notation.length > 0 || c.requires_formal_derivation);
  if (mathConcepts.length > 0) {
    recs.push({
      representation_type: "MATHEMATICAL_EQUATIONS",
      concepts_represented: mathConcepts.map((c) => c.concept_id),
      educational_purpose: "Display exact symbolic relationships, units, and formal identities alongside visual dynamics.",
      required_input_data: ["symbolic_formulas", "variable_definitions"],
      capability_requirement: "M4.2/M4.4 2D Equation Overlay Renderer",
      complexity: "MEDIUM",
      scientific_constraints: ["Verify every symbol, sign, and unit against domain rules."],
      support_status: m42Implemented ? "IMPLEMENTED" : "PARTIAL",
      m4_renderer_note: m42Implemented
        ? "Supported in M4.2/M4.4 canvas overlays for implemented STEM domains."
        : "Formula text overlay available, but automated domain equation solver is NOT implemented for this domain.",
    });
  }

  // Domain-specific visual representations strictly grounded in real M4.2 & M4.4 capabilities
  if (primaryId === "mathematics" || domains.supporting_domains.some((d) => d.domain_id === "mathematics")) {
    const mathCap = capFor("mathematics");
    recs.push({
      representation_type: "GRAPHS",
      concepts_represented: allConceptIds,
      educational_purpose: "Plot harmonic superposition, convergence, loss curves, or coordinate trajectories quantitatively.",
      required_input_data: ["sampled_function_points", "axis_bounds"],
      capability_requirement: "M4.2 Mathematics Coordinate Plane & Curve Renderer",
      complexity: "MEDIUM",
      scientific_constraints: ["Use deterministic mathematical sampling; avoid distorted axes."],
      support_status: mathCap,
      m4_renderer_note: `M4.2 mathematicsPlugin live status: ${mathCap} (deterministic 2D plots/curves implemented for supported math concepts).`,
    });
  }

  if (primaryId === "physics" || domains.supporting_domains.some((d) => d.domain_id === "physics")) {
    const physCap = capFor("physics");
    recs.push({
      representation_type: "SCENE_3D",
      concepts_represented: allConceptIds,
      educational_purpose: "Visualize spatial fields, geodesics, or 3D physical configurations.",
      required_input_data: ["mesh_geometry", "camera_track", "physical_state_timeline"],
      capability_requirement: "M4.4 Headless 3D Software Renderer (CPU-safe)",
      complexity: "HIGH",
      scientific_constraints: ["Explicitly label schematic 3D teaching analogies (e.g., spacetime embedding grids)."],
      support_status: physCap,
      m4_renderer_note: `M4.2/M4.4 physics 3D live status: ${physCap} (headless CPU software rasterizer; no GPU required).`,
    });
    recs.push({
      representation_type: "PHYSICAL_SIMULATION",
      concepts_represented: allConceptIds,
      educational_purpose: "Animate time-evolving physical states governed by deterministic equations.",
      required_input_data: ["initial_conditions", "time_steps", "governing_equations"],
      capability_requirement: "M4.2 Physics Model Engine",
      complexity: "HIGH",
      scientific_constraints: ["Preserve SI units and conservation laws."],
      support_status: physCap,
      m4_renderer_note: `M4.2 physicsPlugin live status: ${physCap}.`,
    });
  }

  if (primaryId === "chemistry") {
    const chemCap = capFor("chemistry");
    recs.push({
      representation_type: "CHEMICAL_STRUCTURES",
      concepts_represented: allConceptIds,
      educational_purpose: "Illustrate atomic orbitals, electron sharing, bond geometry, and molecular symmetry.",
      required_input_data: ["molecular_geometry", "orbital_phases"],
      capability_requirement: "M4.2 Chemistry Plugin & M4.4 2D/3D Renderer",
      complexity: "HIGH",
      scientific_constraints: ["Distinguish probability density isosurfaces from classical trajectories."],
      support_status: chemCap,
      m4_renderer_note: `M4.2 chemistryPlugin live status: ${chemCap} (H2O VSEPR, Bohr atom, chemical bonding).`,
    });
  }

  if (primaryId === "biology" || domains.supporting_domains.some((d) => d.domain_id === "biology")) {
    const bioCap = capFor("biology");
    recs.push({
      representation_type: "BIOLOGICAL_PROCESSES",
      concepts_represented: allConceptIds,
      educational_purpose: "Trace staged biochemical/cellular pathways (e.g., light-dependent reactions → Calvin cycle).",
      required_input_data: ["process_stages", "molecular_inputs_outputs", "compartment_labels"],
      capability_requirement: "M4.2 Biology Plugin & M4.4 Motion Engine",
      complexity: "MEDIUM",
      scientific_constraints: ["Verify stoichiometric balance and label schematic cellular scale."],
      support_status: bioCap,
      m4_renderer_note: `M4.2 biologyPlugin live status: ${bioCap} (photosynthesis, DNA replication, cell structure, protein synthesis).`,
    });
  }

  if (primaryId === "computer_science" || primaryId === "artificial_intelligence") {
    const csCap = capFor("computer_science");
    recs.push({
      representation_type: "NETWORK_GRAPH",
      concepts_represented: allConceptIds,
      educational_purpose: "Visualize layered neural activations, forward flow, and backward gradient propagation.",
      required_input_data: ["nodes", "weighted_edges", "gradient_magnitudes"],
      capability_requirement: "M4.2 Computer Science Plugin & M4.4 Animation Engine",
      complexity: "MEDIUM",
      scientific_constraints: ["Keep forward activations and backward gradients visually distinct."],
      support_status: csCap,
      m4_renderer_note: `M4.2 computerSciencePlugin live status: ${csCap} (neural_learning / neural_forward).`,
    });
    recs.push({
      representation_type: "ALGORITHM_ANIMATION",
      concepts_represented: allConceptIds,
      educational_purpose: "Step through deterministic execution states synchronously with narration.",
      required_input_data: ["step_trace", "state_snapshots"],
      capability_requirement: "M4.2 Algorithms/CS State Timeline Engine",
      complexity: "MEDIUM",
      scientific_constraints: ["Every rendered frame must match actual deterministic step state."],
      support_status: csCap,
      m4_renderer_note: `M4.2 state-timeline engine live status: ${csCap}.`,
    });
  }

  if (primaryId === "geography" || primaryId === "earth_science") {
    recs.push({
      representation_type: "GEOGRAPHIC_MAP",
      concepts_represented: allConceptIds,
      educational_purpose: "Show spatial geographic or tectonic distributions.",
      required_input_data: ["geojson_layers", "projection_spec"],
      capability_requirement: "Cartographic Map Renderer",
      complexity: "MEDIUM",
      scientific_constraints: ["Disclose map projection distortions."],
      support_status: "UNSUPPORTED",
      m4_renderer_note: "Honest status: M4 does NOT implement a geographic map renderer.",
    });
  }

  if (primaryId === "history") {
    recs.push({
      representation_type: "TIMELINE",
      concepts_represented: allConceptIds,
      educational_purpose: "Sequence historical events with causal annotations.",
      required_input_data: ["dated_events", "primary_sources"],
      capability_requirement: "Historical Timeline Renderer",
      complexity: "LOW",
      scientific_constraints: ["Cite primary historical sources for dates and causal links."],
      support_status: "UNSUPPORTED",
      m4_renderer_note: "Honest status: M4 does NOT implement a verified history domain plugin.",
    });
  }

  // Always offer honest status for interactive visualization (product is video creation, not LMS)
  if (domains.is_interdisciplinary || primaryId === "interdisciplinary") {
    recs.push({
      representation_type: "COMPARATIVE_VISUALIZATION",
      concepts_represented: allConceptIds,
      educational_purpose: "Side-by-side comparison contrasting distinct cross-domain formalisms (e.g. Shannon bits vs Boltzmann J/K).",
      required_input_data: ["domain_a_panel", "domain_b_panel", "mapping_constraints"],
      capability_requirement: "M4.4 2D Split-Panel Diagram Engine",
      complexity: "HIGH",
      scientific_constraints: ["Never conflate distinct units or definitions across domains."],
      support_status: "PARTIAL",
      m4_renderer_note: "2D split-panel diagrams are available in M4.4, but automated cross-domain scientific verification requires M7.2.",
    });
  }

  // Deduplicate by representation_type
  const seen = new Set<string>();
  return recs.filter((r) => {
    if (seen.has(r.representation_type)) return false;
    seen.add(r.representation_type);
    return true;
  });
}

export function deriveOverallM4Capability(
  domains: DomainClassificationResult
): M71CapabilityStatus {
  if (domains.primary_domain.capability_status === "IMPLEMENTED") return "IMPLEMENTED";
  if (
    domains.is_interdisciplinary &&
    domains.supporting_domains.some((d) => d.capability_status === "IMPLEMENTED")
  ) {
    return "PARTIAL";
  }
  return domains.primary_domain.capability_status;
}
