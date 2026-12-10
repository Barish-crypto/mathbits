/**
 * M7.5 Phase C, D, E, F & J —
 * - Visual Representation Intelligence (22 representations)
 * - Scientific Visualization Domain Intelligence (7 STEM domains)
 * - Honest 2D / 2.5D / True 3D Decision Engine
 * - Adaptive Scene Composition & 11-Beat Visual Grammar with Object Continuity
 */
import type { DomainId } from "../domains/types.js";
import { computeSafeZones, getDomainTheme } from "../m44/designSystem.js";
import type { M44AspectRatio } from "../m44/types.js";
import type { ExplanationPlan } from "../m74/types.js";
import type {
  M75CompositionPattern,
  M75CreateVisualConfig,
  M75Render3DClassification,
  M75Representation,
  M75RepresentationDecision,
  M75RuntimeCapabilityReport,
  M75SceneObjectSpec,
  M75SceneSpec,
  M75ScientificFidelityClass,
  M75ShotGrammarBeat,
  M75VisualStyle,
} from "./types.js";

export interface M75DomainConceptVisualProfile {
  m44_builder_id: string;
  concept_id: string;
  domain: DomainId;
  primary_representation: M75Representation;
  secondary_representations: M75Representation[];
  fidelity_class: M75ScientificFidelityClass;
  prefers_3d: boolean;
  why_3d_or_2d: string;
  composition_pattern: M75CompositionPattern;
  default_style: M75VisualStyle;
  visual_objectives: string[];
  scientific_constraints: string[];
  limitations: string[];
  core_objects: Array<{
    identity_key: string;
    label: string;
    role: "MAIN" | "SUPPORTING";
    color_hex: string;
    semantic_meaning: string;
  }>;
}

/**
 * Resolve domain-aware scientific visual profile (Phase E) for any topic,
 * cleanly mapping the 8 flagship Phase Q experiments onto real M4.4 builders
 * and providing honest, conservative defaults for all other domains.
 */
export function resolveScientificVisualProfile(
  topic: string,
  domain: DomainId,
  explanation: ExplanationPlan
): M75DomainConceptVisualProfile {
  const t = `${topic} ${explanation.core_concepts.map((c) => c.name).join(" ")}`.toLowerCase();

  if (/fourier|harmonic|epicycle|chuoi fourier|chuỗi fourier/.test(t)) {
    return {
      m44_builder_id: "m44_fourier_series_3d",
      concept_id: "fourier_series",
      domain: "mathematics",
      primary_representation: "MATHEMATICAL_PLOT",
      secondary_representations: ["3D_ANIMATION", "GRAPH", "2D_ANIMATION"],
      fidelity_class: "QUANTITATIVE_SIMULATION",
      prefers_3d: true,
      why_3d_or_2d: "Separating odd harmonics (k=1,3,5,7) along the Z depth axis behind rotating epicycles clarifies frequency superposition.",
      composition_pattern: "ABSTRACT_TO_CONCRETE",
      default_style: "MATHEMATICAL_CLARITY",
      visual_objectives: [
        "Display individual odd harmonics (k=1,3,5,7) with 1/k amplitude decay",
        "Animate rotating epicycle vector superposition reconstructing a square wave",
        "Visually call out the ~9% Gibbs overshoot near jump discontinuities",
      ],
      scientific_constraints: [
        "Odd harmonic coefficients strictly obey b_k = 4/(k*pi) for unit square wave",
        "Convergence at jump discontinuities approaches midpoint average with ~9% Gibbs overshoot",
      ],
      limitations: [
        "Truncated finite partial sum N<=6 for visual clarity",
        "CPU software 3D Z-buffer (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_epicycle_chain", label: "Rotating Epicycles", role: "MAIN", color_hex: "#fbbf24", semantic_meaning: "Harmonic phasor sum" },
        { identity_key: "obj_reconstructed_wave", label: "Synthesized Wave f_N(x)", role: "MAIN", color_hex: "#22d3ee", semantic_meaning: "Partial Fourier sum" },
        { identity_key: "obj_harmonic_stack", label: "Individual Harmonics (k=1,3,5)", role: "SUPPORTING", color_hex: "#38bdf8", semantic_meaning: "Frequency components" },
      ],
    };
  }

  if (/spacetime|general relativity|relativity|khong thoi gian|không thời gian|curvature|gravity well/.test(t)) {
    return {
      m44_builder_id: "m44_spacetime_curvature_3d",
      concept_id: "spacetime_curvature",
      domain: "physics",
      primary_representation: "SPATIAL_VISUALIZATION",
      secondary_representations: ["3D_ANIMATION", "GEOMETRIC_MODEL", "COMPARISON_VIEW"],
      fidelity_class: "CONCEPTUAL_ILLUSTRATION",
      prefers_3d: true,
      why_3d_or_2d: "Embedding surface depression z(r) = -k/sqrt(r^2 + r_s^2) requires a 3rd spatial axis to display curved geodesic deflection while explicitly disclosing 2D rubber-sheet limitations.",
      composition_pattern: "SPATIAL_DECOMPOSITION",
      default_style: "CINEMATIC_DOCUMENTARY",
      visual_objectives: [
        "Show mass-energy curving a conceptual 2D spatial slice",
        "Animate a free-fall geodesic trajectory bending past the central mass",
        "Explicitly warn that the rubber-sheet embedding omits 4D time curvature (g_00)",
      ],
      scientific_constraints: [
        "Must explicitly label embedding surface as a conceptual analogy, NOT literal 4D spacetime",
        "Weak-field free fall is dominated by time-component curvature g_00, not downward external gravity",
      ],
      limitations: [
        "2D spatial embedding cannot render 4D Lorentzian spacetime metric directly",
        "CPU software 3D Z-buffer wireframe/solid (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_central_mass", label: "Central Mass-Energy", role: "MAIN", color_hex: "#f59e0b", semantic_meaning: "Stress-energy source" },
        { identity_key: "obj_embedding_mesh", label: "Spatial Embedding Mesh", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Conceptual spatial curvature" },
        { identity_key: "obj_geodesic_orbit", label: "Geodesic Path", role: "SUPPORTING", color_hex: "#34d399", semantic_meaning: "Force-free trajectory" },
      ],
    };
  }

  if (/photosynthesis|quang hop|quang hợp|chloroplast|calvin/.test(t)) {
    return {
      m44_builder_id: "m44_photosynthesis_3d",
      concept_id: "photosynthesis",
      domain: "biology",
      primary_representation: "BIOLOGICAL_STRUCTURE",
      secondary_representations: ["3D_ANIMATION", "CROSS_SECTION", "FLOWCHART"],
      fidelity_class: "CONCEPTUAL_ILLUSTRATION",
      prefers_3d: true,
      why_3d_or_2d: "3D chloroplast cutaway separates thylakoid grana stacks (light-dependent reactions) from stroma (Calvin cycle) with ATP/NADPH carriers.",
      composition_pattern: "SEQUENTIAL_PROCESS",
      default_style: "NATURALISTIC_SCIENTIFIC",
      visual_objectives: [
        "Show chloroplast cutaway distinguishing thylakoid grana and stroma",
        "Animate photon absorption, H2O photolysis releasing O2, and ATP/NADPH shuttles",
        "Animate carbon fixation in the stroma Calvin cycle (6CO2 + 6H2O -> C6H12O6 + 6O2)",
      ],
      scientific_constraints: [
        "Stoichiometry strictly 6 CO2 + 6 H2O -> C6H12O6 + 6 O2",
        "Released O2 originates from water photolysis (H2O), NOT from CO2",
      ],
      limitations: [
        "Schematic cellular scale (organelle vs molecule sizes not drawn to literal 1:1 physical ratio)",
        "CPU software 3D Z-buffer (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_thylakoid_grana", label: "Thylakoid Grana", role: "MAIN", color_hex: "#10b981", semantic_meaning: "Light-dependent reaction site" },
        { identity_key: "obj_atp_nadph", label: "ATP & NADPH Carriers", role: "SUPPORTING", color_hex: "#fbbf24", semantic_meaning: "Chemical energy shuttle" },
        { identity_key: "obj_calvin_ring", label: "Calvin Cycle (Stroma)", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Carbon fixation cycle" },
      ],
    };
  }

  if (/backprop|neural network|gradient descent|mang no ron|mạng nơ-ron/.test(t)) {
    return {
      m44_builder_id: "m44_neural_backprop_3d",
      concept_id: "neural_learning",
      domain: "computer_science",
      primary_representation: "ALGORITHM_SIMULATION",
      secondary_representations: ["3D_ANIMATION", "GRAPH", "DATA_VISUALIZATION"],
      fidelity_class: "QUANTITATIVE_SIMULATION",
      prefers_3d: true,
      why_3d_or_2d: "3D layered neural graph separates forward activation flow, backward chain-rule gradient propagation, weight updates, and descending MSE loss bar.",
      composition_pattern: "CAUSE_AND_EFFECT",
      default_style: "FUTURISTIC_EDUCATIONAL",
      visual_objectives: [
        "Visualize Input -> Hidden -> Output layer topology and forward activation pass",
        "Compute scalar loss L and propagate reverse chain-rule gradients dL/dw",
        "Show weight updates w <- w - eta*(dL/dw) driving MSE loss downward",
      ],
      scientific_constraints: [
        "Backpropagation applies the multivariable chain rule to compute exact partial derivatives dL/dw",
        "Gradient descent on non-convex surfaces does not guarantee a global minimum",
      ],
      limitations: [
        "Small toy MLP network used for clarity instead of billion-parameter architectures",
        "CPU software 3D Z-buffer (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_nn_layers", label: "Neural Network Layers", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Input/Hidden/Output neurons" },
        { identity_key: "obj_grad_pulses", label: "Backprop Gradient Flow", role: "MAIN", color_hex: "#fb7185", semantic_meaning: "Reverse chain-rule derivatives" },
        { identity_key: "obj_mse_bar", label: "MSE Loss Meter", role: "SUPPORTING", color_hex: "#34d399", semantic_meaning: "Objective function magnitude" },
      ],
    };
  }

  if (/molecular orbital|orbital|lcao|bonding|antibonding|sigma\*|wavefunction/.test(t)) {
    return {
      m44_builder_id: "m44_molecular_orbitals_2d",
      concept_id: "molecular_orbitals",
      domain: "chemistry",
      primary_representation: "MOLECULAR_MODEL",
      secondary_representations: ["2D_ANIMATION", "DIAGRAM", "COMPARISON_VIEW"],
      fidelity_class: "CONCEPTUAL_ILLUSTRATION",
      prefers_3d: false,
      why_3d_or_2d: "2D analytical wavefunction slice + side-by-side MO energy diagram communicates constructive (sigma) vs destructive (sigma* nodal plane) interference with maximal clarity and zero 3D occlusion.",
      composition_pattern: "BEFORE_AND_AFTER_COMPARISON",
      default_style: "MOLECULAR_VISUALIZATION",
      visual_objectives: [
        "Show two atomic 1s wavefunctions psi_A and psi_B approaching each other",
        "Compare constructive overlap (sigma bonding) vs destructive overlap (sigma* antibonding with nodal plane)",
        "Link orbital overlap to MO energy splitting and bond order (H2 BO=1 vs He2 BO=0)",
      ],
      scientific_constraints: [
        "Orbitals represent probability density |psi|^2, NOT classical planetary tracks",
        "Bond order = 0.5 * (N_bonding - N_antibonding); LCAO-MO is a single-electron basis approximation",
      ],
      limitations: [
        "2D nodal cross-section of 3D probability density cloud",
        "Qualitative LCAO energy splitting rather than full ab-initio Hartree-Fock/DFT solve",
      ],
      core_objects: [
        { identity_key: "obj_ao_1s", label: "Atomic 1s Orbitals", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Component atomic wavefunctions" },
        { identity_key: "obj_sigma_bonding", label: "Sigma Bonding (psi_A + psi_B)", role: "MAIN", color_hex: "#34d399", semantic_meaning: "Constructive electron density" },
        { identity_key: "obj_sigma_antibonding", label: "Sigma* Antibonding (Nodal Plane)", role: "SUPPORTING", color_hex: "#fb7185", semantic_meaning: "Destructive interference & node" },
      ],
    };
  }

  if (/projectile|parabol|nem xien|ném xiên|trajectory/.test(t)) {
    return {
      m44_builder_id: "m44_projectile_motion_3d",
      concept_id: "projectile_motion",
      domain: "physics",
      primary_representation: "PHYSICAL_SIMULATION",
      secondary_representations: ["3D_ANIMATION", "VECTOR_FIELD", "GRAPH"],
      fidelity_class: "QUANTITATIVE_SIMULATION",
      prefers_3d: true,
      why_3d_or_2d: "3D spatial arena cleanly separates parabolic trajectory, ground-projected shadow, and live velocity/acceleration vector arrows (v, vx, vy, g).",
      composition_pattern: "MULTI_OBJECT_INTERACTION",
      default_style: "TECHNICAL_VISUALIZATION",
      visual_objectives: [
        "Plot exact parabolic trajectory x(t)=v0*cos(theta)*t, y(t)=v0*sin(theta)*t - 0.5*g*t^2",
        "Display decomposed velocity vectors (constant vx, linearly changing vy) and constant downward g",
        "Show kinetic-to-potential energy exchange while total mechanical energy E remains constant (vacuum model)",
      ],
      scientific_constraints: [
        "Horizontal acceleration a_x = 0 and vertical acceleration a_y = -g = -9.81 m/s^2 in vacuum",
        "Explicitly disclose idealization: neglects air drag, wind, and Earth curvature",
      ],
      limitations: [
        "Ideal vacuum point-mass model (zero aerodynamic drag)",
        "CPU software 3D Z-buffer (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_projectile_mass", label: "Projectile Sphere", role: "MAIN", color_hex: "#f97316", semantic_meaning: "Point mass trajectory state" },
        { identity_key: "obj_velocity_vectors", label: "Velocity Arrows (v, vx, vy)", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Instantaneous kinematics" },
        { identity_key: "obj_gravity_vector", label: "Gravity Vector g", role: "SUPPORTING", color_hex: "#f43f5e", semantic_meaning: "Constant downward acceleration" },
      ],
    };
  }

  if (/merge sort|mergesort|sap xep tron|sắp xếp trộn/.test(t)) {
    return {
      m44_builder_id: "m44_merge_sort_2d",
      concept_id: "merge_sort",
      domain: "algorithms",
      primary_representation: "ALGORITHM_SIMULATION",
      secondary_representations: ["2D_ANIMATION", "FLOWCHART", "COMPARISON_VIEW"],
      fidelity_class: "QUANTITATIVE_SIMULATION",
      prefers_3d: false,
      why_3d_or_2d: "2D deterministic recursion tree + bar array state board makes subarray splits, pairwise comparisons, and O(n log n) merge ordering immediately legible with zero perspective distortion.",
      composition_pattern: "PROGRESSIVE_DISCLOSURE",
      default_style: "SCIENTIFIC_MINIMALISM",
      visual_objectives: [
        "Show recursive top-down splitting down to single-element base cases",
        "Highlight pairwise two-pointer comparisons during bottom-up merging",
        "Confirm final sorted output [3, 9, 10, 27, 38, 43, 82] with O(n log n) time & O(n) auxiliary space",
      ],
      scientific_constraints: [
        "Merge Sort maintains stability and worst-case O(n log n) comparisons with O(n) auxiliary space",
        "Every comparison step must reflect the exact deterministic array state",
      ],
      limitations: [
        "7-element array demonstrated for crisp label readability on mobile & desktop screens",
      ],
      core_objects: [
        { identity_key: "obj_array_bars", label: "Active Array Bars", role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Current subarray values" },
        { identity_key: "obj_split_tree", label: "Recursion Tree Hierarchy", role: "SUPPORTING", color_hex: "#a855f7", semantic_meaning: "Divide-and-conquer depth" },
        { identity_key: "obj_merge_pointers", label: "Left/Right Merge Pointers", role: "MAIN", color_hex: "#fbbf24", semantic_meaning: "Active comparison indices" },
      ],
    };
  }

  if (/electromagnetic induction|faraday|lenz|cam ung dien tu|cảm ứng điện từ|magnetic flux/.test(t)) {
    return {
      m44_builder_id: "m44_em_induction_3d",
      concept_id: "electromagnetic_induction",
      domain: "physics",
      primary_representation: "PHYSICAL_SIMULATION",
      secondary_representations: ["3D_ANIMATION", "VECTOR_FIELD", "GRAPH"],
      fidelity_class: "QUANTITATIVE_SIMULATION",
      prefers_3d: true,
      why_3d_or_2d: "3D coaxial bar magnet moving through a multi-turn copper solenoid visually couples changing magnetic flux Phi(t) to induced EMF epsilon = -N*dPhi/dt and Lenz's opposing field.",
      composition_pattern: "CAUSE_AND_EFFECT",
      default_style: "TECHNICAL_VISUALIZATION",
      visual_objectives: [
        "Show magnetic field & flux linkage through an N-turn conducting solenoid",
        "Demonstrate that stationary magnets induce zero EMF while changing flux drives current",
        "Visualize Lenz's law sign reversal opposing the flux change (energy conservation)",
      ],
      scientific_constraints: [
        "Strictly enforces epsilon = -N * dPhi/dt at every evaluated timestamp",
        "Negative sign reflects Lenz's law and conservation of energy",
      ],
      limitations: [
        "Lumped quasi-static coil approximation (neglects radiation/parasitic capacitance)",
        "CPU software 3D Z-buffer (non-PBR)",
      ],
      core_objects: [
        { identity_key: "obj_bar_magnet", label: "Oscillating Bar Magnet", role: "MAIN", color_hex: "#ef4444", semantic_meaning: "Moving magnetic dipole" },
        { identity_key: "obj_solenoid_coil", label: "N-Turn Copper Solenoid", role: "MAIN", color_hex: "#f59e0b", semantic_meaning: "Conducting flux loop" },
        { identity_key: "obj_flux_emf_bars", label: "Live Flux Phi & EMF Meters", role: "SUPPORTING", color_hex: "#22d3ee", semantic_meaning: "Real-time Faraday quantities" },
      ],
    };
  }

  // Honest general STEM fallback
  const fallbackRep: M75Representation =
    domain === "mathematics"
      ? "MATHEMATICAL_PLOT"
      : domain === "biology"
        ? "BIOLOGICAL_STRUCTURE"
        : domain === "chemistry"
          ? "MOLECULAR_MODEL"
          : domain === "algorithms" || domain === "computer_science"
            ? "ALGORITHM_SIMULATION"
            : domain === "astronomy"
              ? "SPATIAL_VISUALIZATION"
              : "DIAGRAM";

  return {
    m44_builder_id: "m44_generic_domain_2d",
    concept_id: explanation.core_concepts[0]?.concept_id || "generic_concept",
    domain,
    primary_representation: fallbackRep,
    secondary_representations: ["2D_ANIMATION", "DIAGRAM", "TEXT_CARD"],
    fidelity_class: "CONCEPTUAL_ILLUSTRATION",
    prefers_3d: false,
    why_3d_or_2d: "Simplest accurate 2D diagram/plot selected because 3D geometry is not required to clarify this topic.",
    composition_pattern: "PROGRESSIVE_DISCLOSURE",
    default_style: "SCIENTIFIC_MINIMALISM",
    visual_objectives: explanation.learning_objectives.slice(0, 3),
    scientific_constraints: explanation.uncertainty_notes.length
      ? [...explanation.uncertainty_notes]
      : ["Disclose model assumptions and boundaries clearly."],
    limitations: [...explanation.limitations],
    core_objects: [
      { identity_key: "obj_primary_concept", label: topic.slice(0, 42), role: "MAIN", color_hex: "#38bdf8", semantic_meaning: "Core concept focus" },
      { identity_key: "obj_supporting_relation", label: "Governing Relationship", role: "SUPPORTING", color_hex: "#34d399", semantic_meaning: "Causal or mathematical link" },
    ],
  };
}

export function buildRepresentationDecisions(opts: {
  explanation: ExplanationPlan;
  profile: M75DomainConceptVisualProfile;
  capabilities: M75RuntimeCapabilityReport;
  config?: M75CreateVisualConfig;
  effectiveUses3D: boolean;
}): M75RepresentationDecision[] {
  const pref = opts.config?.dimension_preference ?? "AUTO";
  const wants3D = pref === "3D" ? true : pref === "2D" ? false : opts.profile.prefers_3d;
  const allow3D = wants3D && opts.effectiveUses3D && opts.capabilities.true_3d_cpu_software_available;

  const concepts = opts.explanation.core_concepts.slice(0, 5);
  return concepts.map((c, idx) => {
    const isPrimary = idx === 0;
    const selected: M75Representation = isPrimary
      ? opts.profile.primary_representation
      : opts.profile.secondary_representations[idx % opts.profile.secondary_representations.length] ?? "DIAGRAM";

    const is3DRep = selected === "3D_ANIMATION" || (isPrimary && allow3D);
    const classification: M75Render3DClassification = is3DRep
      ? allow3D
        ? "TRUE_3D_RENDER"
        : "2D_RENDERED_3D_STYLE"
      : selected === "CROSS_SECTION" || selected === "SPATIAL_VISUALIZATION"
        ? "2.5D_LAYERED_COMPOSITION"
        : "PURE_2D";

    const capSupport =
      selected === "REAL_FOOTAGE"
        ? "UNSUPPORTED"
        : is3DRep && !opts.capabilities.true_3d_cpu_software_available
          ? "UNSUPPORTED"
          : "SUPPORTED";

    return {
      decision_id: `rep-${idx + 1}-${c.concept_id}`,
      concept_id: c.concept_id,
      concept_name: c.name,
      domain: opts.profile.domain,
      selected_representation: selected === "REAL_FOOTAGE" ? "DIAGRAM" : selected,
      fidelity_class: opts.profile.fidelity_class,
      render_3d_classification: classification,
      uses_3d: classification === "TRUE_3D_RENDER",
      capability_support: capSupport === "UNSUPPORTED" ? "PARTIAL" : capSupport,
      required_inputs: [`M7.4:${opts.explanation.explanation_id}`, `M4.2:${opts.profile.domain}/${opts.profile.concept_id}`],
      expected_output: `${classification} frame sequence via ${opts.profile.m44_builder_id}`,
      known_limitations: [...opts.profile.limitations],
      alternative_representation: opts.profile.secondary_representations[0] ?? "DIAGRAM",
      validation_requirements: [...opts.profile.scientific_constraints],
      rationale: {
        decision: `${selected} (${classification})`,
        reason: opts.profile.why_3d_or_2d,
        supporting_concept: c.name,
        evidence_or_explanation_ref: opts.explanation.explanation_id,
        capability_requirement: classification === "TRUE_3D_RENDER" ? "M4.4 CPU 3D Z-buffer (engine3d.ts)" : "M4.4 2D RGBA/SVG (engine2d.ts)",
        confidence_limitations: opts.capabilities.honest_3d_note,
        alternative_approach: `Fallback to ${opts.profile.secondary_representations[0] ?? "2D DIAGRAM"} preserving identical equations.`,
      },
    };
  });
}

const GRAMMAR_MAP_BY_LEVEL: Record<string, M75ShotGrammarBeat> = {
  L1_INTUITION: "ESTABLISH_SUBJECT",
  L2_CONCRETE_EXAMPLE: "SHOW_EXAMPLE",
  L3_MECHANISM: "ANIMATE_MECHANISM",
  L4_STRUCTURE: "HIGHLIGHT_COMPONENTS",
  L5_FORMALIZATION: "REVEAL_GOVERNING_PRINCIPLE",
  L6_APPLICATION: "SHOW_RELATIONSHIPS",
  L7_LIMITATIONS: "EXPLAIN_LIMITATIONS",
  L8_DEEP_CONNECTIONS: "SUMMARIZE_INSIGHT",
};

export function composeAdaptiveScenes(opts: {
  explanation: ExplanationPlan;
  profile: M75DomainConceptVisualProfile;
  style: M75VisualStyle;
  aspectRatio: M44AspectRatio;
  render3DClass: M75Render3DClassification;
  actualTimeline?: Array<{ segment_id: string; start_sec: number; end_sec: number; subtitle_id?: string }>;
}): M75SceneSpec[] {
  const theme = getDomainTheme(opts.profile.domain);
  const dims = opts.aspectRatio === "landscape_16x9" ? { w: 1920, h: 1080 } : opts.aspectRatio === "square_1x1" ? { w: 1080, h: 1080 } : { w: 1080, h: 1920 };
  const safeZones = computeSafeZones(dims.w, dims.h);

  let cursor = 0;
  const scenes: M75SceneSpec[] = [];

  for (let i = 0; i < opts.explanation.explanation_segments.length; i++) {
    const seg = opts.explanation.explanation_segments[i]!;
    const actual = opts.actualTimeline?.[i];
    const startSec = actual ? actual.start_sec : Number(cursor.toFixed(2));
    const endSec = actual ? actual.end_sec : Number((cursor + seg.estimated_duration).toFixed(2));
    const durSec = Number(Math.max(1.5, endSec - startSec).toFixed(2));
    cursor = endSec;

    const beat: M75ShotGrammarBeat =
      i === 0
        ? "INTRODUCE_QUESTION"
        : i === opts.explanation.explanation_segments.length - 1
          ? "SUMMARIZE_INSIGHT"
          : GRAMMAR_MAP_BY_LEVEL[seg.explanation_level] ?? "REVEAL_SYSTEM";

    const sceneId = `vscene-${i + 1}-${seg.explanation_level.toLowerCase()}`;

    // Progressive disclosure: introduce objects incrementally rather than dumping everything at once
    const visibleCount = Math.min(opts.profile.core_objects.length, i === 0 ? 1 : i === 1 ? 2 : opts.profile.core_objects.length);
    const activeObjects: M75SceneObjectSpec[] = opts.profile.core_objects.slice(0, visibleCount).map((obj, oi) => ({
      object_id: `${sceneId}-${obj.identity_key}`,
      identity_key: obj.identity_key,
      label: obj.label,
      role: obj.role,
      parent_id: oi === 0 ? null : `${sceneId}-${opts.profile.core_objects[0]!.identity_key}`,
      material_type: opts.render3DClass === "TRUE_3D_RENDER" ? (oi === 0 ? "GLOSSY" : "MATTE") : "MATTE",
      color_hex: obj.color_hex,
      semantic_meaning: obj.semantic_meaning,
      bounds_norm: {
        x: Number((0.12 + oi * 0.26).toFixed(2)),
        y: 0.24,
        w: 0.22,
        h: 0.26,
      },
      scale_note: opts.profile.fidelity_class === "CONCEPTUAL_ILLUSTRATION" ? "Schematic scale disclosed" : "Exact model coordinates",
    }));

    const mainObjects = activeObjects.filter((o) => o.role === "MAIN");
    const supportingObjects = activeObjects.filter((o) => o.role !== "MAIN");
    const prevKeys = i > 0 ? scenes[i - 1]!.main_objects.concat(scenes[i - 1]!.supporting_objects).map((o) => o.identity_key) : [];
    const continuityIds = activeObjects.map((o) => o.identity_key).filter((k) => prevKeys.includes(k));

    scenes.push({
      scene_id: sceneId,
      index: i,
      grammar_beat: beat,
      composition_pattern: i === 0 ? "SINGLE_OBJECT_EXPLANATION" : opts.profile.composition_pattern,
      purpose: seg.purpose,
      concept_id: seg.concept_id,
      concept_name: seg.key_message.slice(0, 72),
      start_sec: startSec,
      end_sec: endSec,
      duration_sec: durSec,
      background: { top_hex: theme.bgTop, bottom_hex: theme.bgBottom },
      main_objects: mainObjects,
      supporting_objects: supportingObjects,
      spatial_relationships: [
        `${mainObjects[0]?.label ?? "Primary subject"} anchored in clean visual stage above equation band`,
        ...(supportingObjects.length ? [`${supportingObjects[0]!.label} linked spatially without occluding primary focus`] : []),
      ],
      object_hierarchy: activeObjects.map((o) => ({ child_id: o.object_id, parent_id: o.parent_id })),
      text_and_labels: [
        {
          label_id: `${sceneId}-hdr`,
          text: seg.key_message.slice(0, 64),
          zone: "HEADER",
          font_size_px: 38,
          bounds_norm: { x: 0.06, y: 0.04, w: 0.88, h: 0.09 },
        },
        {
          label_id: `${sceneId}-eq`,
          text: seg.equation_ids.length ? `Formula ref: ${seg.equation_ids.join(", ")}` : seg.purpose.slice(0, 60),
          zone: "EQUATION",
          font_size_px: 28,
          bounds_norm: { x: 0.06, y: 0.66, w: 0.88, h: 0.14 },
        },
        {
          label_id: `${sceneId}-disc`,
          text: (opts.profile.limitations[0] ?? "Model assumptions disclosed.").slice(0, 80),
          zone: "DISCLAIMER",
          font_size_px: 20,
          bounds_norm: { x: 0.06, y: 0.81, w: 0.88, h: 0.045 },
        },
      ],
      visual_emphasis: [mainObjects[0]?.identity_key ?? "obj_primary_concept"],
      entry_state: i === 0 ? "Clean title frame establishing visual context" : `Carry-over continuity from ${scenes[i - 1]!.scene_id}`,
      exit_state: `Transition smoothly to ${seg.transition_to_next.slice(0, 70)}`,
      animation_sequence_ids: [],
      camera: {
        scene_id: sceneId,
        operation: "STATIC",
        start_sec: startSec,
        end_sec: endSec,
        zoom_start: 1.0,
        zoom_end: 1.0,
        pan_x_px: 0,
        pan_y_px: 0,
        orbit_deg: 0,
        educational_purpose: "Placeholder replaced by Camera Director",
        rationale: {
          decision: "STATIC",
          reason: "Pending Camera Director pass",
          supporting_concept: seg.concept_id,
          evidence_or_explanation_ref: seg.segment_id,
          capability_requirement: "M4.4 cameraDirector",
          confidence_limitations: "Deterministic rule",
          alternative_approach: "WIDE_SHOT",
        },
      },
      lighting_preset: opts.style,
      transition_in: i === 0 ? { kind: "FADE", duration_sec: 0.45 } : { kind: "DISSOLVE", duration_sec: 0.25 },
      transition_out: i === opts.explanation.explanation_segments.length - 1 ? { kind: "FADE", duration_sec: 0.45 } : { kind: "CUT", duration_sec: 0 },
      narration_alignment: {
        explanation_segment_id: seg.segment_id,
        narration_intent:
          typeof seg.narration_intent === "string"
            ? seg.narration_intent
            : `${seg.narration_intent.tone} (${seg.narration_intent.target_wpm} wpm)`,
        subtitle_segment_id: actual?.subtitle_id ?? `sub-${i + 1}`,
        timing_source: actual ? "ACTUAL_M43_TIMELINE" : "ESTIMATED_EXPLANATION_SEGMENT",
      },
      subtitle_safe_zone: safeZones.subtitleZone,
      scientific_constraints: [...opts.profile.scientific_constraints],
      render_3d_classification: opts.render3DClass,
      continuity_preserved_ids: continuityIds,
    });
  }

  return scenes;
}
