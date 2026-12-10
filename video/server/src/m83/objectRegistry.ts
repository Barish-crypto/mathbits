/**
 * M8.3 — Spatial Object Registry (Semantic Reusable Object Templates)
 *
 * Defines domain-accurate 2D/3D object templates across Cryptography, Neural Networks,
 * Biology, Physics, Astronomy, Engineering, and Algorithms.
 * Enforces strict domain isolation: e.g. biological objects are NEVER permitted in cryptographic scenes.
 */
import type { M83SpatialObjectTemplate } from "./types.js";

export const M83_SPATIAL_OBJECT_REGISTRY: Record<string, M83SpatialObjectTemplate> = {
  // ── CRYPTOGRAPHY / BLOCKCHAIN ─────────────────────────────────────────────
  crypto_data_block: {
    objectType: "crypto_data_block",
    displayName: "Cryptographic Data Block",
    domain: "cryptography",
    associatedConcepts: ["Blockchain", "Block Header", "Block Validation"],
    geometryKind: "cube",
    defaultProperties: { immutable: true },
    relationships: ["links_previous_hash", "contains_header"],
    allowedTransformations: ["translate", "highlight", "explode"],
    educationalExplanation: "Represents a block storing transaction data and cryptographic linkage to the previous block.",
    accuracyConstraints: ["Must link chronologically to previous block hash"],
  },
  crypto_block_header: {
    objectType: "crypto_block_header",
    displayName: "Block Header",
    domain: "cryptography",
    associatedConcepts: ["Block Header", "Merkle Root", "Nonce"],
    geometryKind: "cube",
    defaultProperties: { bytes: 80 },
    relationships: ["hashed_by_sha256", "embeds_nonce"],
    allowedTransformations: ["translate", "highlight", "explode"],
    educationalExplanation: "80-byte structured header (prevHash, Merkle root, timestamp, target, nonce) fed into double SHA-256.",
    accuracyConstraints: ["Changes to any header field change the resulting SHA-256 digest"],
  },
  crypto_nonce_counter: {
    objectType: "crypto_nonce_counter",
    displayName: "Nonce Counter",
    domain: "cryptography",
    associatedConcepts: ["Nonce", "Proof of Work"],
    geometryKind: "cylinder",
    defaultProperties: { bits: 32 },
    relationships: ["modifies_header"],
    allowedTransformations: ["rotate", "highlight", "translate"],
    educationalExplanation: "32-bit counter iterated by miners to search for a header hash below the difficulty target.",
    accuracyConstraints: ["Must reflect live nonce integer from real SHA-256 runtime"],
  },
  crypto_hash_output: {
    objectType: "crypto_hash_output",
    displayName: "SHA-256 Hash Output",
    domain: "cryptography",
    associatedConcepts: ["SHA-256", "Avalanche Effect"],
    geometryKind: "cube",
    defaultProperties: { digestBits: 256 },
    relationships: ["compared_against_target"],
    allowedTransformations: ["scale", "highlight", "translate"],
    educationalExplanation: "256-bit deterministic hexadecimal digest computed via SHA-256(SHA-256(header)).",
    accuracyConstraints: ["Must display real computed SHA-256 output, never random placeholders"],
  },
  crypto_target_threshold: {
    objectType: "crypto_target_threshold",
    displayName: "Difficulty Target Threshold",
    domain: "cryptography",
    associatedConcepts: ["Difficulty Target", "Block Validation"],
    geometryKind: "plane",
    defaultProperties: { comparison: "hash < target" },
    relationships: ["validates_hash_output"],
    allowedTransformations: ["translate", "highlight"],
    educationalExplanation: "Upper numeric boundary (leading zero hex digits) that a valid Proof-of-Work hash must fall below.",
    accuracyConstraints: ["Must declare simplified educational difficulty when < mainnet difficulty"],
  },

  // ── NEURAL NETWORKS ───────────────────────────────────────────────────────
  nn_neuron: {
    objectType: "nn_neuron",
    displayName: "Artificial Neuron",
    domain: "neural_networks",
    associatedConcepts: ["Neurons", "Biases", "Forward propagation"],
    geometryKind: "sphere",
    defaultProperties: { hasBias: true },
    relationships: ["weighted_synapse", "feeds_activation"],
    allowedTransformations: ["scale", "highlight", "explode"],
    educationalExplanation: "Computes weighted linear sum z = W·x + b and outputs post-activation value a = σ(z).",
    accuracyConstraints: ["Must correspond to real numeric neuron state in forward pass"],
  },
  nn_layer: {
    objectType: "nn_layer",
    displayName: "Neural Network Layer",
    domain: "neural_networks",
    associatedConcepts: ["Neural network layers", "Forward propagation"],
    geometryKind: "plane",
    defaultProperties: { layered: true },
    relationships: ["contains_neurons", "propagates_to_next_layer"],
    allowedTransformations: ["translate", "explode", "highlight"],
    educationalExplanation: "Groups neurons operating in parallel at the same depth of the network.",
    accuracyConstraints: ["Layer order must flow strictly Input -> Hidden -> Output"],
  },
  nn_weight_connection: {
    objectType: "nn_weight_connection",
    displayName: "Synaptic Weight Connection",
    domain: "neural_networks",
    associatedConcepts: ["Weights", "Forward propagation"],
    geometryKind: "tube",
    defaultProperties: { trainable: true },
    relationships: ["connects_neurons"],
    allowedTransformations: ["scale", "highlight"],
    educationalExplanation: "Scalar weight multiplying presynaptic activation before entering the postsynaptic neuron.",
    accuracyConstraints: ["Visual sign/thickness must reflect actual weight value"],
  },
  nn_activation_node: {
    objectType: "nn_activation_node",
    displayName: "Activation Function Node",
    domain: "neural_networks",
    associatedConcepts: ["Activation functions", "Nonlinearity"],
    geometryKind: "cube",
    defaultProperties: { function: "relu" },
    relationships: ["transforms_pre_activation"],
    allowedTransformations: ["rotate", "highlight", "scale"],
    educationalExplanation: "Applies a nonlinear transfer function (ReLU, Sigmoid, or Tanh) enabling deep feature learning.",
    accuracyConstraints: ["Must match the active activation function in the neural runtime"],
  },

  // ── BIOLOGY ───────────────────────────────────────────────────────────────
  bio_cell: {
    objectType: "bio_cell",
    displayName: "Biological Cell",
    domain: "biology",
    associatedConcepts: ["Cell", "Membrane", "Cytoplasm"],
    geometryKind: "sphere",
    defaultProperties: { eukaryotic: true },
    relationships: ["encloses_nucleus"],
    allowedTransformations: ["scale", "explode", "highlight"],
    educationalExplanation: "Fundamental structural and functional unit of living organisms bounded by a lipid bilayer membrane.",
    accuracyConstraints: ["Biological domain only"],
  },
  bio_nucleus: {
    objectType: "bio_nucleus",
    displayName: "Cell Nucleus",
    domain: "biology",
    associatedConcepts: ["Nucleus", "Genetic Material"],
    geometryKind: "sphere",
    defaultProperties: { housesDna: true },
    relationships: ["contained_in_cell", "houses_dna"],
    allowedTransformations: ["scale", "explode", "highlight"],
    educationalExplanation: "Membrane-bound organelle storing genomic DNA and coordinating gene transcription.",
    accuracyConstraints: ["Biological domain only"],
  },
  bio_dna_strand: {
    objectType: "bio_dna_strand",
    displayName: "DNA Sugar-Phosphate Backbone Node",
    domain: "biology",
    associatedConcepts: ["Double Helix", "Sugar-Phosphate Backbone", "Antiparallel Strands (5'->3')"],
    geometryKind: "sphere",
    defaultProperties: { helixHandedness: "right-handed" },
    relationships: ["covalent_backbone", "links_base_pair"],
    allowedTransformations: ["rotate", "explode", "highlight", "translate"],
    educationalExplanation: "Alternating deoxyribose sugar and phosphate groups forming the exterior antiparallel helix rails.",
    accuracyConstraints: ["Must maintain right-handed antiparallel helical geometry"],
  },
  bio_base_pair: {
    objectType: "bio_base_pair",
    displayName: "Complementary Nitrogenous Base Pair",
    domain: "biology",
    associatedConcepts: ["Base Pairs (A-T, G-C)", "Hydrogen Bonds"],
    geometryKind: "cylinder",
    defaultProperties: { pairingRule: "A-T / G-C" },
    relationships: ["bridges_antiparallel_strands"],
    allowedTransformations: ["rotate", "explode", "highlight"],
    educationalExplanation: "Complementary purine-pyrimidine rung (A pairs with T via 2 H-bonds; G pairs with C via 3 H-bonds).",
    accuracyConstraints: ["Only A-T and G-C canonical pairs permitted in normal B-DNA"],
  },

  // ── PHYSICS & ASTRONOMY ───────────────────────────────────────────────────
  phys_particle: {
    objectType: "phys_particle",
    displayName: "Physical Particle / Mass",
    domain: "physics",
    associatedConcepts: ["Mass", "Velocity", "Kinematics"],
    geometryKind: "sphere",
    defaultProperties: { massKg: 1 },
    relationships: ["acted_on_by_force"],
    allowedTransformations: ["translate", "orbit", "highlight"],
    educationalExplanation: "Point-mass body obeying Newtonian dynamics F = m·a.",
    accuracyConstraints: ["Mass must be strictly positive"],
  },
  phys_vector: {
    objectType: "phys_vector",
    displayName: "Physical Vector Arrow",
    domain: "physics",
    associatedConcepts: ["Force", "Velocity", "Acceleration"],
    geometryKind: "vector_arrow",
    defaultProperties: { directional: true },
    relationships: ["acts_on_particle"],
    allowedTransformations: ["rotate", "scale", "translate", "highlight"],
    educationalExplanation: "Directed arrow whose orientation shows vector direction and length encodes magnitude.",
    accuracyConstraints: ["Direction must match underlying physics equation"],
  },
  astro_star: {
    objectType: "astro_star",
    displayName: "Central Star (Sun)",
    domain: "astronomy",
    associatedConcepts: ["Sun", "Gravity"],
    geometryKind: "sphere",
    defaultProperties: { emissive: true },
    relationships: ["gravitationally_binds_planets"],
    allowedTransformations: ["rotate", "highlight", "scale"],
    educationalExplanation: "Central G-type main-sequence star containing 99.86% of the Solar System's mass.",
    accuracyConstraints: ["Must declare visual size/distance scale compression explicitly"],
  },
  astro_planet: {
    objectType: "astro_planet",
    displayName: "Orbiting Planet",
    domain: "astronomy",
    associatedConcepts: ["Planetary Orbits", "Kepler Orbital Period", "Ecliptic Plane"],
    geometryKind: "planet_ringed",
    defaultProperties: { keplerOrdered: true },
    relationships: ["orbits_star"],
    allowedTransformations: ["orbit", "rotate", "highlight", "explode"],
    educationalExplanation: "Celestial body orbiting the Sun with angular velocity ordered by Kepler's Third Law.",
    accuracyConstraints: ["Inner planets must complete orbits faster than outer planets"],
  },
  astro_orbit_ring: {
    objectType: "astro_orbit_ring",
    displayName: "Planetary Orbital Path",
    domain: "astronomy",
    associatedConcepts: ["Planetary Orbits", "Ecliptic Plane"],
    geometryKind: "ring",
    defaultProperties: { coplanar: true },
    relationships: ["guides_planet"],
    allowedTransformations: ["highlight"],
    educationalExplanation: "Closed gravitational trajectory traced by a planet around the central star.",
    accuracyConstraints: ["Explicit non-linear visual scale notice required"],
  },

  // ── ENGINEERING ───────────────────────────────────────────────────────────
  eng_gear: {
    objectType: "eng_gear",
    displayName: "Mechanical Gear",
    domain: "engineering",
    associatedConcepts: ["Torque", "Gear Ratio", "Angular Velocity"],
    geometryKind: "gear",
    defaultProperties: { teeth: 8 },
    relationships: ["meshes_with_gear", "mounted_on_shaft"],
    allowedTransformations: ["rotate", "explode", "highlight"],
    educationalExplanation: "Toothed wheel transmitting rotational torque and changing angular speed by gear ratio.",
    accuracyConstraints: ["Meshing gears must rotate in opposite directions"],
  },
  eng_shaft: {
    objectType: "eng_shaft",
    displayName: "Drive Shaft / Piston Linkage",
    domain: "engineering",
    associatedConcepts: ["Mechanical Linkage", "Power Transmission"],
    geometryKind: "cylinder",
    defaultProperties: { rigid: true },
    relationships: ["couples_motor_to_gear"],
    allowedTransformations: ["rotate", "translate", "explode", "highlight"],
    educationalExplanation: "Cylindrical mechanical shaft transmitting rotational power between components.",
    accuracyConstraints: ["Rigid body transformation only"],
  },

  // ── ALGORITHMS ────────────────────────────────────────────────────────────
  algo_grid_cell: {
    objectType: "algo_grid_cell",
    displayName: "Algorithm State / Grid Node",
    domain: "algorithms",
    associatedConcepts: ["Grid", "Open set", "Closed set", "Path reconstruction"],
    geometryKind: "card_2d",
    defaultProperties: { walkable: true },
    relationships: ["adjacent_neighbor"],
    allowedTransformations: ["highlight", "translate"],
    educationalExplanation: "Discrete state cell holding cost metrics g(n), h(n), and f(n) during graph search.",
    accuracyConstraints: ["Must synchronize exactly with algorithm runtime state"],
  },
};

export function listM83SpatialObjectTemplates(): M83SpatialObjectTemplate[] {
  return Object.values(M83_SPATIAL_OBJECT_REGISTRY);
}

export function getM83SpatialObjectTemplate(objectType: string): M83SpatialObjectTemplate | undefined {
  return M83_SPATIAL_OBJECT_REGISTRY[objectType];
}

/**
 * Enforces strict cross-domain object isolation (Section 6 & Section 10).
 * For example, biological templates must never appear in cryptography/blockchain scenes,
 * and neural network templates must never appear in DNA or Bitcoin scenes.
 */
export function isObjectDomainCompatible(
  sceneDomain: string,
  objectDomain: M83SpatialObjectTemplate["domain"]
): boolean {
  const d = sceneDomain.toLowerCase();
  if (d.includes("crypto") || d.includes("blockchain")) {
    return objectDomain === "cryptography" || objectDomain === "algorithms";
  }
  if (d.includes("artificial_intelligence") || d.includes("neural")) {
    return objectDomain === "neural_networks" || objectDomain === "algorithms";
  }
  if (d.includes("bio") || d.includes("genetics")) {
    return objectDomain === "biology";
  }
  if (d.includes("astro")) {
    return objectDomain === "astronomy" || objectDomain === "physics";
  }
  if (d.includes("physics")) {
    return objectDomain === "physics" || objectDomain === "astronomy" || objectDomain === "engineering";
  }
  if (d.includes("graph") || d.includes("evolution") || d.includes("computer")) {
    return objectDomain === "algorithms" || objectDomain === "neural_networks" || objectDomain === "cryptography";
  }
  return true;
}
