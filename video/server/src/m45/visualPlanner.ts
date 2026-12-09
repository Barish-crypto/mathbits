/**
 * M4.5 Phase D — Intelligent Visual Planner.
 *
 * Selects the SIMPLEST accurate visual representation based on domain & concept type.
 * Never selects 3D merely for decoration; records explicit scientific constraints,
 * source model bindings, required assets, and honest capability status.
 */
import type { DomainId, DomainModel } from "../domains/types.js";
import type {
  M45CapabilityStatus,
  M45NarrativePlan,
  M45VariantType,
  M45VisualDecision,
  M45VisualMethod,
  M45VisualStrategyPlan,
} from "./types.js";

export interface DomainVisualCatalogEntry {
  domainId: DomainId;
  supportedStrategies: string[];
  modelBackingStatus: M45CapabilityStatus;
}

export const DOMAIN_VISUAL_STRATEGIES: Record<DomainId, DomainVisualCatalogEntry> = {
  mathematics: {
    domainId: "mathematics",
    supportedStrategies: ["graphs", "geometric_construction", "animated_equations", "coordinate_systems", "transformations", "vector_diagrams", "function_behavior"],
    modelBackingStatus: "IMPLEMENTED",
  },
  physics: {
    domainId: "physics",
    supportedStrategies: ["motion_simulation", "force_diagrams", "particle_systems", "energy_transformations", "spatial_models", "curved_spacetime_embedding_analogy"],
    modelBackingStatus: "IMPLEMENTED",
  },
  chemistry: {
    domainId: "chemistry",
    supportedStrategies: ["molecular_structures", "atomic_representations", "bond_visualization"],
    modelBackingStatus: "PARTIAL",
  },
  biology: {
    domainId: "biology",
    supportedStrategies: ["cells", "dna", "molecular_interactions", "biological_processes", "protein_synthesis"],
    modelBackingStatus: "IMPLEMENTED",
  },
  astronomy: {
    domainId: "astronomy",
    supportedStrategies: ["celestial_objects", "orbital_motion", "scale_comparisons"],
    modelBackingStatus: "PARTIAL",
  },
  computer_science: {
    domainId: "computer_science",
    supportedStrategies: ["algorithms", "data_structures", "memory_layouts", "neural_forward_pass"],
    modelBackingStatus: "PARTIAL",
  },
  algorithms: {
    domainId: "algorithms",
    supportedStrategies: ["step_by_step_state_boards", "complexity_duel_hud", "code_trace"],
    modelBackingStatus: "IMPLEMENTED",
  },
  engineering: {
    domainId: "engineering",
    supportedStrategies: ["mechanical_assemblies", "structural_diagrams", "system_simulations"],
    modelBackingStatus: "UNSUPPORTED",
  },
  geography: {
    domainId: "geography",
    supportedStrategies: ["maps", "terrain", "climate", "geographic_processes"],
    modelBackingStatus: "UNSUPPORTED",
  },
  economics: {
    domainId: "economics",
    supportedStrategies: ["supply_and_demand", "economic_flows", "time_series", "market_mechanisms"],
    modelBackingStatus: "UNSUPPORTED",
  },
};

export function planVisualStrategy(opts: {
  topic: string;
  model: DomainModel;
  narrative: M45NarrativePlan;
  variantType?: M45VariantType;
}): M45VisualStrategyPlan {
  const { model, narrative } = opts;
  const domainId = model.domainId;
  const conceptId = model.conceptId;
  const variant = opts.variantType ?? "scientific";
  const allSceneIds = narrative.scenes.map((s) => s.sceneId);
  const catalog = DOMAIN_VISUAL_STRATEGIES[domainId];

  if (catalog.modelBackingStatus === "UNSUPPORTED") {
    const decision: M45VisualDecision = {
      decisionId: `vis-${domainId}-${conceptId}`,
      conceptId,
      domainId,
      visualMethod: "unsupported_domain_placeholder",
      uses3D: false,
      simplicityJustification: "Domain has no verified M4.2 scientific model; refusing to fabricate visual geometry.",
      sceneIds: allSceneIds,
      sourceModel: "NONE",
      requiredAssets: [],
      animationMethod: "none",
      cameraStrategy: "static",
      scientificConstraints: ["Must not fabricate unverified domain visuals."],
      limitations: [`Domain "${domainId}" is UNSUPPORTED in M4.2–M4.5.`],
      capabilityStatus: "UNSUPPORTED",
    };
    return {
      topic: opts.topic,
      domainId,
      conceptId,
      primaryMethod: decision.visualMethod,
      uses3D: false,
      decisions: [decision],
    };
  }

  let visualMethod: M45VisualMethod = "2d_diagram_flow";
  let uses3D = false;
  let simplicityJustification = "2D diagrammatic clarity is sufficient without 3D overhead.";
  let animationMethod = "M4.4 2D RGBA + SVG keyframed motion";
  let cameraStrategy = "2D gentle zoom & pan focusing on active invariant";
  let requiredAssets = ["m44_scene_graph", "svg_keyframes", "truetype_vietnamese_hud"];

  if (domainId === "mathematics" && (conceptId === "derivative_tangent" || conceptId === "quadratic_function")) {
    visualMethod = conceptId === "derivative_tangent" ? "2d_geometric_construction" : "2d_coordinate_graph";
    uses3D = false; // Simplicity rule: 2D plane explains planar calculus far more clearly than decorative 3D!
    simplicityJustification =
      "Single-variable calculus f(x) and secant-to-tangent limits live natively on a 2D Euclidean plane; 3D would obscure slope Δy/Δx precision.";
    animationMethod =
      conceptId === "derivative_tangent"
        ? "Progressive curve draw-on + Δx→0 secant collapse triangle + tangent sweep"
        : "Progressive parabola draw-on + vertex/roots highlight + tangent sweep";
    cameraStrategy =
      variant === "cinematic"
        ? "Establishing wide → zoom-in close-up on P/Q collapse → tracking sweep"
        : "Stable Euclidean coordinate overview with subtle focus zoom on key point";
    requiredAssets = ["m44_scene_graph", "coordinate_grid_2d", "svg_keyframes", "truetype_hud"];
  } else if (domainId === "physics" && conceptId === "spacetime_curvature") {
    visualMethod = "3d_curved_manifold_analogy";
    uses3D = true;
    simplicityJustification =
      "Embedding curvature z(r) = -k/sqrt(r²+r_s²) requires a 3rd spatial depth axis so viewers can see gravity-well depression and curved geodesics clearly.";
    animationMethod = "M4.4 CPU 3D Z-buffer deformed spacetime wireframe + central mass + geodesic orbit trail";
    cameraStrategy =
      variant === "cinematic"
        ? "Dynamic 3D orbital dolly revealing well depth and deflected trajectory"
        : "High-angle 3D perspective overview prioritizing unambiguous grid curvature";
    requiredAssets = ["m44_scene_graph", "m44_scene_3d_grid", "svg_keyframes", "truetype_hud"];
  } else if (domainId === "mathematics" && conceptId === "fourier_series") {
    visualMethod = "3d_spatial_simulation";
    uses3D = true;
    simplicityJustification =
      "Separating individual harmonic waves (k=1, 3) along the depth Z-axis behind the foreground epicycle sum clarifies frequency decomposition.";
    animationMethod = "M4.4 CPU 3D Z-buffer rotating epicycles + synthesized square-wave partial sum + Z-layered harmonics";
    cameraStrategy = "High-angle 3D perspective revealing both epicycle circle sum and Z-separated harmonic layers";
    requiredAssets = ["m44_scene_graph", "m44_scene_3d_fourier", "svg_keyframes", "truetype_hud"];
  } else if (domainId === "physics" && (conceptId === "projectile_motion" || conceptId === "energy_conservation" || conceptId === "electromagnetic_induction")) {
    visualMethod = "3d_spatial_simulation";
    uses3D = true;
    simplicityJustification =
      conceptId === "electromagnetic_induction"
        ? "3D coaxial bar magnet translating through a multi-turn copper solenoid visually separates magnetic flux Φ(t) and Faraday EMF ε(t)."
        : conceptId === "energy_conservation"
          ? "3D parabolic track with synchronized background U, K, and invariant E pillars visually proves U + K = E without occluding the moving mass."
          : "3D perspective spatial arena separates projectile arc, ground-projected shadow, and velocity vectors (v, vx, vy, g) clearly.";
    animationMethod =
      conceptId === "electromagnetic_induction"
        ? "M4.4 CPU 3D Z-buffer solenoid coil + oscillating magnet + charge drift + live Φ/ε columns"
        : conceptId === "energy_conservation"
          ? "M4.4 3D Z-buffer frictionless curved track + rolling sphere + velocity tangent vector + live U/K/E energy bars"
          : "M4.4 3D Z-buffer projectile + planar ground shadow + 3D velocity vector arrows";
  } else if (domainId === "computer_science" && conceptId === "neural_learning") {
    visualMethod = "3d_spatial_simulation";
    uses3D = true;
    simplicityJustification =
      "3D layered network distinguishes forward activations, reverse backpropagation gradients, weight growth, and live MSE loss decay.";
    animationMethod = "M4.4 CPU 3D Z-buffer Input→Hidden→Output network + forward/backprop pulses + descending MSE bar";
    cameraStrategy = "Gentle 3D perspective orbit showcasing forward/backward gradient signal flow";
    requiredAssets = ["m44_scene_graph", "m44_scene_3d_nn", "svg_keyframes", "truetype_hud"];
    cameraStrategy = "3D side-perspective orbit tracking mechanical energy exchange";
    requiredAssets = ["m44_scene_graph", "m44_scene_3d_physics", "svg_keyframes", "truetype_hud"];
  } else if (domainId === "biology" && (conceptId === "protein_synthesis" || conceptId === "dna_replication" || conceptId === "photosynthesis")) {
    visualMethod = "3d_molecular_process";
    uses3D = true;
    simplicityJustification =
      conceptId === "photosynthesis"
        ? "3D chloroplast cutaway cleanly separates Thylakoid grana stacks (light reactions) from the Stroma Calvin cycle with animated ATP/NADPH carriers."
        : conceptId === "protein_synthesis"
          ? "3D spatial separation cleanly links nuclear DNA template, mRNA transcription ribbon, bi-lobed Ribosome, and emerging polypeptide beads."
          : "Helical twist and semi-conservative strand unzipping are inherently 3D molecular geometry.";
    animationMethod =
      conceptId === "photosynthesis"
        ? "M4.4 3D chloroplast grana stacks + incoming photons + H2O->O2 photolysis + ATP/NADPH shuttle + rotating Calvin cycle ring"
        : conceptId === "protein_synthesis"
          ? "M4.4 3D multi-stage Central Dogma animation (DNA → RNA Polymerase → mRNA → Ribosome → Polypeptide)"
          : "M4.4 3D rotating double helix + Helicase unzipping fork + complementary strand synthesis";
    cameraStrategy = "Front-angled 3D perspective with gentle sway to expose depth without disorienting labels";
    requiredAssets = ["m44_scene_graph", "m44_scene_3d_molecular", "svg_keyframes", "truetype_hud"];
  }

  const decision: M45VisualDecision = {
    decisionId: `vis-${domainId}-${conceptId}-${variant}`,
    conceptId,
    domainId,
    visualMethod,
    uses3D,
    simplicityJustification,
    sceneIds: allSceneIds,
    sourceModel: `M4.2:${domainId}/${conceptId}`,
    requiredAssets,
    animationMethod,
    cameraStrategy,
    scientificConstraints: [...model.assumptions],
    limitations: uses3D
      ? [
          "CPU software flat-shaded 3D Z-buffer (non-PBR, educational clarity only).",
          ...model.assumptions.slice(-1),
        ]
      : ["2D analytical projection; relies on exact model equations."],
    capabilityStatus: catalog.modelBackingStatus,
  };

  return {
    topic: opts.topic,
    domainId,
    conceptId,
    primaryMethod: visualMethod,
    uses3D,
    decisions: [decision],
  };
}
