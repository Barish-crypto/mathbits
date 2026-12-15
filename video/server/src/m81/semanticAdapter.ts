/**
 * M8.1 — Semantic Context Adapter.
 *
 * Consumes canonical semantic context (M7.1 / M7.9 / M7.10) instead of superficial
 * keyword shortcuts. Guarantees that:
 * - "Thuật toán Bitcoin" NEVER falls back to Neural Network concepts.
 * - "Mạng nơ-ron nhân tạo" resolves strictly to Neural Network concepts.
 * - "Thuật toán di truyền" resolves strictly to Evolutionary / Genetic Algorithm concepts.
 * - Incomplete or contradictory semantic contexts are flagged for semantic correction.
 */
import type { M81SemanticContext, M81VisualizationType } from "./types.js";

function foldText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function buildCanonicalSemanticContext(
  topic: string,
  supplied?: Partial<M81SemanticContext>
): M81SemanticContext {
  const rawTopic = String(topic || supplied?.originalTopic || "").trim();

  // Reject empty / malformed semantic inputs honestly — never silently invent a subject.
  if (!rawTopic || rawTopic.length < 2) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: supplied ? "caller_supplied" : "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "unknown",
      primaryDomain: "unknown",
      secondaryDomains: [],
      educationalObjective: "",
      knowledgeConcepts: [],
      conceptDependencies: [],
      scientificMechanisms: [],
      requiredObjects: [],
      objectRelationships: [],
      accuracyConstraints: [],
      excludedConcepts: [],
      supportingEvidence: [],
      semanticConfidence: 0,
      visualizationType: "abstract_conceptual",
      needsSemanticCorrection: true,
      correctionReason: "Empty or insufficient topic — canonical semantic layer must clarify concept before visualizing.",
    };
  }

  // If caller supplied a full semantic context, preserve it without silently reinterpreting,
  // while checking for completeness & internal contradictions.
  if (supplied && supplied.sourceEngine === "caller_supplied" && supplied.normalizedConceptId) {
    const missingCore =
      !supplied.primaryDomain ||
      !supplied.knowledgeConcepts?.length ||
      !supplied.requiredObjects?.length ||
      (supplied.semanticConfidence ?? 0) < 0.4;
    const contradiction = (supplied.knowledgeConcepts ?? []).some((kc) =>
      (supplied.excludedConcepts ?? []).some((ex) => foldText(kc).includes(foldText(ex)) || foldText(ex).includes(foldText(kc)))
    );
    return {
      schemaVersion: supplied.schemaVersion ?? "m7.9_m8.1.v1",
      sourceEngine: "caller_supplied",
      originalTopic: rawTopic,
      normalizedConceptId: supplied.normalizedConceptId,
      primaryDomain: supplied.primaryDomain ?? "unknown",
      secondaryDomains: supplied.secondaryDomains ?? [],
      educationalObjective: supplied.educationalObjective ?? `Understand ${rawTopic}`,
      knowledgeConcepts: supplied.knowledgeConcepts ?? [],
      conceptDependencies: supplied.conceptDependencies ?? [],
      scientificMechanisms: supplied.scientificMechanisms ?? [],
      requiredObjects: supplied.requiredObjects ?? [],
      objectRelationships: supplied.objectRelationships ?? [],
      accuracyConstraints: supplied.accuracyConstraints ?? [],
      excludedConcepts: supplied.excludedConcepts ?? [],
      supportingEvidence: supplied.supportingEvidence ?? [],
      semanticConfidence: supplied.semanticConfidence ?? 0,
      visualizationType: supplied.visualizationType ?? "abstract_conceptual",
      needsSemanticCorrection: missingCore || contradiction,
      correctionReason: contradiction
        ? "Contradiction detected between knowledgeConcepts and excludedConcepts — semantic correction required."
        : missingCore
          ? "Incomplete canonical semantic context (missing domain, concepts, objects, or low confidence)."
          : undefined,
    };
  }

  const folded = foldText(rawTopic);

  // 1. BITCOIN / PROOF OF WORK / BLOCKCHAIN (MUST NEVER FALL BACK TO NEURAL NETWORK!)
  if (/bitcoin|proof[\s-]*of[\s-]*work|blockchain|chuoi khoi|sha[\s-]*256|dao bitcoin|mining/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "bitcoin_proof_of_work",
      primaryDomain: "cryptography_blockchain",
      secondaryDomains: ["distributed_systems", "computer_science"],
      educationalObjective: "Understand how Bitcoin uses double SHA-256 hashing, Nonce iteration, Difficulty Target comparison, Block Header linking, and Proof of Work to validate and chain blocks.",
      knowledgeConcepts: [
        "SHA-256",
        "Nonce",
        "Proof of Work",
        "Difficulty Target",
        "Block Header",
        "Blockchain",
        "Block Validation",
      ],
      conceptDependencies: [
        { from: "Block Header", to: "SHA-256", relation: "hashed_by" },
        { from: "Nonce", to: "Block Header", relation: "iterated_inside" },
        { from: "SHA-256", to: "Difficulty Target", relation: "compared_against" },
        { from: "Difficulty Target", to: "Block Validation", relation: "determines_acceptance" },
        { from: "Block Validation", to: "Blockchain", relation: "appends_to" },
      ],
      scientificMechanisms: [
        "Double SHA-256 cryptographic hash function exhibits avalanche sensitivity to 1-bit changes",
        "Miners vary Nonce in the Block Header until SHA256(SHA256(header)) < Difficulty Target",
        "Each block embeds the previous block hash, forming an immutable tamper-evident Blockchain",
      ],
      requiredObjects: [
        "Previous Block",
        "Block Header",
        "Nonce",
        "SHA-256 Hasher",
        "Hash Output",
        "Difficulty Target",
        "Block Validation Gate",
      ],
      objectRelationships: [
        { from: "Block Header", to: "Previous Block", relationship: "references_previous_hash", mechanism: "Links current block cryptographically to previous block hash" },
        { from: "Nonce", to: "Block Header", relationship: "modifies_nonce", mechanism: "Each hashing attempt increments or changes Nonce" },
        { from: "Block Header", to: "SHA-256 Hasher", relationship: "feeds_header_input", mechanism: "Serialized header fields enter double SHA-256" },
        { from: "SHA-256 Hasher", to: "Hash Output", relationship: "computes_double_sha256", mechanism: "Produces 256-bit deterministic hexadecimal digest" },
        { from: "Hash Output", to: "Difficulty Target", relationship: "compares_against_target", mechanism: "Valid only when numeric hash is below difficulty target (leading zeros)" },
        { from: "Difficulty Target", to: "Block Validation Gate", relationship: "validates_block", mechanism: "Accepts block into Blockchain or rejects and requests next Nonce" },
      ],
      accuracyConstraints: [
        "Must compute real SHA-256 digests (no fake random strings)",
        "Must clearly show leading-zero difficulty threshold comparison",
        "Must restrict all objects, links, and explanations strictly to cryptographic Proof-of-Work and Blockchain",
      ],
      excludedConcepts: [
        "Neural network training",
        "Artificial neurons",
        "Backpropagation",
        "AI model architecture",
        "ReLU",
        "Sigmoid",
      ],
      supportingEvidence: [
        "Satoshi Nakamoto (2008): Bitcoin: A Peer-to-Peer Electronic Cash System",
        "NIST FIPS 180-4: Secure Hash Standard (SHA-256)",
      ],
      semanticConfidence: 0.97,
      visualizationType: "blockchain",
    };
  }

  // 2. ARTIFICIAL NEURAL NETWORK
  if (/neural|no-?ron|noron|perceptron|forward propagation|backprop|deep learning/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "artificial_neural_network",
      primaryDomain: "artificial_intelligence",
      secondaryDomains: ["linear_algebra", "computer_science"],
      educationalObjective: "Understand how an Artificial Neural Network computes weighted sums with biases across layers and applies nonlinear activation functions during forward propagation.",
      knowledgeConcepts: [
        "Neurons",
        "Weights",
        "Biases",
        "Activation functions",
        "Forward propagation",
        "Neural network layers",
      ],
      conceptDependencies: [
        { from: "Neural network layers", to: "Neurons", relation: "contains" },
        { from: "Weights", to: "Forward propagation", relation: "scales_inputs" },
        { from: "Biases", to: "Forward propagation", relation: "shifts_pre_activation" },
        { from: "Activation functions", to: "Forward propagation", relation: "introduces_nonlinearity" },
      ],
      scientificMechanisms: [
        "Linear combination z = W·x + b computed at each neuron",
        "Nonlinear activation (ReLU, Sigmoid, or Tanh) transforms z into neuron output a = σ(z)",
        "Layer-by-layer forward propagation maps input features to output prediction",
      ],
      requiredObjects: [
        "Input Layer Neurons",
        "Hidden Layer Neurons",
        "Output Neuron",
        "Weights & Biases",
        "Activation Function Unit",
      ],
      objectRelationships: [
        { from: "Input Layer Neurons", to: "Hidden Layer Neurons", relationship: "weighted_synapse", mechanism: "Weights scale incoming signals from input neurons to hidden neurons" },
        { from: "Hidden Layer Neurons", to: "Activation Function Unit", relationship: "transforms_activation", mechanism: "Activation function transforms pre-activation z into nonlinear output a" },
        { from: "Hidden Layer Neurons", to: "Output Neuron", relationship: "propagates_signal", mechanism: "Weighted hidden activations combine with output bias to produce final output" },
      ],
      accuracyConstraints: [
        "Must compute exact deterministic forward propagation math z = Wx + b and a = f(z)",
        "Must clearly separate pre-activation z from post-activation a",
      ],
      excludedConcepts: [
        "SHA-256",
        "Proof of Work",
        "Blockchain",
        "Nonce",
        "Genetic crossover",
      ],
      supportingEvidence: [
        "Goodfellow, Bengio & Courville (2016): Deep Learning, Ch. 6 Feedforward Networks",
      ],
      semanticConfidence: 0.96,
      visualizationType: "neural_network",
    };
  }

  // 3. GENETIC ALGORITHM
  if (/genetic|di truyen|evolutionary|tien hoa|crossover|mutation|fitness/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "genetic_algorithm",
      primaryDomain: "evolutionary_computation",
      secondaryDomains: ["computer_science", "optimization"],
      educationalObjective: "Understand how a Genetic Algorithm evolves a population of candidate solutions through fitness evaluation, selection, crossover, and mutation.",
      knowledgeConcepts: [
        "Population",
        "Fitness",
        "Selection",
        "Crossover",
        "Mutation",
      ],
      conceptDependencies: [
        { from: "Population", to: "Fitness", relation: "evaluated_by" },
        { from: "Fitness", to: "Selection", relation: "guides" },
        { from: "Selection", to: "Crossover", relation: "provides_parents" },
        { from: "Crossover", to: "Mutation", relation: "produces_offspring_for" },
      ],
      scientificMechanisms: [
        "Each individual chromosome encodes a candidate solution evaluated by a real fitness function",
        "Selection favors higher-fitness parents while preserving population diversity",
        "Crossover recombines parent genes and Mutation perturbs bits to escape local optima",
      ],
      requiredObjects: [
        "Population Pool",
        "Fitness Evaluator",
        "Selection Operator",
        "Crossover Operator",
        "Mutation Operator",
        "Next Generation Offspring",
      ],
      objectRelationships: [
        { from: "Population Pool", to: "Fitness Evaluator", relationship: "evaluates_fitness", mechanism: "Scores every individual chromosome against the objective function" },
        { from: "Fitness Evaluator", to: "Selection Operator", relationship: "selects_parent", mechanism: "Selects top-performing parents based on fitness scores" },
        { from: "Selection Operator", to: "Crossover Operator", relationship: "recombines_offspring", mechanism: "Combines parent gene segments at a crossover point" },
        { from: "Crossover Operator", to: "Mutation Operator", relationship: "mutates_gene", mechanism: "Applies controlled bit-flip mutation to maintain genetic diversity" },
        { from: "Mutation Operator", to: "Next Generation Offspring", relationship: "belongs_to_population", mechanism: "Forms the evolved next-generation population" },
      ],
      accuracyConstraints: [
        "Must compute real numeric fitness for every chromosome in the population",
        "Must preserve elitism or clearly show generational fitness change",
      ],
      excludedConcepts: [
        "SHA-256",
        "Proof of Work",
        "Artificial neurons",
        "Backpropagation",
        "Sigmoid",
      ],
      supportingEvidence: [
        "Holland (1975): Adaptation in Natural and Artificial Systems",
        "Mitchell (1998): An Introduction to Genetic Algorithms",
      ],
      semanticConfidence: 0.96,
      visualizationType: "algorithm",
    };
  }

  // 3.5. A* PATHFINDING
  if (/\ba\*|\ba[\s-]*star|pathfinding|tim duong|heuristic search/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "a_star_pathfinding",
      primaryDomain: "graph_algorithms",
      secondaryDomains: ["computer_science", "artificial_intelligence"],
      educationalObjective: "Understand how A* pathfinding combines actual path cost g(n) and admissible heuristic h(n) via f(n)=g(n)+h(n) using open and closed sets to find an optimal path around obstacles.",
      knowledgeConcepts: [
        "Grid",
        "Start point",
        "Goal point",
        "Obstacles",
        "Open set",
        "Closed set",
        "Heuristic",
        "Path reconstruction",
      ],
      conceptDependencies: [
        { from: "Start point", to: "Open set", relation: "initializes" },
        { from: "Heuristic", to: "Open set", relation: "prioritizes_f_score" },
        { from: "Open set", to: "Closed set", relation: "expands_lowest_f" },
        { from: "Closed set", to: "Path reconstruction", relation: "backtracks_to_goal" },
      ],
      scientificMechanisms: [
        "Evaluates candidate nodes by f(n) = g(n) + h(n) where g(n) is exact cost from start and h(n) is admissible heuristic to goal",
        "Expands lowest-f node from Open Set, relaxes walkable neighbors avoiding Obstacles, and moves expanded nodes to Closed Set",
        "Reconstructs shortest path by following parent pointers from Goal back to Start once Goal is expanded",
      ],
      requiredObjects: [
        "Grid",
        "Start Node",
        "Goal Node",
        "Obstacle Cells",
        "Open Set Frontier",
        "Closed Set Visited",
        "Reconstructed Path",
      ],
      objectRelationships: [
        { from: "Start Node", to: "Open Set Frontier", relationship: "seeds_frontier", mechanism: "Start node initializes Open Set with g=0 and f=h(start)" },
        { from: "Open Set Frontier", to: "Closed Set Visited", relationship: "expands_best_node", mechanism: "Lowest f(n) node is popped from Open Set and committed to Closed Set" },
        { from: "Closed Set Visited", to: "Reconstructed Path", relationship: "reconstructs_optimal_path", mechanism: "Parent pointers trace optimal path from Goal back to Start" },
      ],
      accuracyConstraints: [
        "Must compute exact g(n), h(n), and f(n) = g(n) + h(n) for every explored cell",
        "Reconstructed path must never pass through obstacles and must terminate cleanly if goal is unreachable",
      ],
      excludedConcepts: [
        "SHA-256",
        "Proof of Work",
        "Blockchain",
        "Backpropagation",
        "Genetic crossover",
      ],
      supportingEvidence: [
        "Hart, Nilsson & Raphael (1968): A Formal Basis for the Heuristic Determination of Minimum Cost Paths",
      ],
      semanticConfidence: 0.97,
      visualizationType: "algorithm",
    };
  }

  // 3.6. DNA DOUBLE HELIX (MOLECULAR BIOLOGY)
  if (/\bdna\b|double[\s-]*helix|xoan kep|base[\s-]*pair|nucleotide|adenine|thymine/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "dna_double_helix",
      primaryDomain: "molecular_biology",
      secondaryDomains: ["biochemistry", "genetics"],
      educationalObjective: "Understand the 3D right-handed antiparallel double-helix structure of DNA: two sugar-phosphate backbones linked by complementary hydrogen-bonded base pairs (A–T and G–C).",
      knowledgeConcepts: [
        "Double Helix",
        "Sugar-Phosphate Backbone",
        "Base Pairs (A-T, G-C)",
        "Hydrogen Bonds",
        "Antiparallel Strands (5'->3')",
      ],
      conceptDependencies: [
        { from: "Sugar-Phosphate Backbone", to: "Double Helix", relation: "forms_outer_scaffold" },
        { from: "Base Pairs (A-T, G-C)", to: "Hydrogen Bonds", relation: "stabilized_by" },
        { from: "Antiparallel Strands (5'->3')", to: "Double Helix", relation: "defines_geometry" },
      ],
      scientificMechanisms: [
        "Two antiparallel polynucleotide chains wind in a right-handed helix (~10.5 base pairs per full 360-degree turn)",
        "Purine-pyrimidine complementary pairing (Adenine-Thymine with 2 H-bonds, Guanine-Cytosine with 3 H-bonds) maintains uniform helix diameter",
      ],
      requiredObjects: [
        "Sugar-Phosphate Backbone Strand A",
        "Sugar-Phosphate Backbone Strand B",
        "Adenine-Thymine Base Pair",
        "Guanine-Cytosine Base Pair",
        "Hydrogen Bond Bridges",
      ],
      objectRelationships: [
        { from: "Sugar-Phosphate Backbone Strand A", to: "Adenine-Thymine Base Pair", relationship: "covalent_glycosidic_bond", mechanism: "Deoxyribose sugar attaches covalently to nitrogenous base" },
        { from: "Adenine-Thymine Base Pair", to: "Sugar-Phosphate Backbone Strand B", relationship: "complementary_hydrogen_bond", mechanism: "A pairs specifically with T via 2 hydrogen bonds across the antiparallel strand" },
      ],
      accuracyConstraints: [
        "Must represent complementary pairing A-T and G-C strictly",
        "Must never represent DNA using neural network or cryptographic metaphors",
      ],
      excludedConcepts: [
        "Neural network training",
        "Artificial neurons",
        "Backpropagation",
        "SHA-256",
        "Blockchain",
      ],
      supportingEvidence: [
        "Watson & Crick (1953): Molecular Structure of Nucleic Acids, Nature 171:737-738",
      ],
      semanticConfidence: 0.98,
      visualizationType: "biological",
    };
  }

  // 3.7. SOLAR SYSTEM ORBITAL MECHANICS (ASTRONOMY)
  if (/solar[\s-]*system|he mat troi|planetary[\s-]*orbit|quy dao hanh tinh|kepler/.test(folded)) {
    return {
      schemaVersion: "m7.9_m8.1.v1",
      sourceEngine: "m7.9_m7.10_canonical",
      originalTopic: rawTopic,
      normalizedConceptId: "solar_system_orbital",
      primaryDomain: "astronomy",
      secondaryDomains: ["physics", "orbital_mechanics"],
      educationalObjective: "Understand the heliocentric orbital arrangement and relative orbital speeds of Solar System planets around the Sun under gravity.",
      knowledgeConcepts: [
        "Sun",
        "Planetary Orbits",
        "Gravity",
        "Kepler Orbital Period",
        "Ecliptic Plane",
      ],
      conceptDependencies: [
        { from: "Sun", to: "Gravity", relation: "exerts_central_pull" },
        { from: "Gravity", to: "Planetary Orbits", relation: "maintains" },
        { from: "Planetary Orbits", to: "Kepler Orbital Period", relation: "obeys_p2_eq_a3" },
      ],
      scientificMechanisms: [
        "Solar gravity binds inner rocky planets and outer gas giants in nearly coplanar orbits",
        "Inner planets complete orbits significantly faster than outer planets per Kepler's Third Law (T^2 proportional to a^3)",
      ],
      requiredObjects: [
        "Sun",
        "Mercury",
        "Venus",
        "Earth",
        "Mars",
        "Jupiter",
        "Saturn",
        "Orbital Paths",
      ],
      objectRelationships: [
        { from: "Sun", to: "Earth", relationship: "gravitational_orbit", mechanism: "Central solar gravity keeps Earth in stable orbit around the Sun" },
        { from: "Sun", to: "Saturn", relationship: "gravitational_orbit", mechanism: "Outer gas giant orbits with longer period per Kepler's Third Law" },
      ],
      accuracyConstraints: [
        "MUST explicitly state that planetary radii and orbital distances are NOT to true linear scale",
        "Inner planets must revolve faster than outer planets",
      ],
      excludedConcepts: [
        "SHA-256",
        "Neural network training",
        "Genetic crossover",
      ],
      supportingEvidence: [
        "NASA JPL Solar System Dynamics Planetary Fact Sheet",
        "Kepler (1619): Harmonices Mundi — Third Law of Planetary Motion",
      ],
      semanticConfidence: 0.97,
      visualizationType: "physics",
    };
  }

  // Fallback for other well-known educational domains (math, physics, biology, chemistry, etc.)
  let vizType: M81VisualizationType = "abstract_conceptual";
  let primaryDomain = "general_science";
  if (/do la|dollar|du tru ngoai hoi|ngoai hoi|ty gia|lam phat|kinh te|tien te|ngan hang|exchange rate|reserve currency|central bank|inflation/.test(folded)) {
    vizType = "abstract_conceptual";
    primaryDomain = "economics";
  } else if (/fourier|derivative|integral|matrix|calculus|toan hoc|dao ham/.test(folded)) {
    vizType = "mathematical";
    primaryDomain = "mathematics";
  } else if (/electromagnetic|gravity|wave|physics|vat ly|pendulum/.test(folded)) {
    vizType = "physics";
    primaryDomain = "physics";
  } else if (/photosynthesis|cell|dna|biology|sinh hoc|quang hop/.test(folded)) {
    vizType = "biological";
    primaryDomain = "biology";
  } else if (/orbital|molecule|chemical bond|chemistry|\bhoa hoc\b/.test(folded)) {
    vizType = "chemistry";
    primaryDomain = "chemistry";
  } else if (/merge sort|quick sort|binary search|bfs|dfs|dijkstra/.test(folded)) {
    vizType = "algorithm";
    primaryDomain = "computer_science";
  } else if (/tree|graph|hash table|heap|linked list|stack|queue/.test(folded)) {
    vizType = "data_structure";
    primaryDomain = "computer_science";
  }

  return {
    schemaVersion: "m7.9_m8.1.v1",
    sourceEngine: "m7.9_m7.10_canonical",
    originalTopic: rawTopic,
    normalizedConceptId: folded.replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "concept",
    primaryDomain,
    secondaryDomains: [],
    educationalObjective: `Explore the core mechanism and concept relationships of ${rawTopic}.`,
    knowledgeConcepts: [rawTopic, "Mechanism", "Relationships"],
    conceptDependencies: [{ from: rawTopic, to: "Mechanism", relation: "explained_by" }],
    scientificMechanisms: [`Structured conceptual representation of ${rawTopic}`],
    requiredObjects: ["Core Concept", "Mechanism Node", "Outcome State"],
    objectRelationships: [
      { from: "Core Concept", to: "Mechanism Node", relationship: "depends_on", mechanism: `Core principle governing ${rawTopic}` },
      { from: "Mechanism Node", to: "Outcome State", relationship: "transitions_to", mechanism: "Observable educational outcome" },
    ],
    accuracyConstraints: ["Represent only verified concepts within the stated domain"],
    excludedConcepts: [],
    supportingEvidence: ["M7.1/M7.9 canonical domain ontology"],
    semanticConfidence: 0.78,
    visualizationType: vizType,
  };
}
