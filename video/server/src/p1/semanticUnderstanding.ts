/**
 * P1 — Semantic Intelligence.
 *
 * Curated, typed semantic contracts for the P1 benchmark topics. The layer deliberately
 * refuses to invent a generic "concept" result: unsupported topics return null so M8.11
 * can continue with the existing M8.10 semantic pipeline and record P1 coverage as legacy.
 */
import type {
  P1Concept,
  P1Language,
  P1SemanticUnderstanding,
} from "./types.js";

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function languageOf(topic: string): P1Language {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(topic)
    ? "vi"
    : /[a-zA-Z]/.test(topic)
      ? "en"
      : "other";
}

function concept(
  id: string,
  name: string,
  definition: string,
  role: "core" | "supporting" | "misconception" = "core"
): P1Concept {
  return { id, name, definition, role };
}

interface CuratedSpec {
  normalizedTopic: string;
  primarySubject: string;
  domain: string;
  subdomain: string;
  concepts: P1Concept[];
  relatedConcepts: string[];
  dependencies: Array<{ from: string; to: string; relation: string }>;
  mechanisms: Array<{
    id: string;
    title: string;
    description: string;
    conceptIds: string[];
    causalChain: string[];
  }>;
  equations: Array<{
    id: string;
    expression: string;
    meaning: string;
    variables: string[];
  }>;
  learningObjective: string;
  misconceptions: string[];
  visualizable: string[];
  accuracy: string[];
  excluded: string[];
  ambiguities?: string[];
}

const specs: CuratedSpec[] = [
  {
    normalizedTopic: "bitcoin algorithm",
    primarySubject: "Bitcoin Proof-of-Work and blockchain block validation",
    domain: "cryptography",
    subdomain: "proof_of_work_hashing",
    concepts: [
      concept("sha256", "SHA-256", "A cryptographic hash function that maps arbitrary input to a fixed 256-bit digest; small input changes produce very different digests."),
      concept("block_header", "Block Header", "The header contains the previous block hash, merkle root, timestamp, difficulty target, and nonce."),
      concept("nonce", "Nonce", "A mutable header field miners change to search for a hash satisfying the difficulty target."),
      concept("difficulty_target", "Difficulty Target", "The threshold a block hash must be below; often expressed by a required number of leading zeros."),
      concept("proof_of_work", "Proof of Work", "A verifiable computational puzzle whose solution is cheap to check and expensive to find."),
      concept("blockchain", "Blockchain", "A chain of blocks where each block commits to the previous block hash, making retroactive change evident."),
      concept("block_validation", "Block Validation", "Nodes check the header, previous link, merkle root, proof-of-work target, and consensus rules before accepting a block."),
    ],
    relatedConcepts: ["Avalanche effect", "Merkle root", "Mining", "Network difficulty adjustment"],
    dependencies: [
      { from: "block_header", to: "sha256", relation: "is_hashed_by" },
      { from: "nonce", to: "block_header", relation: "is_inside" },
      { from: "sha256", to: "difficulty_target", relation: "is_compared_to" },
      { from: "difficulty_target", to: "proof_of_work", relation: "defines_success" },
      { from: "proof_of_work", to: "block_validation", relation: "supports" },
      { from: "block_validation", to: "blockchain", relation: "appends_to" },
    ],
    mechanisms: [
      {
        id: "double_sha256_header",
        title: "Double SHA-256 of the block header",
        description: "The header is serialized and hashed twice with SHA-256, producing a fixed 256-bit digest.",
        conceptIds: ["block_header", "sha256"],
        causalChain: ["Serialize header fields", "Apply SHA-256", "Apply SHA-256 again", "Compare digest to target"],
      },
      {
        id: "nonce_search",
        title: "Nonce search until the target is met",
        description: "Miners change the nonce and rehash until the numeric digest is below the difficulty target.",
        conceptIds: ["nonce", "block_header", "sha256", "difficulty_target"],
        causalChain: ["Choose nonce", "Hash header", "Compare digest to target", "Repeat if not below target"],
      },
      {
        id: "chain_and_validation",
        title: "Chain linkage and independent validation",
        description: "A block references the previous hash; nodes validate the proof-of-work and consensus rules before extending the chain.",
        conceptIds: ["blockchain", "block_validation", "proof_of_work", "difficulty_target"],
        causalChain: ["New block references previous hash", "Proof of work is checked", "Consensus rules are checked", "Block is appended if valid"],
      },
    ],
    equations: [
      {
        id: "double_sha256",
        expression: "digest = SHA256(SHA256(header))",
        meaning: "The block header is hashed twice to produce the proof-of-work digest.",
        variables: ["header", "digest"],
      },
      {
        id: "target_comparison",
        expression: "numeric(digest) < target",
        meaning: "A block is a valid proof-of-work candidate only when its digest is numerically below the difficulty target.",
        variables: ["digest", "target"],
      },
    ],
    learningObjective:
      "Explain how Bitcoin uses block headers, nonces, double SHA-256 hashing, difficulty targets, and block validation to secure and extend a blockchain.",
    misconceptions: [
      "SHA-256 is encryption and can be reversed to recover the header.",
      "Finding a valid hash means the miner has arbitrary control over the canonical chain.",
      "A valid proof-of-work alone is sufficient; nodes still enforce consensus and validity rules.",
    ],
    visualizable: [
      "Header fields and the nonce counter",
      "Double hashing producing a fixed-length digest",
      "Leading-zero / target comparison",
      "Blocks linked by previous-hash references",
    ],
    accuracy: [
      "Use real SHA-256 digests or a clearly labeled simulation; never invent random hashes as real digests.",
      "Show the target comparison and note that difficulty adjusts over time.",
      "Keep all objects and explanations inside Bitcoin/proof-of-work/blockchain; do not substitute neural networks or generic AI.",
      "State that full validation includes more rules than proof-of-work alone.",
    ],
    excluded: ["neural networks", "backpropagation", "dna", "gradient descent"],
    ambiguities: ["Network difficulty adjustment and mempool details are outside this video's scope."],
  },
  {
    normalizedTopic: "neural network forward propagation",
    primarySubject: "Feedforward neural network forward propagation",
    domain: "ai",
    subdomain: "feedforward_neural_networks",
    concepts: [
      concept("input_layer", "Input Layer", "The feature vector that enters the network."),
      concept("weights_biases", "Weights & Biases", "Learnable parameters that scale inputs and shift pre-activation values."),
      concept("weighted_sum", "Weighted Sum", "The linear combination z = W·x + b at a neuron."),
      concept("activation_function", "Activation Function", "A nonlinear function such as ReLU, sigmoid, or tanh applied to z."),
      concept("forward_propagation", "Forward Propagation", "Layer-by-layer computation from input to output using current weights."),
      concept("loss_function", "Loss Function", "A measure of output error used later by training, not by the forward pass itself."),
    ],
    relatedConcepts: ["ReLU", "Sigmoid", "Tanh", "Gradient descent", "Backpropagation"],
    dependencies: [
      { from: "input_layer", to: "weighted_sum", relation: "feeds" },
      { from: "weights_biases", to: "weighted_sum", relation: "scales_and_shifts" },
      { from: "weighted_sum", to: "activation_function", relation: "pre_activation" },
      { from: "activation_function", to: "forward_propagation", relation: "propagates" },
      { from: "forward_propagation", to: "loss_function", relation: "produces_output_for" },
    ],
    mechanisms: [
      {
        id: "linear_combination",
        title: "Neuron pre-activation",
        description: "Each neuron computes a weighted sum of its inputs plus a bias.",
        conceptIds: ["input_layer", "weights_biases", "weighted_sum"],
        causalChain: ["Receive inputs", "Multiply by weights", "Sum products", "Add bias"],
      },
      {
        id: "nonlinear_activation",
        title: "Nonlinear activation",
        description: "The activation function transforms z into a and introduces nonlinearity.",
        conceptIds: ["weighted_sum", "activation_function"],
        causalChain: ["Compute z", "Apply activation", "Produce a"],
      },
      {
        id: "layer_by_layer",
        title: "Layer-by-layer forward pass",
        description: "Activations from one layer become inputs to the next until an output is produced.",
        conceptIds: ["forward_propagation", "activation_function", "loss_function"],
        causalChain: ["Input layer", "Hidden layer activations", "Output layer", "Loss/error comparison"],
      },
    ],
    equations: [
      {
        id: "pre_activation",
        expression: "z = W·x + b",
        meaning: "The weighted sum of inputs plus bias.",
        variables: ["W", "x", "b", "z"],
      },
      {
        id: "activation",
        expression: "a = f(z)",
        meaning: "The neuron output after the activation function.",
        variables: ["a", "f", "z"],
      },
    ],
    learningObjective:
      "Explain how a feedforward neural network computes weighted sums, applies nonlinearities, and propagates values layer by layer during forward propagation.",
    misconceptions: [
      "Forward propagation is the same as training or learning.",
      "An activation function makes the network linear.",
      "Weights are set by the forward pass rather than learned by a later optimization process.",
    ],
    visualizable: [
      "Neurons, synapses, and layer boundaries",
      "Weighted signals and bias shifts",
      "Pre-activation z vs post-activation a",
      "Layer-by-layer data flow to an output",
    ],
    accuracy: [
      "Compute deterministic z = W·x + b and a = f(z) with a clear example.",
      "Separate pre-activation from post-activation.",
      "Do not claim the forward pass performs learning or weight updates.",
      "Keep the topic in AI/feedforward networks; do not substitute Bitcoin hashing or blockchain.",
    ],
    excluded: ["bitcoin", "sha256", "blockchain", "genetic crossover"],
    ambiguities: ["Specific network architecture and training algorithm are outside this video's scope."],
  },
  {
    normalizedTopic: "neutron star pulsar spin",
    primarySubject: "Neutron-star pulsars and their rotating magnetic beams",
    domain: "astronomy",
    subdomain: "pulsar_spin_and_magnetic_beams",
    concepts: [
      concept("neutron_star", "Neutron Star", "A city-sized remnant of a massive star, supported by neutron degeneracy pressure, with roughly solar-mass density."),
      concept("pulsar", "Pulsar", "A rotating magnetized neutron star whose observed beam can sweep past Earth."),
      concept("magnetic_axis", "Magnetic Axis", "The axis of the star's magnetic field, which can be tilted relative to the rotation axis."),
      concept("rotation_axis", "Rotation Axis", "The axis about which the neutron star rotates."),
      concept("lighthouse_beam", "Lighthouse Beam", "A visualization of two opposing beams sweeping across the sky as the star rotates."),
      concept("spin_down", "Spin-Down", "The gradual lengthening of a pulsar's rotation period as it loses rotational energy."),
      concept("magnetic_dipole_radiation", "Magnetic Dipole Radiation", "Rotating magnetic fields can radiate energy, carrying away rotational angular momentum."),
      concept("timing_pulsar", "Pulsar Timing", "Precise measurement of pulse arrival times is used to study rotation, gravity, and neutron-star interiors."),
    ],
    relatedConcepts: ["Crab Pulsar", "Millisecond pulsar", "Glitches", "Degeneracy pressure"],
    dependencies: [
      { from: "magnetic_axis", to: "lighthouse_beam", relation: "aligns_beam" },
      { from: "rotation_axis", to: "lighthouse_beam", relation: "sweeps_beam" },
      { from: "lighthouse_beam", to: "pulsar", relation: "produces_pulses" },
      { from: "magnetic_dipole_radiation", to: "spin_down", relation: "carries_energy" },
      { from: "spin_down", to: "timing_pulsar", relation: "changes_period" },
    ],
    mechanisms: [
      {
        id: "beam_sweep",
        title: "Rotating magnetic beams sweep past Earth",
        description: "If the magnetic and rotation axes are tilted, opposing beams sweep through space; Earth can detect periodic pulses when a beam crosses the line of sight.",
        conceptIds: ["neutron_star", "magnetic_axis", "rotation_axis", "lighthouse_beam", "pulsar"],
        causalChain: ["Magnetic field tilted to rotation", "Star rotates", "Beam sweeps", "Earth receives periodic pulses"],
      },
      {
        id: "spin_down_energy_loss",
        title: "Rotation energy loss spins the star down",
        description: "Magnetic dipole radiation and other losses carry away rotational energy, so the period gradually increases.",
        conceptIds: ["magnetic_dipole_radiation", "spin_down", "rotation_axis"],
        causalChain: ["Rotate", "Radiate energy", "Lose angular momentum", "Period lengthens"],
      },
      {
        id: "timing",
        title: "Pulsar timing measures rotation",
        description: "Precise arrival-time measurements reveal rotation period changes and allow tests of gravity and neutron-star structure.",
        conceptIds: ["timing_pulsar", "spin_down", "pulsar"],
        causalChain: ["Detect pulses", "Measure arrival times", "Fit rotation model", "Infer period/spin-down"],
      },
    ],
    equations: [
      {
        id: "period_frequency",
        expression: "P = 2π / Ω",
        meaning: "Rotation period P relates to angular frequency Ω.",
        variables: ["P", "Ω"],
      },
      {
        id: "spin_down_period",
        expression: "P increases with time (P_dot > 0)",
        meaning: "Spin-down means the rotation period lengthens; frequency decreases.",
        variables: ["P", "t"],
      },
    ],
    learningObjective:
      "Explain how a rotating, magnetized neutron star produces pulsed emission and how spin-down changes its rotation period.",
    misconceptions: [
      "A pulsar is a black hole.",
      "The beam is visible from every direction on Earth.",
      "Spin-down is an instantaneous explosion rather than gradual energy loss.",
      "A pulse proves the star is physically flashing like a light bulb.",
    ],
    visualizable: [
      "Tilted magnetic and rotation axes",
      "Opposing lighthouse beams sweeping through space",
      "City-sized object vs solar-mass density (not to scale)",
      "Period timeline showing gradual lengthening",
    ],
    accuracy: [
      "Do not scale the star's size and mass linearly; label the density comparison as schematic.",
      "Show that the beam geometry is tilted and that we see pulses only when a beam crosses our line of sight.",
      "Describe spin-down as gradual energy loss, not an explosion.",
      "Keep the topic in astrophysics/rotation; do not substitute sorting, genetics, or Bitcoin hashing.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "sorting algorithms", "genetic algorithms"],
    ambiguities: ["Specific pulsar ages, glitch mechanisms, and equation-of-state details are outside this video's scope."],
  },
  {
    normalizedTopic: "recursive algorithms",
    primarySubject: "Recursion, base cases, call stacks, and recursive algorithms",
    domain: "computer_science",
    subdomain: "algorithms_recursion",
    concepts: [
      concept("recursion", "Recursion", "A solution technique in which a function calls itself on a smaller or simpler input."),
      concept("base_case", "Base Case", "The terminating condition that stops the recursion."),
      concept("recursive_case", "Recursive Case", "The part that reduces the problem and calls the function again."),
      concept("call_stack", "Call Stack", "The runtime structure storing active function frames and return locations."),
      concept("factorial", "Factorial", "A canonical recursive function: n! = n × (n−1)! with 0! = 1."),
      concept("fibonacci", "Fibonacci", "A recursive sequence F(n) = F(n−1) + F(n−2) with base cases F(0), F(1)."),
      concept("towers_of_hanoi", "Towers of Hanoi", "A recursive puzzle that moves disks between pegs under legal constraints."),
      concept("stack_overflow", "Stack Overflow", "Failure when recursive call depth exceeds the available stack."),
      concept("memoization", "Memoization", "Caching previous results to avoid redundant recursive work."),
    ],
    relatedConcepts: ["Divide and conquer", "Dynamic programming", "Tail recursion", "Call frames"],
    dependencies: [
      { from: "base_case", to: "recursion", relation: "terminates" },
      { from: "recursive_case", to: "recursion", relation: "reduces_problem" },
      { from: "recursive_case", to: "call_stack", relation: "adds_frame" },
      { from: "call_stack", to: "stack_overflow", relation: "can_exhaust" },
      { from: "memoization", to: "fibonacci", relation: "caches_results" },
    ],
    mechanisms: [
      {
        id: "base_case_stop",
        title: "Base case stops the descent",
        description: "A recursive function must reach a base case; otherwise the calls do not terminate.",
        conceptIds: ["recursion", "base_case", "recursive_case"],
        causalChain: ["Call with input", "Check base case", "Return if base", "Recurse otherwise"],
      },
      {
        id: "call_stack_frames",
        title: "Call frames build and unwind",
        description: "Each recursive call stores a frame; returns unwind the stack and combine results.",
        conceptIds: ["recursive_case", "call_stack", "factorial"],
        causalChain: ["Call n", "Call n−1", "Reach base", "Unwind and multiply"],
      },
      {
        id: "stack_overflow",
        title: "Unbounded recursion can overflow",
        description: "Deep or non-terminating recursion can exhaust the call stack.",
        conceptIds: ["call_stack", "stack_overflow", "base_case"],
        causalChain: ["Many nested calls", "Stack grows", "Limit exceeded", "Stack overflow/error"],
      },
    ],
    equations: [
      {
        id: "factorial_recurrence",
        expression: "n! = n × (n−1)!; 0! = 1",
        meaning: "Factorial recurrence with a base case.",
        variables: ["n"],
      },
      {
        id: "fibonacci_recurrence",
        expression: "F(n) = F(n−1) + F(n−2); F(0)=0, F(1)=1",
        meaning: "Fibonacci recurrence with two base cases.",
        variables: ["F", "n"],
      },
    ],
    learningObjective:
      "Explain how recursive algorithms use base cases, recursive cases, and call stacks, and why termination and depth limits matter.",
    misconceptions: [
      "Recursion is always faster than iteration.",
      "Every recursive function needs a base case.",
      "A stack overflow is the same as an infinite loop that always prints.",
      "Memoization changes the algorithm's logic but never its result for pure functions.",
    ],
    visualizable: [
      "Nested recursive calls / Russian-doll boxes",
      "Call-stack frames and return addresses",
      "Recursion tree for Fibonacci",
      "Base case at the bottom and unwinding on the way back",
    ],
    accuracy: [
      "Show an explicit base case and recursive reduction.",
      "Distinguish recursion from iteration and note stack-depth limits.",
      "Do not claim recursion is always more efficient; complexity depends on the algorithm.",
      "Keep the topic in algorithms/recursion; do not substitute neural networks or quantum physics.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement"],
    ambiguities: ["Specific language stack limits and tail-call behavior are outside this video's scope."],
  },
  {
    normalizedTopic: "quantum entanglement",
    primarySubject: "Quantum entanglement, measurement correlations, and the no-signaling principle",
    domain: "physics",
    subdomain: "quantum_information_entanglement",
    concepts: [
      concept("superposition", "Superposition", "A quantum state can be a combination of basis states until measured."),
      concept("entangled_pair", "Entangled Pair", "Two or more particles whose joint state cannot be written as independent product states."),
      concept("bell_state", "Bell State", "A maximally entangled two-qubit state such as (|00⟩ + |11⟩)/√2."),
      concept("measurement", "Measurement", "Obtaining a quantum outcome; individual outcomes are random for a maximally entangled pair."),
      concept("correlation", "Correlation", "Measurement outcomes on entangled particles are statistically correlated according to the state and measurement settings."),
      concept("nonlocality", "Nonlocality", "Quantum correlations cannot be explained by local hidden variables, as tested by Bell inequalities."),
      concept("no_communication", "No-Communication Theorem", "Measurement correlations alone cannot transmit information faster than light."),
      concept("decoherence", "Decoherence", "Interaction with the environment can destroy fragile quantum coherence/entanglement."),
    ],
    relatedConcepts: ["Bell test", "Quantum teleportation", "Quantum key distribution", "Wavefunction"],
    dependencies: [
      { from: "entangled_pair", to: "bell_state", relation: "is_example_of" },
      { from: "bell_state", to: "measurement", relation: "produces_correlations" },
      { from: "measurement", to: "correlation", relation: "reveals" },
      { from: "correlation", to: "nonlocality", relation: "challenges_local_hidden_variables" },
      { from: "no_communication", to: "measurement", relation: "constrains_signaling" },
      { from: "decoherence", to: "entangled_pair", relation: "weakens" },
    ],
    mechanisms: [
      {
        id: "joint_state",
        title: "Joint state is not separable",
        description: "An entangled pair has a joint state that cannot be factored into independent single-particle states.",
        conceptIds: ["entangled_pair", "superposition", "bell_state"],
        causalChain: ["Prepare pair", "Form joint state", "Cannot factor", "Correlations remain"],
      },
      {
        id: "measurement_correlations",
        title: "Measurements reveal correlations",
        description: "Measuring one particle and the other yields correlated outcomes for suitable bases, even though each individual outcome is random.",
        conceptIds: ["measurement", "correlation", "bell_state"],
        causalChain: ["Measure A", "Measure B", "Compare outcomes", "Observe correlation"],
      },
      {
        id: "no_signaling",
        title: "Correlations do not send signals",
        description: "The no-communication theorem prevents using entanglement alone to transmit information faster than light.",
        conceptIds: ["no_communication", "measurement", "correlation"],
        causalChain: ["Measure locally", "Outcomes random locally", "Compare via classical channel", "No FTL message"],
      },
    ],
    equations: [
      {
        id: "bell_state",
        expression: "|Φ+⟩ = (|00⟩ + |11⟩) / √2",
        meaning: "A maximally entangled Bell-state example.",
        variables: ["|Φ+⟩", "|00⟩", "|11⟩"],
      },
      {
        id: "no_signaling",
        expression: "No FTL communication from correlations alone",
        meaning: "Correlations require classical comparison and cannot carry a message faster than light.",
        variables: [],
      },
    ],
    learningObjective:
      "Explain quantum entanglement as non-factorizable joint states, measurement correlations, Bell nonlocality, and the no-signaling limit.",
    misconceptions: [
      "Entanglement allows faster-than-light messaging.",
      "Measuring one particle instantly changes the past of the other.",
      "Entanglement is the same as ordinary classical correlation.",
      "Observation creates the particle's outcome out of nothing with no probabilistic state.",
    ],
    visualizable: [
      "Pair source and joint state diagram",
      "Correlation matrix / Bell-test settings",
      "Two detectors with correlated random outcomes",
      "Decoherence environment breaking coherence",
      "Explicit no-FTL / classical-comparison boundary",
    ],
    accuracy: [
      "Do not show a signal or message traveling faster than light between detectors.",
      "State that individual outcomes are random and correlations require classical comparison.",
      "Distinguish entanglement from classical correlation and from matter teleportation.",
      "Mention decoherence as an environmental limitation; keep the topic in quantum physics/information.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "sorting algorithms", "genetic algorithms"],
    ambiguities: ["Specific experimental implementations, error correction, and many-body states are outside this video's scope."],
  },
  {
    normalizedTopic: "genetic algorithms",
    primarySubject: "Genetic algorithms as evolutionary search",
    domain: "computer_science",
    subdomain: "algorithms_genetic",
    concepts: [
      concept("population", "Population", "A set of candidate solutions (chromosomes/individuals) for one generation."),
      concept("fitness", "Fitness", "A numeric score from an objective function measuring how well a candidate solves the task."),
      concept("selection", "Selection", "Choosing parent candidates based on fitness, with diversity-preserving strategies."),
      concept("crossover", "Crossover", "Recombining parts of two parents to produce offspring."),
      concept("mutation", "Mutation", "Random perturbations that maintain diversity and explore new solutions."),
      concept("next_generation", "Next Generation", "The offspring/elite set that replaces or augments the current population."),
    ],
    relatedConcepts: ["Elitism", "Tournament selection", "Fitness landscape", "Convergence", "Overfitting"],
    dependencies: [
      { from: "population", to: "fitness", relation: "evaluated_by" },
      { from: "fitness", to: "selection", relation: "guides" },
      { from: "selection", to: "crossover", relation: "provides_parents" },
      { from: "crossover", to: "mutation", relation: "produces_offspring" },
      { from: "mutation", to: "next_generation", relation: "forms" },
      { from: "next_generation", to: "population", relation: "continues_loop" },
    ],
    mechanisms: [
      {
        id: "fitness_evaluation",
        title: "Evaluate every candidate",
        description: "Each individual is scored by a real fitness function for the problem.",
        conceptIds: ["population", "fitness"],
        causalChain: ["Generate population", "Evaluate fitness", "Rank/select"],
      },
      {
        id: "selection_crossover_mutation",
        title: "Selection, crossover, and mutation",
        description: "Selection favors strong parents, crossover recombines them, and mutation adds variation.",
        conceptIds: ["fitness", "selection", "crossover", "mutation", "next_generation"],
        causalChain: ["Select parents", "Crossover", "Mutate", "Form next generation"],
      },
      {
        id: "generational_loop",
        title: "Repeat across generations",
        description: "The loop continues until a stopping criterion, budget, or acceptable solution is reached.",
        conceptIds: ["next_generation", "population", "fitness"],
        causalChain: ["New generation", "Re-evaluate", "Repeat or stop", "Return best solution"],
      },
    ],
    equations: [
      {
        id: "fitness_score",
        expression: "fitness(x) = objective(x)",
        meaning: "A candidate's score is produced by the problem-specific objective function.",
        variables: ["x", "fitness", "objective"],
      },
      {
        id: "generational_update",
        expression: "population ← offspring + elites",
        meaning: "The next generation is formed from offspring and possibly elite survivors.",
        variables: ["population", "offspring", "elites"],
      },
    ],
    learningObjective:
      "Explain how genetic algorithms use populations, fitness, selection, crossover, mutation, and generational loops to search for solutions.",
    misconceptions: [
      "Genetic algorithms are literally biological evolution with no objective function.",
      "Crossover always improves fitness.",
      "Mutation is always harmful.",
      "A genetic algorithm guarantees the global optimum.",
    ],
    visualizable: [
      "Population cards / chromosomes",
      "Fitness landscape with candidate points",
      "Selection tournament or ranking",
      "Crossover and mutation operators",
      "Generational loop / convergence plot",
    ],
    accuracy: [
      "Use a real objective/fitness function, not a decorative score.",
      "Show that results are stochastic and not guaranteed globally optimal.",
      "Preserve diversity; do not imply crossover/mutation always improve fitness.",
      "Keep the topic in computational evolutionary search; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "sorting algorithms"],
    ambiguities: ["Specific chromosome encoding, selection pressure, and constraint handling are outside this video's scope."],
  },
  {
    normalizedTopic: "sorting algorithms",
    primarySubject: "Comparison sorting algorithms: quicksort, merge sort, and algorithmic complexity",
    domain: "computer_science",
    subdomain: "algorithms_sorting",
    concepts: [
      concept("array", "Array", "The ordered collection of elements being sorted."),
      concept("comparison_sort", "Comparison Sort", "A sorting approach that orders elements by comparisons."),
      concept("partition", "Partition", "Rearranging elements around a pivot in quicksort."),
      concept("merge", "Merge", "Combining two sorted runs in merge sort."),
      concept("divide_and_conquer", "Divide and Conquer", "Splitting a problem into smaller subproblems, solving them, and combining results."),
      concept("complexity", "Complexity", "Asymptotic time/space cost, e.g. O(n log n) vs O(n²)."),
      concept("stability", "Stability", "Whether equal elements keep their original relative order."),
      concept("in_place", "In-Place", "Whether the algorithm sorts using little or no extra auxiliary space."),
    ],
    relatedConcepts: ["Quicksort", "Merge sort", "Pivot", "Recursion", "Big-O notation"],
    dependencies: [
      { from: "array", to: "comparison_sort", relation: "input_to" },
      { from: "divide_and_conquer", to: "partition", relation: "guides" },
      { from: "divide_and_conquer", to: "merge", relation: "guides" },
      { from: "partition", to: "complexity", relation: "affects" },
      { from: "merge", to: "complexity", relation: "affects" },
      { from: "complexity", to: "stability", relation: "influences_choice" },
    ],
    mechanisms: [
      {
        id: "compare_exchange",
        title: "Compare and exchange",
        description: "Comparison sorts decide order by comparing elements and swapping/moving them as needed.",
        conceptIds: ["array", "comparison_sort"],
        causalChain: ["Compare pair", "Decide order", "Move/swap", "Repeat until sorted"],
      },
      {
        id: "quicksort_partition",
        title: "Quicksort partition",
        description: "Quicksort chooses a pivot, partitions elements around it, and recurses on the partitions.",
        conceptIds: ["array", "partition", "divide_and_conquer", "complexity"],
        causalChain: ["Choose pivot", "Partition", "Recurse", "Combine sorted runs"],
      },
      {
        id: "merge_sort",
        title: "Merge sort divide-and-conquer",
        description: "Merge sort splits the array, sorts halves recursively, and merges sorted runs.",
        conceptIds: ["array", "merge", "divide_and_conquer", "complexity", "stability"],
        causalChain: ["Split", "Sort halves", "Merge sorted runs", "Produce sorted array"],
      },
    ],
    equations: [
      {
        id: "merge_complexity",
        expression: "T(n) = 2T(n/2) + O(n) → O(n log n)",
        meaning: "Merge sort's divide-and-conquer recurrence gives O(n log n) time.",
        variables: ["T", "n"],
      },
      {
        id: "quicksort_complexity",
        expression: "Quicksort worst case O(n²); average O(n log n) under typical assumptions",
        meaning: "Quicksort performance depends on pivot/partition balance.",
        variables: ["T", "n"],
      },
    ],
    learningObjective:
      "Compare comparison-based sorting strategies, explain partition/merge mechanics, and relate algorithm choice to complexity and stability.",
    misconceptions: [
      "All comparison sorting algorithms run in O(n log n).",
      "Quicksort is always O(n log n).",
      "Merge sort is always in-place.",
      "Sorting always preserves the original order of equal elements.",
    ],
    visualizable: [
      "Bars/tiles being compared and swapped",
      "Quicksort pivot and partition splits",
      "Merge sort split/merge of sorted runs",
      "Complexity labels and stability markers",
    ],
    accuracy: [
      "State that complexities depend on algorithm, input, and assumptions.",
      "Do not claim quicksort always O(n log n) or merge sort always in-place.",
      "Distinguish comparison sorting from non-comparison sorting if mentioned.",
      "Keep the topic in algorithms/sorting; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "genetic algorithms"],
    ambiguities: ["Specific language sort implementations and non-comparison sorts are outside this video's scope."],
  },
  {
    normalizedTopic: "merge sort algorithm",
    primarySubject: "Merge sort: divide-and-conquer sorting of arrays by recursively splitting and merging sorted runs",
    domain: "computer_science",
    subdomain: "algorithms_merge_sort",
    concepts: [
      concept("merge_sort", "Merge Sort", "A divide-and-conquer comparison sort that recursively splits an array, sorts each half, and merges the sorted halves."),
      concept("split_half", "Split Half", "Dividing the array into two roughly equal subarrays at the midpoint."),
      concept("conquer_sorted", "Conquer Sorted Halves", "Recursively sorting each half until base-case subarrays of one element are sorted."),
      concept("merge_two_sorted", "Merge Two Sorted Runs", "Combining two sorted runs by repeatedly taking the smaller front element into a new output run."),
      concept("stability", "Stability", "A sort is stable when equal elements retain their original relative order; merge sort can be stable when ties take from the left run."),
      concept("complexity", "Complexity", "Merge sort runs in O(n log n) time and O(n) auxiliary space for the merged output."),
    ],
    relatedConcepts: ["Divide and conquer", "Recursion", "Linked-list merge", "Non-comparison sorting"],
    dependencies: [
      { from: "split_half", to: "conquer_sorted", relation: "recursively_applies" },
      { from: "conquer_sorted", to: "merge_two_sorted", relation: "produces" },
      { from: "merge_two_sorted", to: "stability", relation: "preserves_when_left_tie" },
      { from: "merge_two_sorted", to: "complexity", relation: "drives" },
    ],
    mechanisms: [
      {
        id: "divide_merge_recurrence",
        title: "Divide, recursively sort, and merge",
        description: "Merge sort splits the array, recursively sorts each half, and merges the two sorted runs; the recurrence is T(n)=2T(n/2)+O(n).",
        conceptIds: ["merge_sort", "split_half", "conquer_sorted", "merge_two_sorted"],
        causalChain: ["Split array at midpoint", "Recursively sort left half", "Recursively sort right half", "Merge two sorted runs into output"],
      },
      {
        id: "merge_pointer_compare",
        title: "Two-pointer merge with stability rule",
        description: "The merge compares the current front of each run and appends the smaller element; on equal values, taking from the left run preserves stability.",
        conceptIds: ["merge_two_sorted", "stability"],
        causalChain: ["Advance left pointer", "Advance right pointer", "Compare current values", "Append smaller or left-on-tie"],
      },
    ],
    equations: [
      {
        id: "merge_recurrence",
        expression: "T(n) = 2T(n/2) + O(n)",
        meaning: "Merge sort makes two recursive calls on halves and spends O(n) merging them.",
        variables: ["T", "n"],
      },
      {
        id: "merge_sort_complexity",
        expression: "O(n log n) time, O(n) auxiliary space",
        meaning: "The recursion has O(log n) levels and each level performs O(n) merge work.",
        variables: ["T", "n"],
      },
    ],
    learningObjective:
      "Explain how merge sort recursively splits and merges sorted runs, why it runs in O(n log n) time, and how its merge rule can preserve stability.",
    misconceptions: [
      "Merge sort is always in-place.",
      "Merge sort is O(n²) because it compares every pair.",
      "Stability only matters for numbers; it matters for any records with equal keys.",
    ],
    visualizable: [
      "An array split into halves recursively",
      "Two sorted runs being merged by a two-pointer walk",
      "A stable merge taking left elements on ties",
      "Recurrence/complexity labels on the merge tree",
    ],
    accuracy: [
      "State O(n log n) time and O(n) auxiliary space under the standard model.",
      "Do not claim merge sort is in-place.",
      "Explain that stability depends on taking the left run on equal keys.",
      "Keep the topic in algorithms/merge sort; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "genetic algorithms"],
    ambiguities: ["Specific language sort implementations and non-comparison sorts are outside this video's scope."],
  },
  {
    normalizedTopic: "a* pathfinding",
    primarySubject: "A* pathfinding: graph search using an admissible heuristic and a priority queue",
    domain: "algorithms",
    subdomain: "pathfinding_ast",
    concepts: [
      concept("a_star", "A* Search", "A best-first graph search that expands nodes by lowest f = g + h, using a heuristic h."),
      concept("graph_search", "Graph Search", "Exploring nodes and edges of a graph while tracking explored and frontier states."),
      concept("priority_queue", "Priority Queue", "A data structure that retrieves the lowest-cost frontier node efficiently, often a binary heap."),
      concept("g_cost", "g Cost", "The exact cost from the start node to the current node along the found path."),
      concept("h_cost", "h Cost", "The heuristic estimate from the current node to the goal; it is not necessarily exact."),
      concept("f_cost", "f Cost", "The evaluation f(n)=g(n)+h(n) used to choose the next node to expand."),
      concept("admissible_heuristic", "Admissible Heuristic", "A heuristic that never overestimates the true remaining cost, supporting optimality under standard assumptions."),
      concept("optimal_path", "Optimal Path", "A path with minimum total cost from start to goal, returned when A* expands the goal under valid assumptions."),
    ],
    relatedConcepts: ["Dijkstra", "Uniform-cost search", "Heuristic search", "Binary heap"],
    dependencies: [
      { from: "g_cost", to: "f_cost", relation: "adds_to" },
      { from: "h_cost", to: "f_cost", relation: "adds_to" },
      { from: "f_cost", to: "priority_queue", relation: "orders_frontier_by" },
      { from: "admissible_heuristic", to: "f_cost", relation: "supports_optimality_of" },
      { from: "optimal_path", to: "f_cost", relation: "results_from_expanding" },
    ],
    mechanisms: [
      {
        id: "astar_f_evaluation",
        title: "Evaluate f = g + h and expand the frontier minimum",
        description: "A* maintains g costs, computes f for frontier nodes, and pops the lowest-f node; when the goal is selected, the reconstructed path is optimal under admissible heuristics and standard graph-search assumptions.",
        conceptIds: ["a_star", "g_cost", "h_cost", "f_cost", "priority_queue", "optimal_path"],
        causalChain: ["Set start g=0 and f=h(start)", "Push start to priority queue", "Pop lowest-f node", "Relax neighbors with lower g", "Repeat until goal is popped"],
      },
      {
        id: "admissible_heuristic_guard",
        title: "Admissible heuristic preserves optimality",
        description: "If h never overestimates remaining cost, A* does not discard a cheaper path through a node with a higher heuristic estimate.",
        conceptIds: ["admissible_heuristic", "g_cost", "f_cost", "optimal_path"],
        causalChain: ["Estimate remaining cost", "Compare with true remaining cost", "Ensure no overestimate", "Allow cheaper path to remain competitive"],
      },
    ],
    equations: [
      {
        id: "astar_f",
        expression: "f(n) = g(n) + h(n)",
        meaning: "A* ranks a node by actual cost so far plus heuristic estimate to the goal.",
        variables: ["f", "g", "h", "n"],
      },
      {
        id: "admissible_condition",
        expression: "h(n) <= h*(n) for all n",
        meaning: "An admissible heuristic never overestimates the true remaining cost h*(n).",
        variables: ["h", "h*", "n"],
      },
    ],
    learningObjective:
      "Explain how A* combines actual cost g, heuristic estimate h, and f=g+h to choose expansions, and why an admissible heuristic supports an optimal path.",
    misconceptions: [
      "A higher h is always better.",
      "Any heuristic makes A* optimal.",
      "A* always explores the shortest path before expanding any node.",
      "The priority queue stores the final path rather than frontier candidates.",
    ],
    visualizable: [
      "A graph with start, goal, and weighted edges",
      "Frontier nodes ordered by f=g+h in a priority queue",
      "g-cost labels increasing along the chosen path",
      "A heuristic arrow from each node to the goal",
    ],
    accuracy: [
      "State that optimality depends on an admissible heuristic (and standard graph-search assumptions).",
      "Do not claim any heuristic is admissible or that A* is always optimal.",
      "Explain that h is an estimate, not the true distance, unless known.",
      "Keep the topic in algorithms/pathfinding; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "genetic algorithms"],
    ambiguities: ["Weighted grids, dynamic obstacles, and non-admissible heuristics are outside this video's scope."],
  },
  {
    normalizedTopic: "dna replication",
    primarySubject: "DNA replication: semiconservative duplication by helicase, primer, polymerase, and ligation",
    domain: "biology",
    subdomain: "molecular_dna_replication",
    concepts: [
      concept("double_helix", "Double Helix", "Two complementary DNA strands wound in a helix, with base pairing between them."),
      concept("helicase", "Helicase", "An enzyme that unwinds and separates the double helix at the replication fork."),
      concept("replication_primer", "Replication Primer", "A short RNA primer that provides a 3'-OH starting point for DNA synthesis."),
      concept("dna_polymerase", "DNA Polymerase", "An enzyme that adds complementary nucleotides to a growing DNA strand using a template."),
      concept("leading_strand", "Leading Strand", "The strand synthesized continuously toward the replication fork."),
      concept("lagging_strand", "Lagging Strand", "The strand synthesized discontinuously away from the fork in Okazaki fragments."),
      concept("okazaki_fragments", "Okazaki Fragments", "Short discontinuous DNA pieces on the lagging strand that are later joined."),
      concept("dna_ligase", "DNA Ligase", "An enzyme that joins adjacent DNA fragments, including Okazaki fragments."),
    ],
    relatedConcepts: ["Base pairing", "Replication fork", "Semiconservative replication", "RNA primer"],
    dependencies: [
      { from: "double_helix", to: "helicase", relation: "is_unwound_by" },
      { from: "helicase", to: "replication_primer", relation: "exposes_template_for" },
      { from: "replication_primer", to: "dna_polymerase", relation: "provides_start_for" },
      { from: "dna_polymerase", to: "leading_strand", relation: "synthesizes_continuously" },
      { from: "dna_polymerase", to: "lagging_strand", relation: "synthesizes_discontinuously" },
      { from: "okazaki_fragments", to: "dna_ligase", relation: "are_joined_by" },
    ],
    mechanisms: [
      {
        id: "semiconservative_unwinding",
        title: "Unwind and synthesize complementary strands",
        description: "Helicase separates the double helix; primase lays an RNA primer; DNA polymerase extends complementary DNA; the result is two daughter duplexes, each with one old and one new strand.",
        conceptIds: ["double_helix", "helicase", "replication_primer", "dna_polymerase", "leading_strand", "lagging_strand"],
        causalChain: ["Unwind double helix", "Lay RNA primer", "Extend complementary DNA", "Produce two daughter duplexes"],
      },
      {
        id: "lagging_fragment_ligation",
        title: "Synthesize lagging-strand fragments and join them",
        description: "The lagging strand is made in Okazaki fragments; DNA polymerase extends each fragment and DNA ligase joins the sugar-phosphate backbones.",
        conceptIds: ["lagging_strand", "okazaki_fragments", "dna_ligase", "dna_polymerase"],
        causalChain: ["Synthesize Okazaki fragment", "Remove/replace RNA primer", "Fill gaps", "Ligase joins fragments"],
      },
    ],
    equations: [
      {
        id: "semiconservative_model",
        expression: "each daughter duplex = one parent strand + one newly synthesized strand",
        meaning: "DNA replication is semiconservative: each new double helix retains one original strand.",
        variables: ["parent_strand", "new_strand", "daughter_duplex"],
      },
    ],
    learningObjective:
      "Describe how DNA replication unwinds the double helix, uses primers and DNA polymerase to synthesize leading and lagging strands, and joins Okazaki fragments.",
    misconceptions: [
      "DNA polymerase can start synthesis without a primer.",
      "Both strands are synthesized continuously in the same direction.",
      "Replication produces two entirely new double helices with no parent strand.",
      "Helicase synthesizes new DNA.",
    ],
    visualizable: [
      "A double helix unwinding at a replication fork",
      "Leading-strand synthesis toward the fork",
      "Lagging-strand Okazaki fragments away from the fork",
      "Primer placement, gap filling, and ligase joining",
    ],
    accuracy: [
      "State that DNA polymerase needs a primer with a free 3'-OH.",
      "Explain leading versus lagging strand directionality without swapping them.",
      "Note that primers are removed/replaced and gaps sealed in the standard model.",
      "Keep the topic in biology/molecular replication; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "genetic algorithms"],
    ambiguities: ["Mitosis/meiosis cell division, proofreading details, and organism-specific variations are outside this video's scope."],
  },
  {
    normalizedTopic: "projectile motion",
    primarySubject: "Projectile motion: parabolic trajectories under constant gravity with independent horizontal and vertical motion",
    domain: "physics",
    subdomain: "mechanics_projectile_motion",
    concepts: [
      concept("gravity", "Gravity", "The constant downward acceleration that acts on the projectile near Earth's surface."),
      concept("initial_velocity", "Initial Velocity", "The launch speed and direction that set the projectile's motion."),
      concept("launch_angle", "Launch Angle", "The angle of the initial velocity relative to the horizontal."),
            concept("horizontal_velocity", "Horizontal Velocity", "The constant horizontal component of velocity in the ideal no-drag model."),
            concept("horizontal_range", "Horizontal Range", "The horizontal distance traveled before the projectile returns to the launch height (level ground)."),
      concept("vertical_velocity", "Vertical Velocity", "The upward/downward velocity component, which changes under gravity."),
      concept("parabolic_trajectory", "Parabolic Trajectory", "The curved path produced by constant vertical acceleration and constant horizontal velocity."),
      concept("air_resistance", "Air Resistance", "A drag force that can change the trajectory; the ideal projectile model often neglects it."),
    ],
    relatedConcepts: ["Kinematics", "Vectors", "Free fall", "Projectile range"],
    dependencies: [
      { from: "initial_velocity", to: "launch_angle", relation: "determines" },
      { from: "initial_velocity", to: "horizontal_velocity", relation: "projects_to" },
      { from: "initial_velocity", to: "vertical_velocity", relation: "projects_to" },
      { from: "gravity", to: "vertical_velocity", relation: "changes" },
      { from: "horizontal_velocity", to: "horizontal_range", relation: "contributes_to" },
      { from: "parabolic_trajectory", to: "horizontal_range", relation: "is_shape_of" },
    ],
    mechanisms: [
      {
        id: "independent_motion",
        title: "Treat horizontal and vertical motion independently",
        description: "Horizontal velocity stays constant without air resistance; vertical velocity changes at -g. Combining both gives a parabolic trajectory.",
        conceptIds: ["gravity", "initial_velocity", "launch_angle", "horizontal_range", "vertical_velocity", "parabolic_trajectory"],
        causalChain: ["Launch with speed and angle", "Split velocity into components", "Hold horizontal velocity constant", "Accelerate vertical velocity downward", "Combine components into trajectory"],
      },
      {
        id: "level_range_formula",
        title: "Level-ground range from speed and angle",
        description: "For launch and landing at the same height with no air resistance, range R = v0² sin(2θ)/g.",
        conceptIds: ["initial_velocity", "launch_angle", "gravity", "horizontal_range"],
        causalChain: ["Set launch speed and angle", "Compute vertical and horizontal components", "Find time of flight", "Multiply horizontal velocity by time"],
      },
    ],
    equations: [
      {
        id: "projectile_components",
        expression: "v_x = v0 cos(θ); v_y = v0 sin(θ) - g t",
        meaning: "Horizontal velocity is constant; vertical velocity changes linearly with time under gravity.",
        variables: ["v_x", "v_y", "v0", "θ", "g", "t"],
      },
      {
        id: "projectile_coordinates",
        expression: "x = v0 cos(θ) t; y = v0 sin(θ) t - ½ g t²",
        meaning: "Position as a function of time for level launch/landing without air resistance.",
        variables: ["x", "y", "v0", "θ", "g", "t"],
      },
      {
        id: "level_range",
        expression: "R = v0² sin(2θ) / g",
        meaning: "Range on level ground with no air resistance.",
        variables: ["R", "v0", "θ", "g"],
      },
    ],
    learningObjective:
      "Explain projectile motion as independent horizontal and vertical motion under gravity, compute velocity/position components, and relate speed and launch angle to range.",
    misconceptions: [
      "Horizontal velocity changes because of gravity.",
      "The vertical acceleration is zero at the top of the arc.",
      "A higher launch angle always gives a longer range.",
      "Air resistance is required for a parabolic path.",
    ],
    visualizable: [
      "A launcher releasing a projectile at a chosen angle",
      "Velocity components drawn at launch and later times",
      "A parabolic path with horizontal range marked",
      "Gravity arrows and the apex/vertical-velocity reversal",
    ],
    accuracy: [
      "State the ideal model assumes constant g and no air resistance; note air resistance changes the path.",
      "Do not claim horizontal velocity changes under gravity in the ideal model.",
      "Do not claim vertical acceleration is zero at the apex; it is -g there.",
      "Keep the topic in physics/projectile motion; do not substitute Bitcoin or neural networks.",
    ],
    excluded: ["bitcoin", "sha256", "neural networks", "quantum entanglement", "genetic algorithms"],
    ambiguities: ["Wind, spin/Magnus effects, variable gravity, and non-level launch/landing heights are outside this video's scope."],
  },
];

function findSpec(topic: string): CuratedSpec | null {
  const f = fold(topic);
  if (/bitcoin|proof[\s-]*of[\s-]*work|blockchain|thuat[\s-]*toan[\s-]*bitcoin/.test(f)) return specs[0]!;
  if (/neural|forward[\s-]*propagation|mang[\s-]*no[\s-]*ron|mang[\s-]*nhe[\s-]*ron/.test(f)) return specs[1]!;
  if (/neutron|pulsar|star[\s-]*pulsar/.test(f)) return specs[2]!;
  if (/recursive|de[\s-]*quy|thuat[\s-]*toan[\s-]*de[\s-]*quy/.test(f)) return specs[3]!;
  if (/quantum|entanglement|rao[\s-]*cuong[\s-]*huy[\s-]*hieu|quantum[\s-]*entanglement/.test(f)) return specs[4]!;
  if (/genetic|di[\s-]*truyen|evolutionary/.test(f)) return specs[5]!;
  if (/merge[\s-]*sort/.test(f)) return specs[7]!;
  if (/a[\s*]*\*|a[\s-]*star|pathfinding|path[\s-]*finding/.test(f)) return specs[8]!;
  if (/dna[\s-]*replicat|replication[\s-]*of[\s-]*dna/.test(f)) return specs[9]!;
  if (/projectile|project[\s-]*motion/.test(f)) return specs[10]!;
  if (/sorting|sap[\s-]*xep|thuat[\s-]*toan[\s-]*sort\b|sap[\s-]*xep[\s-]*mang/.test(f)) return specs[6]!;
  return null;
}

export function buildP1SemanticUnderstanding(
  rawTopic: string,
  language?: P1Language
): P1SemanticUnderstanding | null {
  const originalTopic = String(rawTopic || "").trim();
  if (originalTopic.length < 2) return null;
  const spec = findSpec(originalTopic);
  if (!spec) return null;

  return {
    schemaVersion: "p1.semantic.v1",
    originalTopic,
    normalizedTopic: spec.normalizedTopic,
    language: language ?? languageOf(originalTopic),
    primarySubject: spec.primarySubject,
    domain: spec.domain,
    subdomain: spec.subdomain,
    coreConcepts: spec.concepts,
    relatedConcepts: spec.relatedConcepts,
    conceptDependencies: spec.dependencies,
    mechanisms: spec.mechanisms,
    equationsOrAlgorithms: spec.equations,
    learningObjective: spec.learningObjective,
    commonMisconceptions: spec.misconceptions,
    visualizableProcesses: spec.visualizable,
    accuracyConstraints: spec.accuracy,
    excludedConcepts: spec.excluded,
    unresolvedAmbiguities: spec.ambiguities ?? [],
    confidence: 0.97,
    needsClarification: false,
    source: "curated",
  };
}