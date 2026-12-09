/**
 * M6 Phase H — Versioned Production Template System (10 Domain Categories).
 *
 * Strictly enforces: template existence NEVER implies domain execution support.
 * `engineering`, `geography`, and `economics` explicitly carry `domainSupportStatus: "UNSUPPORTED"`.
 */
import type { DomainId } from "../domains/types.js";
import type { M6ProductionTemplate, M6TemplateCategory } from "./types.js";

export const M6_PRODUCTION_TEMPLATES: readonly M6ProductionTemplate[] = [
  {
    templateId: "tpl-algorithm-v1",
    category: "algorithm_explanation",
    domainId: "algorithms",
    version: "1.0.0",
    domainSupportStatus: "IMPLEMENTED",
    supportedTopics: ["merge_sort", "bubble_sort", "binary_search", "bfs_dfs", "gradient_descent"],
    requiredKnowledge: ["invariant", "time_complexity", "space_complexity", "step_trace"],
    visualPrimitives: ["array_bars", "tree_nodes", "state_pointers", "complexity_hud"],
    narrativeStructure: ["hook_problem", "naive_baseline", "algorithm_mechanism", "trace_walkthrough", "complexity_summary"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["scientific_state_sync", "subtitle_sync", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Discrete state board traces small inputs (N<=16) for legibility."],
  },
  {
    templateId: "tpl-mathematics-v1",
    category: "mathematics_visualization",
    domainId: "mathematics",
    version: "1.0.0",
    domainSupportStatus: "IMPLEMENTED",
    supportedTopics: ["fourier_series", "derivative_tangent", "quadratic_function", "definite_integral", "limits"],
    requiredKnowledge: ["analytic_formula", "domain_assumptions", "geometric_interpretation"],
    visualPrimitives: ["coordinate_plane", "epicycle_vectors_3d", "tangent_construction", "equation_hud"],
    narrativeStructure: ["question", "intuition", "step_by_step_derivation", "transformation", "takeaway"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: true },
    qualityGates: ["analytic_invariant_sync", "freezedetect_check", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Static 2D math plots can trigger FFmpeg freezedetect warnings; 3D Fourier/epicycle scenes mitigate freeze."],
  },
  {
    templateId: "tpl-physics-v1",
    category: "physics_simulation",
    domainId: "physics",
    version: "1.0.0",
    domainSupportStatus: "IMPLEMENTED",
    supportedTopics: ["electromagnetic_induction", "energy_conservation", "projectile_motion", "spacetime_curvature", "newtons_laws"],
    requiredKnowledge: ["physical_law", "si_units", "idealized_assumptions"],
    visualPrimitives: ["3d_solenoid_magnet", "3d_parabolic_track", "3d_spacetime_grid", "energy_or_emf_gauges"],
    narrativeStructure: ["phenomenon_question", "physical_setup", "law_mechanism", "live_simulation", "assumptions_limits", "summary"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: true },
    qualityGates: ["physics_law_sync", "explicit_assumptions", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Classical idealized models (vacuum, frictionless, lossless coils) must display explicit assumptions."],
  },
  {
    templateId: "tpl-chemistry-v1",
    category: "chemistry_visualization",
    domainId: "chemistry",
    version: "1.0.0",
    domainSupportStatus: "PARTIAL",
    supportedTopics: ["water_molecule", "atomic_bonds", "reaction_stoichiometry"],
    requiredKnowledge: ["molecular_geometry", "bond_angles", "conservation_of_mass"],
    visualPrimitives: ["ball_and_stick_model", "bond_angle_overlay", "stoichiometry_hud"],
    narrativeStructure: ["question", "atomic_structure", "bond_mechanism", "macro_properties"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["stoichiometry_check", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["No quantum orbital ab-initio solver; limited to verified molecular geometry concepts."],
  },
  {
    templateId: "tpl-biology-v1",
    category: "biology_mechanism",
    domainId: "biology",
    version: "1.0.0",
    domainSupportStatus: "IMPLEMENTED",
    supportedTopics: ["photosynthesis", "dna_replication", "protein_synthesis", "cell_structure"],
    requiredKnowledge: ["cellular_compartment", "balanced_biochemical_equation", "simplification_disclaimer"],
    visualPrimitives: ["3d_chloroplast", "3d_double_helix", "3d_ribosome_chain", "pathway_labels"],
    narrativeStructure: ["biological_question", "organelle_context", "stepwise_mechanism", "molecular_coupling", "limitations", "summary"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: true },
    qualityGates: ["stoichiometry_or_pairing_check", "simplification_disclaimer", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Conceptual spatial diagrams; enzyme kinetics and molecular scale are simplified."],
  },
  {
    templateId: "tpl-astronomy-v1",
    category: "astronomy_visualization",
    domainId: "astronomy",
    version: "1.0.0",
    domainSupportStatus: "PARTIAL",
    supportedTopics: ["orbital_mechanics", "solar_system_scale"],
    requiredKnowledge: ["kepler_laws", "scale_disclaimer"],
    visualPrimitives: ["elliptical_orbit", "celestial_spheres", "scale_bars"],
    narrativeStructure: ["cosmic_question", "scale_context", "orbital_law", "takeaway"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["scale_disclaimer", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Non-to-scale planetary radii must carry explicit scale disclaimer."],
  },
  {
    templateId: "tpl-cs-v1",
    category: "computer_science_explanation",
    domainId: "computer_science",
    version: "1.0.0",
    domainSupportStatus: "IMPLEMENTED",
    supportedTopics: ["neural_learning", "neural_forward", "memory_hierarchy"],
    requiredKnowledge: ["computational_graph", "mathematical_update_rule", "complexity_or_latency_order"],
    visualPrimitives: ["3d_neural_layers", "gradient_pulses", "loss_curve_bar", "memory_pyramid"],
    narrativeStructure: ["question", "architecture_context", "forward_pass", "backprop_mechanism", "epoch_convergence", "summary"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: true },
    qualityGates: ["monotonic_loss_or_order_check", "audio_48khz", "sha256_integrity"],
    knownLimitations: ["Toy-scale networks (e.g. 2-3-1) illustrate exact backpropagation math, not billion-parameter training."],
  },
  {
    templateId: "tpl-engineering-v1",
    category: "engineering_process",
    domainId: "engineering",
    version: "1.0.0",
    domainSupportStatus: "UNSUPPORTED",
    supportedTopics: [],
    requiredKnowledge: ["cad_or_system_model"],
    visualPrimitives: ["schematic_block_diagram"],
    narrativeStructure: ["problem", "system_blocks", "constraints"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["domain_support_gate"],
    knownLimitations: ["Engineering domain plugin is UNSUPPORTED; template exists for schema completeness only and blocks ungrounded renders."],
  },
  {
    templateId: "tpl-geography-v1",
    category: "geography_explanation",
    domainId: "geography",
    version: "1.0.0",
    domainSupportStatus: "UNSUPPORTED",
    supportedTopics: [],
    requiredKnowledge: ["verified_gis_or_earth_science_dataset"],
    visualPrimitives: ["map_overlay"],
    narrativeStructure: ["question", "spatial_context", "mechanism"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["domain_support_gate"],
    knownLimitations: ["Geography domain plugin is UNSUPPORTED; template does NOT enable unverified geography video generation."],
  },
  {
    templateId: "tpl-economics-v1",
    category: "economics_visualization",
    domainId: "economics",
    version: "1.0.0",
    domainSupportStatus: "UNSUPPORTED",
    supportedTopics: [],
    requiredKnowledge: ["empirical_economic_model"],
    visualPrimitives: ["supply_demand_curves"],
    narrativeStructure: ["question", "equilibrium_model", "assumptions"],
    audioConfig: { language: "vi", codec: "aac", sampleRate: 48000, ttsProvider: "free_local_edge_or_sapi" },
    renderingConfig: { width: 1080, height: 1920, fps: 30, videoCodec: "h264", uses3D: false },
    qualityGates: ["domain_support_gate"],
    knownLimitations: ["Economics domain plugin is UNSUPPORTED; template cannot bypass scientific grounding gates."],
  },
];

export function listProductionTemplates(): M6ProductionTemplate[] {
  return [...M6_PRODUCTION_TEMPLATES];
}

export function getTemplateById(templateId: string): M6ProductionTemplate | null {
  return M6_PRODUCTION_TEMPLATES.find((t) => t.templateId === templateId) ?? null;
}

export function selectTemplateForDomain(domainId: DomainId | null): M6ProductionTemplate | null {
  if (!domainId) return null;
  return M6_PRODUCTION_TEMPLATES.find((t) => t.domainId === domainId) ?? null;
}

export function getTemplateByCategory(category: M6TemplateCategory): M6ProductionTemplate | null {
  return M6_PRODUCTION_TEMPLATES.find((t) => t.category === category) ?? null;
}
