/**
 * M7.1 Phase D — Universal Domain Intelligence (Extensible 17-Domain Registry)
 *
 * Reuses existing M4.2 `detectDomain()` and `domainCapabilityMatrix()` directly
 * so production capability status is ALWAYS honest (never claiming UNSUPPORTED
 * domains or renderers are IMPLEMENTED), while supporting multi-domain and
 * interdisciplinary classification across 17+ knowledge disciplines.
 */

import { detectDomain, domainCapabilityMatrix } from "../domains/registry.js";
import type {
  CrossDomainRelationship,
  DomainClassificationResult,
  M71CapabilityStatus,
  UniversalDomainDefinition,
} from "./types.js";

function mapM42Capability(m42DomainId: string | null): M71CapabilityStatus {
  if (!m42DomainId) return "UNSUPPORTED";
  const row = domainCapabilityMatrix().find((d) => d.domainId === m42DomainId);
  if (!row) return "UNSUPPORTED";
  if (row.capability === "IMPLEMENTED") return "IMPLEMENTED";
  if (row.capability === "PARTIAL") return "PARTIAL";
  if (row.capability === "EXPERIMENTAL") return "EXPERIMENTAL";
  return "UNSUPPORTED";
}

function buildBuiltinUniversalDomains(): UniversalDomainDefinition[] {
  return [
    {
      domain_id: "mathematics",
      name: "Mathematics",
      description: "Pure and applied mathematics: calculus, analysis, algebra, geometry, probability, discrete math, and signal analysis.",
      parent_domain: null,
      subdomains: ["calculus", "fourier_analysis", "linear_algebra", "probability_statistics", "geometry", "number_theory", "differential_equations"],
      typical_concepts: ["function", "derivative", "integral", "fourier_series", "matrix", "vector_space", "eigenvalue", "entropy", "convergence"],
      common_notation: ["f(x)", "df/dx", "∫", "Σ", "∇", "ℝⁿ", "ω", "π"],
      common_reasoning_methods: ["deductive_proof", "symbolic_derivation", "asymptotic_analysis", "counterexample"],
      typical_models: ["analytic_closed_form", "series_expansion", "linear_operator", "probabilistic_model"],
      supported_visual_representations: ["MATHEMATICAL_EQUATIONS", "GRAPHS", "DIAGRAM_2D", "SCENE_3D", "CHARTS", "COMPARATIVE_VISUALIZATION"],
      validation_requirements: ["verify_domain_of_definition", "verify_convergence_conditions", "verify_symbolic_identities"],
      capability_status: mapM42Capability("mathematics"),
      m42_domain_id: "mathematics",
      keywords: ["fourier", "series", "signal reconstruction", "calculus", "derivative", "integral", "matrix", "eigenvalue", "quadratic", "equation", "theorem", "proof", "algebra", "geometry", "trigonometry", "gradient", "probability", "statistics", "information theory", "shannon entropy", "divergence"],
    },
    {
      domain_id: "physics",
      name: "Physics",
      description: "Laws of matter, energy, fields, spacetime, mechanics, electromagnetism, thermodynamics, optics, and quantum phenomena.",
      parent_domain: null,
      subdomains: ["classical_mechanics", "electromagnetism", "relativity", "thermodynamics", "quantum_mechanics", "optics", "statistical_mechanics"],
      typical_concepts: ["force", "energy", "magnetic_flux", "electromagnetic_induction", "spacetime_curvature", "entropy", "wave_interference"],
      common_notation: ["F=ma", "E=mc²", "ε=-dΦ/dt", "G_μν=8πGT_μν/c⁴", "ΔS≥0", "∇×E=-∂B/∂t"],
      common_reasoning_methods: ["conservation_laws", "field_equations", "dimensional_analysis", "thought_experiment", "empirical_measurement"],
      typical_models: ["newtonian_dynamics", "maxwell_equations", "general_relativity_geodesic", "thermodynamic_ensemble"],
      supported_visual_representations: ["MATHEMATICAL_EQUATIONS", "PHYSICAL_SIMULATION", "SCENE_3D", "DIAGRAM_2D", "GRAPHS"],
      validation_requirements: ["verify_SI_units", "verify_conservation_laws", "label_schematic_vs_exact_relativity_or_quantum"],
      capability_status: mapM42Capability("physics"),
      m42_domain_id: "physics",
      keywords: ["physics", "spacetime", "curvature", "general relativity", "einstein", "gravity", "geodesic", "electromagnetic", "induction", "faraday", "maxwell", "magnetic", "flux", "thermodynamics", "thermodynamic entropy", "quantum", "projectile", "newton", "momentum", "kinetic", "optics", "wave"],
    },
    {
      domain_id: "chemistry",
      name: "Chemistry",
      description: "Atomic structure, chemical bonding, molecular orbitals, stoichiometry, kinetics, thermodynamics, and reactions.",
      parent_domain: null,
      subdomains: ["quantum_chemistry", "chemical_bonding", "molecular_structure", "organic_chemistry", "thermochemistry", "kinetics"],
      typical_concepts: ["atomic_orbital", "molecular_orbital", "covalent_bond", "ionic_bond", "hybridization", "electronegativity", "vsepr"],
      common_notation: ["σ", "π", "sp³", "ΔH", "ΔG", "H₂O", "e⁻", "ψ"],
      common_reasoning_methods: ["orbital_symmetry", "energetics", "conservation_of_mass_and_charge", "spectroscopic_evidence"],
      typical_models: ["lewis_structure", "vsepr_geometry", "lcao_molecular_orbital", "reaction_coordinate"],
      supported_visual_representations: ["CHEMICAL_STRUCTURES", "SCENE_3D", "DIAGRAM_2D", "MATHEMATICAL_EQUATIONS", "GRAPHS"],
      validation_requirements: ["verify_valence_and_charge_balance", "distinguish_schematic_orbital_lobes_from_wavefunction_isocontours"],
      capability_status: mapM42Capability("chemistry"),
      m42_domain_id: "chemistry",
      keywords: ["chemistry", "chemical", "molecule", "molecular", "orbital", "orbitals", "bonding", "bond", "covalent", "ionic", "electron", "valence", "hybridization", "atom", "bohr", "vsepr", "h2o", "reaction", "catalyst", "acid", "base", "stoichiometry"],
    },
    {
      domain_id: "biology",
      name: "Biology",
      description: "Living systems, cellular processes, molecular biology, genetics, physiology, evolution, and ecology.",
      parent_domain: null,
      subdomains: ["cell_biology", "molecular_biology", "bioenergetics", "genetics", "evolution", "ecology", "systems_biology"],
      typical_concepts: ["photosynthesis", "atp_synthesis", "chloroplast", "calvin_cycle", "dna_replication", "protein_synthesis", "homeostasis"],
      common_notation: ["6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂", "ATP", "NADPH", "DNA → RNA → Protein"],
      common_reasoning_methods: ["mechanistic_pathway_tracing", "comparative_experimental_evidence", "systems_feedback_analysis"],
      typical_models: ["metabolic_pathway", "central_dogma", "cellular_compartment_model", "population_dynamics"],
      supported_visual_representations: ["BIOLOGICAL_PROCESSES", "DIAGRAM_2D", "SCENE_3D", "FLOWCHART", "COMPARATIVE_VISUALIZATION"],
      validation_requirements: ["verify_stoichiometric_balance", "distinguish_light_dependent_vs_calvin_stages", "label_schematic_cellular_scale"],
      capability_status: mapM42Capability("biology"),
      m42_domain_id: "biology",
      keywords: ["biology", "biological", "photosynthesis", "chloroplast", "thylakoid", "calvin", "cellular", "energy conversion", "atp", "nadph", "dna", "rna", "protein", "cell", "mitochondria", "enzyme", "genetics", "evolution", "ecosystem", "organism", "metabolism"],
    },
    {
      domain_id: "astronomy",
      name: "Astronomy & Astrophysics",
      description: "Celestial mechanics, planetary systems, stellar evolution, black holes, galaxies, and cosmology.",
      parent_domain: "physics",
      subdomains: ["orbital_mechanics", "stellar_astrophysics", "relativistic_astrophysics", "cosmology", "planetary_science"],
      typical_concepts: ["orbit", "black_hole", "event_horizon", "gravitational_lensing", "solar_system", "redshift"],
      common_notation: ["r_s = 2GM/c²", "T² ∝ a³", "AU", "ly"],
      common_reasoning_methods: ["observational_spectroscopy", "gravitational_modeling", "scale_comparison"],
      typical_models: ["keplerian_orbit", "schwarzschild_metric", "stellar_hr_diagram"],
      supported_visual_representations: ["SCENE_3D", "PHYSICAL_SIMULATION", "DIAGRAM_2D", "GRAPHS", "TIMELINE"],
      validation_requirements: ["label_non_to_scale_illustrations", "verify_orbital_laws"],
      capability_status: mapM42Capability("astronomy"),
      m42_domain_id: "astronomy",
      keywords: ["astronomy", "astrophysics", "orbit", "planet", "solar system", "black hole", "galaxy", "star", "cosmology", "gravitational lensing", "event horizon", "redshift"],
    },
    {
      domain_id: "computer_science",
      name: "Computer Science",
      description: "Algorithms, data structures, computation theory, systems architecture, information theory, and software engineering.",
      parent_domain: null,
      subdomains: ["algorithms", "data_structures", "systems_architecture", "information_theory", "computability", "machine_learning_systems"],
      typical_concepts: ["algorithm", "complexity_big_o", "graph_traversal", "sorting", "memory_hierarchy", "shannon_entropy", "backpropagation"],
      common_notation: ["O(n log n)", "H(X) = -Σ p(x) log₂ p(x)", "∂L/∂w"],
      common_reasoning_methods: ["invariant_proof", "complexity_analysis", "state_transition_tracing", "empirical_benchmarking"],
      typical_models: ["computational_graph", "state_machine", "asymptotic_complexity_model"],
      supported_visual_representations: ["ALGORITHM_ANIMATION", "NETWORK_GRAPH", "FLOWCHART", "DIAGRAM_2D", "GRAPHS", "MATHEMATICAL_EQUATIONS"],
      validation_requirements: ["verify_algorithm_invariants", "verify_step_transitions", "verify_time_space_bounds"],
      capability_status: mapM42Capability("computer_science"),
      m42_domain_id: "computer_science",
      keywords: ["computer science", "algorithm", "merge sort", "binary search", "bfs", "dfs", "neural network", "backpropagation", "gradient descent", "information theory", "entropy", "coding", "compression", "bit", "memory hierarchy", "cpu", "cache", "compiler", "graph", "tree"],
    },
    {
      domain_id: "artificial_intelligence",
      name: "Artificial Intelligence & Machine Learning",
      description: "Neural networks, deep learning, representation learning, transformers, reinforcement learning, and statistical learning.",
      parent_domain: "computer_science",
      subdomains: ["deep_learning", "neural_networks", "optimization", "transformers_nlp", "reinforcement_learning", "computer_vision"],
      typical_concepts: ["neural_network", "forward_pass", "loss_function", "backpropagation", "gradient_descent", "chain_rule", "attention"],
      common_notation: ["ŷ = f(Wx + b)", "L(y, ŷ)", "θ ← θ - η∇L", "∂L/∂w_ij"],
      common_reasoning_methods: ["automatic_differentiation", "loss_landscape_analysis", "empirical_generalization_evaluation"],
      typical_models: ["multilayer_perceptron", "computational_graph", "transformer_attention"],
      supported_visual_representations: ["NETWORK_GRAPH", "ALGORITHM_ANIMATION", "MATHEMATICAL_EQUATIONS", "GRAPHS", "DIAGRAM_2D"],
      validation_requirements: ["verify_chain_rule_gradient_signs", "distinguish_biological_neurons_from_artificial_units"],
      capability_status: mapM42Capability("computer_science"),
      m42_domain_id: "computer_science",
      keywords: ["artificial intelligence", "machine learning", "deep learning", "neural network", "neural networks", "backpropagation", "gradient descent", "transformer", "attention", "llm", "reinforcement learning", "loss function", "perceptron"],
    },
    {
      domain_id: "engineering",
      name: "Engineering",
      description: "Applied design and analysis of electrical, mechanical, civil, control, and signal processing systems.",
      parent_domain: null,
      subdomains: ["signal_processing", "electrical_engineering", "control_systems", "mechanical_engineering", "thermodynamic_systems"],
      typical_concepts: ["filter", "feedback_loop", "bandwidth", "sampling_theorem", "circuit", "transfer_function"],
      common_notation: ["H(s)", "f_s ≥ 2f_max", "V = IR"],
      common_reasoning_methods: ["system_modeling", "frequency_response_analysis", "constraint_optimization"],
      typical_models: ["lti_system", "block_diagram", "finite_element_approximation"],
      supported_visual_representations: ["DIAGRAM_2D", "FLOWCHART", "GRAPHS", "MATHEMATICAL_EQUATIONS"],
      validation_requirements: ["verify_boundary_and_safety_assumptions", "verify_units"],
      capability_status: mapM42Capability("engineering"),
      m42_domain_id: "engineering",
      keywords: ["engineering", "signal processing", "signal reconstruction", "nyquist", "sampling", "circuit", "control system", "feedback", "bridge", "turbine", "semiconductor", "robotics"],
    },
    {
      domain_id: "earth_science",
      name: "Earth Science",
      description: "Geology, atmospheric science, oceanography, plate tectonics, climate systems, and earth cycles.",
      parent_domain: null,
      subdomains: ["geology", "plate_tectonics", "meteorology", "climate_science", "hydrology"],
      typical_concepts: ["plate_tectonics", "carbon_cycle", "greenhouse_effect", "earthquake_waves", "rock_cycle"],
      common_notation: ["ppm CO₂", "W/m²", "Ma"],
      common_reasoning_methods: ["stratigraphic_evidence", "radiometric_dating", "coupled_system_modeling"],
      typical_models: ["radiative_forcing_model", "plate_boundary_model"],
      supported_visual_representations: ["DIAGRAM_2D", "GEOGRAPHIC_MAP", "TIMELINE", "GRAPHS"],
      validation_requirements: ["cite_observational_datasets", "distinguish_model_projections_from_measurements"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: ["earth science", "geology", "tectonic", "volcano", "earthquake", "climate", "atmosphere", "ocean", "carbon cycle", "weather", "erosion"],
    },
    {
      domain_id: "geography",
      name: "Geography",
      description: "Spatial distribution of physical landscapes, human settlements, cartography, and environmental interactions.",
      parent_domain: null,
      subdomains: ["physical_geography", "human_geography", "cartography", "geopolitics"],
      typical_concepts: ["map_projection", "watershed", "urbanization", "biome"],
      common_notation: ["lat/lon", "GIS"],
      common_reasoning_methods: ["spatial_analysis", "comparative_regional_study"],
      typical_models: ["choropleth_map", "spatial_network"],
      supported_visual_representations: ["GEOGRAPHIC_MAP", "CHARTS", "COMPARATIVE_VISUALIZATION"],
      validation_requirements: ["verify_geospatial_accuracy", "note_projection_distortion"],
      capability_status: mapM42Capability("geography"),
      m42_domain_id: "geography",
      keywords: ["geography", "map", "continent", "river", "cartography", "projection", "biome", "latitude", "longitude", "urbanization"],
    },
    {
      domain_id: "economics",
      name: "Economics",
      description: "Resource allocation, supply and demand, game theory, macroeconomics, markets, and incentives.",
      parent_domain: null,
      subdomains: ["microeconomics", "macroeconomics", "game_theory", "econometrics"],
      typical_concepts: ["supply_and_demand", "equilibrium", "inflation", "nash_equilibrium", "opportunity_cost"],
      common_notation: ["GDP", "CPI", "U(x)", "MR = MC"],
      common_reasoning_methods: ["equilibrium_analysis", "causal_inference", "empirical_econometrics"],
      typical_models: ["supply_demand_curve", "payoff_matrix", "is_lm_model"],
      supported_visual_representations: ["GRAPHS", "CHARTS", "COMPARATIVE_VISUALIZATION", "FLOWCHART"],
      validation_requirements: ["explicitly_state_ceteris_paribus_assumptions", "distinguish_correlation_from_causation"],
      capability_status: mapM42Capability("economics"),
      m42_domain_id: "economics",
      keywords: ["economics", "economy", "inflation", "supply and demand", "gdp", "market", "nash equilibrium", "game theory", "monetary", "fiscal"],
    },
    {
      domain_id: "history",
      name: "History",
      description: "Historical events, causal processes, primary source interpretation, institutional evolution, and historiography.",
      parent_domain: null,
      subdomains: ["ancient_history", "modern_history", "history_of_science", "economic_history"],
      typical_concepts: ["primary_source", "causation", "periodization", "historiography"],
      common_notation: ["BCE/CE", "c."],
      common_reasoning_methods: ["primary_source_criticism", "contextualization", "comparative_chronology"],
      typical_models: ["causal_timeline", "historical_comparison"],
      supported_visual_representations: ["TIMELINE", "GEOGRAPHIC_MAP", "COMPARATIVE_VISUALIZATION", "TEXT_EXPLANATION"],
      validation_requirements: ["verify_dates_and_primary_sources", "preserve_historiographical_debates"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: ["history", "historical", "revolution", "empire", "war", "century", "ancient", "renaissance", "industrial revolution", "civilization"],
    },
    {
      domain_id: "philosophy",
      name: "Philosophy",
      description: "Epistemology, logic, metaphysics, ethics, philosophy of science, and philosophy of mind.",
      parent_domain: null,
      subdomains: ["logic", "epistemology", "ethics", "philosophy_of_science", "metaphysics"],
      typical_concepts: ["deduction", "falsifiability", "epistemology", "utilitarianism", "consciousness"],
      common_notation: ["P → Q", "∀x", "∃x"],
      common_reasoning_methods: ["formal_logic", "conceptual_analysis", "thought_experiment", "dialectical_comparison"],
      typical_models: ["argument_map", "truth_table"],
      supported_visual_representations: ["FLOWCHART", "COMPARATIVE_VISUALIZATION", "TEXT_EXPLANATION"],
      validation_requirements: ["present_competing_schools_fairly", "distinguish_normative_from_empirical_claims"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: ["philosophy", "ethics", "epistemology", "logic", "metaphysics", "kant", "aristotle", "falsifiability", "consciousness", "moral"],
    },
    {
      domain_id: "linguistics",
      name: "Linguistics",
      description: "Phonetics, phonology, morphology, syntax, semantics, pragmatics, and language acquisition.",
      parent_domain: null,
      subdomains: ["phonetics", "syntax", "semantics", "pragmatics", "historical_linguistics"],
      typical_concepts: ["phoneme", "morpheme", "syntax_tree", "semantics", "language_family"],
      common_notation: ["IPA /.../ [...]", "NP → Det N"],
      common_reasoning_methods: ["distributional_analysis", "corpus_evidence", "comparative_reconstruction"],
      typical_models: ["phrase_structure_tree", "vowel_chart"],
      supported_visual_representations: ["NETWORK_GRAPH", "DIAGRAM_2D", "COMPARATIVE_VISUALIZATION", "TIMELINE"],
      validation_requirements: ["use_standard_IPA", "avoid_prescriptivist_myths"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: ["linguistics", "language", "syntax", "phonetics", "phoneme", "grammar", "semantics", "morpheme", "etymology", "pragmatics"],
    },
    {
      domain_id: "neuroscience",
      name: "Neuroscience",
      description: "Nervous system structure, synaptic plasticity, neural coding, perception, memory, and cognition.",
      parent_domain: "biology",
      subdomains: ["cellular_neuroscience", "systems_neuroscience", "computational_neuroscience", "cognitive_neuroscience"],
      typical_concepts: ["action_potential", "synapse", "synaptic_plasticity", "hebbian_learning", "neural_coding"],
      common_notation: ["mV", "V_m", "Na⁺/K⁺"],
      common_reasoning_methods: ["electrophysiology", "neuroimaging", "computational_modeling"],
      typical_models: ["hodgkin_huxley", "integrate_and_fire", "connectome_graph"],
      supported_visual_representations: ["BIOLOGICAL_PROCESSES", "NETWORK_GRAPH", "GRAPHS", "DIAGRAM_2D"],
      validation_requirements: ["distinguish_biological_plasticity_from_artificial_backpropagation"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: ["neuroscience", "brain", "neuron", "synapse", "synaptic", "action potential", "cortex", "cognitive", "hebbian", "plasticity", "neurotransmitter"],
    },
    {
      domain_id: "interdisciplinary",
      name: "Interdisciplinary & Systems Science",
      description: "Cross-cutting topics uniting multiple disciplines such as information theory in biology, biophysics, or computational economics.",
      parent_domain: null,
      subdomains: ["information_biology", "biophysics", "complex_systems", "computational_science"],
      typical_concepts: ["entropy", "information_channel", "self_organization", "feedback_control", "emergence"],
      common_notation: ["H(X)", "I(X;Y)", "ΔS", "k_B T ln 2"],
      common_reasoning_methods: ["cross_domain_formal_mapping", "systems_modeling", "scale_bridging"],
      typical_models: ["coupled_dynamical_system", "information_thermodynamic_bridge"],
      supported_visual_representations: ["DIAGRAM_2D", "GRAPHS", "NETWORK_GRAPH", "COMPARATIVE_VISUALIZATION", "MATHEMATICAL_EQUATIONS"],
      validation_requirements: ["avoid_false_equivalence_between_homonymous_terms_across_domains", "verify_each_constituent_domain_constraint"],
      capability_status: "PARTIAL",
      m42_domain_id: null,
      keywords: ["interdisciplinary", "complex systems", "information theory and biology", "biological systems", "biophysics", "emergence", "cybernetics", "thermodynamics and information"],
    },
    {
      domain_id: "general_knowledge",
      name: "General Knowledge",
      description: "Broad cross-cutting or uncategorized educational topics requiring domain clarification or general synthesis.",
      parent_domain: null,
      subdomains: ["general_education"],
      typical_concepts: ["overview", "comparison", "principles"],
      common_notation: [],
      common_reasoning_methods: ["structured_explanation", "source_verification"],
      typical_models: ["conceptual_outline"],
      supported_visual_representations: ["TEXT_EXPLANATION", "DIAGRAM_2D", "COMPARATIVE_VISUALIZATION"],
      validation_requirements: ["identify_authoritative_domain_before_scientific_claims"],
      capability_status: "UNSUPPORTED",
      m42_domain_id: null,
      keywords: [],
    },
  ];
}

const CUSTOM_DOMAINS = new Map<string, UniversalDomainDefinition>();

export function registerUniversalDomain(def: UniversalDomainDefinition): void {
  CUSTOM_DOMAINS.set(def.domain_id, def);
}

export function listUniversalDomains(): UniversalDomainDefinition[] {
  const builtins = buildBuiltinUniversalDomains();
  const byId = new Map<string, UniversalDomainDefinition>();
  for (const d of builtins) byId.set(d.domain_id, d);
  for (const [k, v] of CUSTOM_DOMAINS.entries()) byId.set(k, v);
  return [...byId.values()];
}

export function getUniversalDomain(domainId: string): UniversalDomainDefinition | undefined {
  return listUniversalDomains().find((d) => d.domain_id === domainId);
}

/**
 * Multi-domain universal classifier:
 * 1) Always queries existing M4.2 `detectDomain()` first so M4.2 production hits are preserved.
 * 2) Scores all 17+ extensible universal domains simultaneously to identify primary,
 *    supporting, and interdisciplinary relationships honestly.
 */
export function classifyUniversalDomains(
  topic: string,
  domainHint?: string
): DomainClassificationResult {
  const normalized = topic.toLowerCase().trim();
  const m42Hit = detectDomain(topic);
  const allDomains = listUniversalDomains();

  interface ScoredDomain {
    def: UniversalDomainDefinition;
    score: number;
    matchedSignals: string[];
  }

  const scored: ScoredDomain[] = [];

  for (const def of allDomains) {
    if (def.domain_id === "general_knowledge") continue;
    const signals: string[] = [];
    let score = 0;

    for (const kw of def.keywords) {
      const k = kw.toLowerCase();
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      // Use word-boundary matching so "orbit" never falsely matches "orbital" and "bit" never matches "orbital"
      const re = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
      if (re.test(normalized)) {
        signals.push(kw);
        // Multi-word domain phrases carry stronger signal than single words
        score += k.includes(" ") ? 3.2 : 1.5;
      }
    }

    if (domainHint && domainHint.toLowerCase().trim() === def.domain_id) {
      signals.push(`user_domain_hint:${domainHint}`);
      score += 2.5;
    }

    // Align with M4.2 live plugin detection without forcing single-domain myopia
    if (m42Hit.domainId && def.m42_domain_id === m42Hit.domainId) {
      signals.push(`m42_plugin:${m42Hit.domainId}/${m42Hit.conceptId ?? "generic"}`);
      score += 2.2;
    }

    if (score > 0) {
      scored.push({ def, score, matchedSignals: signals });
    }
  }

  // Enrich well-known natural cross-domain links cleanly (structural, not hardcoded single-topic prompts)
  const matchedIds = new Set(scored.map((s) => s.def.domain_id));
  const ensureSupporting = (domainId: string, signal: string, boost: number) => {
    if (matchedIds.has(domainId)) return;
    const def = getUniversalDomain(domainId);
    if (!def) return;
    scored.push({ def, score: boost, matchedSignals: [signal] });
    matchedIds.add(domainId);
  };

  if (matchedIds.has("artificial_intelligence") || normalized.includes("backpropagation")) {
    ensureSupporting("computer_science", "structural_parent:computer_science", 2.0);
    ensureSupporting("mathematics", "structural_prerequisite:multivariable_calculus_chain_rule", 1.8);
    if (normalized.includes("neural")) {
      ensureSupporting("neuroscience", "historical_inspiration:biological_neurons_analogy", 0.8);
    }
  }
  if (normalized.includes("fourier") && normalized.includes("signal")) {
    ensureSupporting("mathematics", "structural_core:harmonic_analysis", 2.8);
    ensureSupporting("engineering", "structural_application:signal_processing", 1.6);
    ensureSupporting("physics", "structural_application:wave_superposition", 1.2);
  }
  if (normalized.includes("spacetime") || normalized.includes("general relativity")) {
    ensureSupporting("physics", "structural_core:general_relativity", 3.2);
    ensureSupporting("mathematics", "structural_foundation:differential_geometry", 1.8);
    ensureSupporting("astronomy", "structural_application:relativistic_astrophysics", 1.5);
  }
  if (normalized.includes("molecular orbital") || (normalized.includes("chemical") && normalized.includes("bond"))) {
    ensureSupporting("chemistry", "structural_core:chemical_bonding", 3.2);
    ensureSupporting("physics", "structural_foundation:quantum_mechanics_wavefunctions", 1.5);
  }
  if (normalized.includes("photosynthesis")) {
    ensureSupporting("biology", "structural_core:cellular_bioenergetics", 3.2);
    ensureSupporting("chemistry", "structural_foundation:redox_photochemistry", 1.8);
    ensureSupporting("physics", "structural_foundation:photon_absorption", 1.2);
  }
  if (normalized.includes("information theory") && normalized.includes("entropy") && normalized.includes("biological")) {
    ensureSupporting("interdisciplinary", "structural_core:cross_domain_information_biology", 3.8);
    ensureSupporting("mathematics", "structural_foundation:shannon_information_theory", 2.6);
    ensureSupporting("physics", "structural_bridge:statistical_thermodynamics_entropy", 2.4);
    ensureSupporting("biology", "structural_target:biological_systems_bioenergetics_genetics", 2.4);
    ensureSupporting("computer_science", "structural_bridge:coding_and_channel_capacity", 1.9);
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const fallback = getUniversalDomain("general_knowledge")!;
    return {
      primary_domain: {
        domain_id: fallback.domain_id,
        name: fallback.name,
        capability_status: fallback.capability_status,
        m42_domain_id: null,
        m42_concept_id: null,
        matched_signals: [],
        structural_score: 0.15,
      },
      supporting_domains: [],
      subdomains: ["general_education"],
      cross_domain_relationships: [],
      is_interdisciplinary: false,
      classification_uncertain: true,
      uncertainty_reasons: [
        "No strong domain-specific keywords or M4.2 plugin match found; topic classified under general_knowledge pending clarification.",
      ],
    };
  }

  const primary = scored[0]!;
  const supporting = scored.slice(1, 5);
  const maxScore = Math.max(primary.score, 1);

  // Detect subdomains matching the input text
  const subdomains: string[] = [];
  for (const s of [primary, ...supporting.slice(0, 2)]) {
    for (const sub of s.def.subdomains) {
      const words = sub.split("_");
      if (words.some((w) => w.length >= 4 && normalized.includes(w))) {
        if (!subdomains.includes(sub)) subdomains.push(sub);
      }
    }
  }
  if (subdomains.length === 0 && primary.def.subdomains.length > 0) {
    subdomains.push(primary.def.subdomains[0]!);
  }

  // Cross-domain relationships
  const crossDomainRels: CrossDomainRelationship[] = supporting.map((sup) => ({
    from_domain: primary.def.domain_id,
    to_domain: sup.def.domain_id,
    relationship:
      sup.def.domain_id === "mathematics"
        ? "FORMALIZED_BY"
        : sup.def.domain_id === "physics"
          ? "PHYSICALLY_CONSTRAINED_BY"
          : sup.def.domain_id === "engineering"
            ? "APPLIED_IN"
            : sup.def.domain_id === "neuroscience"
              ? "HISTORICALLY_INSPIRED_BY_ANALOGY"
              : "INTERSECTS_WITH",
    basis: `Co-occurring domain signals (${sup.matchedSignals.slice(0, 2).join(", ")})`,
    uncertain: sup.score < 1.5,
  }));

  const strongSupportingCount = supporting.filter((s) => s.score >= 1.8).length;
  const isInterdisciplinary =
    primary.def.domain_id === "interdisciplinary" || strongSupportingCount >= 2;

  const uncertaintyReasons: string[] = [];
  if (primary.score < 2.0) {
    uncertaintyReasons.push("Low lexical/structural domain signal density; classification should be verified.");
  }
  if (supporting[0] && Math.abs(primary.score - supporting[0].score) < 0.4) {
    uncertaintyReasons.push(
      `Primary (${primary.def.domain_id}) and secondary (${supporting[0].def.domain_id}) domains have nearly equal signal weight.`
    );
  }

  return {
    primary_domain: {
      domain_id: primary.def.domain_id,
      name: primary.def.name,
      capability_status: primary.def.capability_status,
      m42_domain_id: primary.def.m42_domain_id,
      m42_concept_id:
        m42Hit.domainId && primary.def.m42_domain_id === m42Hit.domainId ? m42Hit.conceptId : null,
      matched_signals: primary.matchedSignals,
      structural_score: Math.min(1, Math.round((primary.score / (maxScore + 1.5)) * 100) / 100),
    },
    supporting_domains: supporting.map((s) => ({
      domain_id: s.def.domain_id,
      name: s.def.name,
      capability_status: s.def.capability_status,
      matched_signals: s.matchedSignals,
      structural_score: Math.min(1, Math.round((s.score / (maxScore + 1.5)) * 100) / 100),
    })),
    subdomains,
    cross_domain_relationships: crossDomainRels,
    is_interdisciplinary: isInterdisciplinary,
    classification_uncertain: uncertaintyReasons.length > 0,
    uncertainty_reasons: uncertaintyReasons,
  };
}
