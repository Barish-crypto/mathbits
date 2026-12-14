/**
 * P1 — AI Creative Director.
 *
 * Produces a topic-specific visual direction: medium, visual identity, camera, lighting,
 * color, transitions, pacing, and per-scene instructions with an explicit rationale.
 * This is a planning/contract layer; it does not claim the rendered MP4 is cinematic.
 */
import type {
  P1CreativeDirection,
  P1SemanticUnderstanding,
  P1SceneDirection,
  P1VisualMedium,
} from "./types.js";

interface CreativeSpec {
  creativeApproach: string;
  visualIdentity: P1CreativeDirection["visualIdentity"];
  medium: string;
  cameraMovement: string;
  lighting: string;
  colorGrade: string;
  transitions: string;
  pacing: string;
  sceneDirections: Omit<P1SceneDirection, "sceneIndex">[];
  visualMetaphors: string[];
  accuracyNotes: string[];
  rationaleSummary: string;
}

const specs: Record<string, CreativeSpec> = {
  "cryptography/proof_of_work_hashing": {
    creativeApproach:
      "Isometric cryptographic chain / mining-puzzle explainer: a technical 2D diagram with a selective 3D block stack, using a nonce ticker and a target gate.",
    visualIdentity: {
      palette: ["#0b1f3a", "#f6b73c", "#7ee0ff", "#f8fafc"],
      typography: "Condensed technical sans for labels + monospace hash readout",
      motif: "Linked blocks, a nonce dial, and a target gate",
    },
    medium: "2D isometric diagram with selective 3D block stack",
    cameraMovement:
      "Slow macro push-in on the header, lateral tracking along the chain, timed cuts when the hash changes.",
    lighting:
      "High-contrast rim light on a dark navy stage; amber accent on the target gate; cyan on hash output.",
    colorGrade: "Deep navy base with cyan/amber technical accents; no generic crypto-lit stock imagery.",
    transitions: "Cut on hash/nonce changes; crossfade between chain segments.",
    pacing: "Three clear beats: header/hash, nonce search, validation/chain. Accelerate the search loop, then decelerate on acceptance.",
    sceneDirections: [
      {
        objective: "Show the block header and its fields.",
        visualMedium: "abstract_conceptual",
        visualMetaphor: "A data card anchored to the previous block, with a nonce slot left intentionally empty.",
        camera: "Slow macro push-in across the header fields.",
        lightingColor: "Cool key light with amber accent on the previous-hash anchor.",
        transition: "Cut",
        pacing: "Calm and precise; one field group per beat.",
        rationale: "Makes the header's commitments concrete before any hashing is shown.",
      },
      {
        objective: "Show double SHA-256 and nonce search until the target is met.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "A nonce dial feeding a deterministic hash machine into a target gate; failed attempts loop, a valid digest opens the gate.",
        camera: "Overhead tracking shot with a controlled loop; slight zoom on the target comparison.",
        lightingColor: "Cyan machine glow with amber target line.",
        transition: "Cut on each hash result",
        pacing: "Rhythmic and accelerating, then a clear stop when the target is met.",
        rationale: "Shows the deterministic hash and search loop without inventing random hashes or implying magic.",
      },
      {
        objective: "Show block validation and blockchain linkage.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "Block slots locking to the previous hash; a validator gate checks the target and consensus rules before appending.",
        camera: "Lateral pull-back along the chain, then a static validator shot.",
        lightingColor: "Cool validation green/amber; deep navy background.",
        transition: "Crossfade",
        pacing: "Deliberate and conclusive; separate PoW from full consensus validation.",
        rationale: "Connects proof-of-work to block validation and the chain without claiming PoW is the only rule.",
      },
    ],
    visualMetaphors: ["linked blocks", "nonce dial", "target gate", "validator checkpoint"],
    accuracyNotes: [
      "Use real SHA-256 or a clearly labeled simulation; never present fake random strings as real digests.",
      "Show target/leading-zero comparison and note that difficulty adjusts over time.",
      "Keep Bitcoin/proof-of-work/blockchain scope; exclude neural networks, backpropagation, and DNA.",
    ],
    rationaleSummary:
      "The direction makes cryptographic commitments and the nonce search mechanically legible while keeping the scope strictly Bitcoin/blockchain.",
  },
  "ai/feedforward_neural_networks": {
    creativeApproach:
      "Neural constellation / layered signal flow: a 2.5D network of nodes and synapses with equation callouts for z = W·x + b and a = f(z).",
    visualIdentity: {
      palette: ["#0b1024", "#6ee7ff", "#ffb86b", "#f8fafc"],
      typography: "Clean geometric sans for labels + mono for equations",
      motif: "Node-and-edge constellation with layer lanes",
    },
    medium: "2.5D neural constellation with depth cues",
    cameraMovement:
      "Slow orbit around the input layer, lateral lane movement through hidden layers, then a controlled zoom on pre-activation vs activation.",
    lighting:
      "Soft volumetric glow on a dark stage; warm highlight on activation output; cool light on weights.",
    colorGrade: "Indigo/cyan base with warm activation highlights; restrained saturation.",
    transitions: "Crossfade between layers; cut on activation threshold.",
    pacing: "Layer-by-layer, then one clear output; pause on the equation before the next layer.",
    sceneDirections: [
      {
        objective: "Show Input Layer neurons, Weights & Biases, and synapses.",
        visualMedium: "abstract_conceptual",
        visualMetaphor: "A constellation of input nodes connected by weighted edges; bias as a small offset on each node.",
        camera: "Slow orbit around the input layer; lateral tracking along synapses.",
        lightingColor: "Cool cyan edges with warm bias accent.",
        transition: "Crossfade",
        pacing: "Calm; one layer group at a time.",
        rationale: "Makes weights/biases visible as scaling and shifting before the activation step.",
      },
      {
        objective: "Show Weighted Sum z = W·x + b and Activation Function a = f(z) at one neuron.",
        visualMedium: "mathematical_visualization",
        visualMetaphor: "A single neuron card with an equation strip: weighted sum flows into a nonlinear activation valve.",
        camera: "Tight push-in on the neuron; split view of z and a.",
        lightingColor: "Warm amber for z, cyan for a.",
        transition: "Cut",
        pacing: "Pause on the equation, then show the transformation.",
        rationale: "Separates pre-activation from post-activation and shows why nonlinearity matters.",
      },
      {
        objective: "Show Forward Propagation layer by layer to an output and a Loss Function comparison.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "Signals traveling through layer lanes to an output node; a separate error gauge for loss (not training).",
        camera: "Lateral lane movement then pull-back to the full network.",
        lightingColor: "Cool signal flow with a neutral output/error accent.",
        transition: "Crossfade",
        pacing: "Rhythmic layer passes, then a deliberate stop at the output.",
        rationale: "Shows forward propagation as inference, not learning, and keeps the loss as a later training concern.",
      },
    ],
    visualMetaphors: ["neural constellation", "layer lanes", "activation valve", "error gauge"],
    accuracyNotes: [
      "Compute deterministic z = W·x + b and a = f(z) with a clear example.",
      "Separate pre-activation from post-activation; do not claim forward propagation learns.",
      "Keep the topic in AI/feedforward networks; exclude Bitcoin hashing, blockchain, and genetic crossover.",
    ],
    rationaleSummary:
      "The direction turns abstract forward propagation into a readable signal-flow narrative while preserving the math and the inference/training distinction.",
  },
  "astronomy/pulsar_spin_and_magnetic_beams": {
    creativeApproach:
      "Cosmic lighthouse / deep-space observational documentary: a 2D/3D hybrid space scene with magnetic-axis geometry and a sweeping beam, plus a period timeline.",
    visualIdentity: {
      palette: ["#07111f", "#6f8cff", "#9be7ff", "#fff1d6"],
      typography: "Documentary sans for labels + mono for period values",
      motif: "Lighthouse beam, magnetic loops, and a period timeline",
    },
    medium: "2D/3D hybrid space simulation with documentary captions",
    cameraMovement:
      "Slow pull-back from the neutron star, lateral sweep along the beam, and timed pulse cuts; a separate calm timeline for spin-down.",
    lighting:
      "Cold starlight and deep-space black; warm beam highlight; subtle rim on the star's magnetic poles.",
    colorGrade: "Midnight navy/violet space with cyan beam and warm period-timeline accents.",
    transitions: "Crossfade for cosmic time; cut on pulse arrival.",
    pacing: "Slow and awe-filled early, precise and deliberate on the beam/spin-down mechanism.",
    sceneDirections: [
      {
        objective: "Show the neutron star, its rotation axis, and tilted magnetic axis.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A city-sized, solar-mass object (schematic, not to scale) with two tilted axes and magnetic loops.",
        camera: "Slow pull-back from the star; slow orbit to reveal the tilt.",
        lightingColor: "Cold starlight with warm magnetic-pole accents.",
        transition: "Crossfade",
        pacing: "Deliberate establishment; label scale explicitly.",
        rationale: "Establishes the object and the tilted-axis geometry needed for the beam explanation.",
      },
      {
        objective: "Show opposing Pulsar beams sweeping past Earth as pulses.",
        visualMedium: "cinematic_explainer",
        visualMetaphor: "A lighthouse beam sweeps through space; Earth's line of sight receives a pulse only when the beam crosses it.",
        camera: "Lateral sweep along the beam, then a cut to the detector/pulse timeline.",
        lightingColor: "Bright cyan beam against deep-space black.",
        transition: "Cut on pulse",
        pacing: "Build anticipation, then a clear periodic pulse; avoid implying the star physically flashes like a bulb.",
        rationale: "Explains the lighthouse geometry and line-of-sight dependence without overclaiming visibility from every direction.",
      },
      {
        objective: "Show Spin-Down as gradual energy loss and Pulsar Timing measurements.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A period timeline slowly lengthening as rotational energy radiates away; a timing model fits arrival times.",
        camera: "Calm lateral pull-back; split timeline vs pulse arrivals.",
        lightingColor: "Cool energy-loss glow with warm timeline markers.",
        transition: "Crossfade",
        pacing: "Slow, steady, and conclusive; distinguish gradual spin-down from explosion.",
        rationale: "Connects magnetic dipole radiation/energy loss to period lengthening and timing observations.",
      },
    ],
    visualMetaphors: ["lighthouse beam", "tilted axes", "period timeline", "detector pulse"],
    accuracyNotes: [
      "Do not linearly scale size and mass; label the density comparison as schematic.",
      "Show beam tilt and line-of-sight dependence; do not imply beams are visible from every direction.",
      "Describe spin-down as gradual energy loss, not an explosion; no FTL or black-hole conflation.",
      "Keep the topic in astrophysics/rotation; exclude Bitcoin, neural networks, sorting, and genetic algorithms.",
    ],
    rationaleSummary:
      "The direction combines a cosmic lighthouse metaphor with explicit axis/line-of-sight and gradual spin-down accuracy, avoiding black-hole or flashing-light-bulb misconceptions.",
  },
  "computer_science/algorithms_recursion": {
    creativeApproach:
      "Fractal recursion / call-stack theater: nested geometric frames, a stack of function cards, and a base-case floor with a clean unwind.",
    visualIdentity: {
      palette: ["#fff7e8", "#17324d", "#e76f51", "#f4a261"],
      typography: "Warm humanist sans for narrative + mono for code-like frames",
      motif: "Nested frames and stack cards",
    },
    medium: "2D geometric animation with stack-card layers",
    cameraMovement:
      "Recursive zoom-in into a nested frame, top-down view of the call stack, then a pull-back as frames unwind.",
    lighting:
      "Soft studio light on warm paper; coral accent on the base case; cool accent on stack frames.",
    colorGrade: "Paper/cream + ink blue + coral/amber accents; crisp and readable.",
    transitions: "Zoom transition into recursion; cut on base case; crossfade on unwind.",
    pacing: "Nested rhythm while descending, a clear pause at the base case, then a tidy unwind.",
    sceneDirections: [
      {
        objective: "Show recursion, base case, and recursive case.",
        visualMedium: "abstract_conceptual",
        visualMetaphor: "Nested boxes: each box contains a smaller box until a base-case floor stops the descent.",
        camera: "Recursive zoom-in; stop at the base-case floor.",
        lightingColor: "Warm paper light with coral base-case highlight.",
        transition: "Zoom",
        pacing: "Clear descent, explicit pause at the base case.",
        rationale: "Makes the termination condition visible before showing recursive calls.",
      },
      {
        objective: "Show Call Stack frames and Stack Overflow risk.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "A vertical stack of function cards; each recursive call adds a card, and excessive depth hits a limit marker.",
        camera: "Top-down stack view; lateral push-down as frames grow.",
        lightingColor: "Cool stack cards with amber limit warning.",
        transition: "Cut",
        pacing: "Build the stack, then slow at the limit; explain overflow as resource exhaustion.",
        rationale: "Makes call frames and stack-depth limits concrete without conflating overflow with an infinite loop.",
      },
      {
        objective: "Show factorial/fibonacci recursion and unwinding, with memoization as an optional optimization.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "A recursion tree / multiplication chain returning to the top; cached nodes glow when memoization is used.",
        camera: "Pull-back along the unwinding chain; split view of naive vs memoized Fibonacci.",
        lightingColor: "Warm unwind path with green cached-node accents.",
        transition: "Crossfade",
        pacing: "Clear unwind, then a compact optimization comparison.",
        rationale: "Shows return/unwinding and the effect of caching without claiming memoization changes pure-function results.",
      },
    ],
    visualMetaphors: ["nested frames", "stack cards", "recursion tree", "base-case floor"],
    accuracyNotes: [
      "Show an explicit base case and recursive reduction; recursion requires termination.",
      "Distinguish recursion from iteration and note stack-depth limits; do not claim recursion is always faster.",
      "Memoization is an optimization for suitable pure subproblems; do not claim it always changes the result.",
      "Keep the topic in algorithms/recursion; exclude Bitcoin, neural networks, and quantum entanglement.",
    ],
    rationaleSummary:
      "The direction makes base cases, stack frames, and unwinding physically legible while correcting common efficiency and termination misconceptions.",
  },
  "physics/quantum_information_entanglement": {
    creativeApproach:
      "Entangled-pair correlation / abstract quantum laboratory: a joint-state diagram, detector correlation matrix, and an explicit no-signaling boundary.",
    visualIdentity: {
      palette: ["#12061f", "#b14bff", "#38e1ff", "#f5f3ff"],
      typography: "Clean scientific sans for labels + mono for state notation",
      motif: "Entangled pair and correlation lattice",
    },
    medium: "Abstract conceptual 2D with scientific-simulation overlays",
    cameraMovement:
      "Slow orbit around the pair, split-screen correlation comparison, and a deliberate pull-back to the no-FTL boundary; no arrows implying signals.",
    lighting:
      "Precise neon glow in a dark void; restrained saturation; a neutral divider for the classical-comparison boundary.",
    colorGrade: "Violet/magenta/cyan accents on deep indigo; avoid sci-fi weapon flashes.",
    transitions: "Crossfade for state/correlation; cut on measurement comparison.",
    pacing: "Careful and deliberate; include a explicit no-signaling beat before any application discussion.",
    sceneDirections: [
      {
        objective: "Show superposition, an entangled pair, and a Bell state as a non-separable joint state.",
        visualMedium: "abstract_conceptual",
        visualMetaphor: "Two particles linked by a shared joint-state lattice; the state cannot be split into two independent product states.",
        camera: "Slow orbit around the pair; subtle zoom on the joint-state expression.",
        lightingColor: "Violet/magenta state glow with cyan measurement accents.",
        transition: "Crossfade",
        pacing: "Calm establishment; keep the state notation readable.",
        rationale: "Makes non-factorizability visible without using misleading FTL or classical-correlation imagery.",
      },
      {
        objective: "Show measurement outcomes and correlations across settings.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "Two detectors produce random individual outcomes; a comparison panel reveals correlated statistics for chosen bases.",
        camera: "Split-screen detectors, then a correlation-matrix view; no inter-detector signal arrow.",
        lightingColor: "Cyan detector pulses with magenta correlation highlights.",
        transition: "Cut on measurement comparison",
        pacing: "Deliberate: random outcomes first, then correlation; explicitly require classical comparison.",
        rationale: "Shows correlations without implying faster-than-light messaging or that one measurement changes the past.",
      },
      {
        objective: "Show Bell nonlocality, the no-communication limit, and decoherence.",
        visualMedium: "cinematic_explainer",
        visualMetaphor: "A Bell-test comparison with a locked classical-channel boundary; a decoherence environment gently breaks the joint state.",
        camera: "Pull-back to the full experiment; slow drift into the decoherence environment.",
        lightingColor: "Neutral classical-channel gray with violet decoherence fade.",
        transition: "Crossfade",
        pacing: "Clear no-signaling beat, then a measured decoherence explanation.",
        rationale: "Distinguishes Bell nonlocality from signaling, includes the no-communication limit, and notes decoherence.",
      },
    ],
    visualMetaphors: ["entangled pair", "correlation lattice", "detector split-screen", "classical-channel boundary"],
    accuracyNotes: [
      "Do not show a signal or message traveling faster than light between detectors.",
      "State that individual outcomes are random and correlations require classical comparison.",
      "Distinguish entanglement from classical correlation and from matter teleportation; mention decoherence.",
      "Keep the topic in quantum physics/information; exclude Bitcoin, neural networks, sorting, and genetic algorithms.",
    ],
    rationaleSummary:
      "The direction makes joint-state non-separability and measurement correlations legible while enforcing the no-signaling and decoherence boundaries.",
  },
  "computer_science/algorithms_genetic": {
    creativeApproach:
      "Evolutionary landscape / breeding population: a 2D/3D fitness terrain with population cards, selection, crossover, mutation, and a generational loop.",
    visualIdentity: {
      palette: ["#0d1b1a", "#4f9d69", "#f2b134", "#f7f3e8"],
      typography: "Organic sans for narrative + mono for fitness scores",
      motif: "Population cards, fitness ridge, and generation loop",
    },
    medium: "2D/3D hybrid simulation with organic terrain",
    cameraMovement:
      "Drone-like sweep across the fitness landscape, close-ups on selection/crossover/mutation, then a top-down generational loop.",
    lighting:
      "Warm natural light on the terrain; glowing fitness points; cool accents for operators.",
    colorGrade: "Earth/forest green base with amber fitness and coral mutation accents.",
    transitions: "Crossfade between generations; cut on selection/operator actions.",
    pacing: "Generational rhythm; clear loop, with a deliberate operator beat before the next generation.",
    sceneDirections: [
      {
        objective: "Show a population and real fitness evaluation.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "Population cards on a fitness landscape; each card is scored by a real objective function.",
        camera: "Drone-like sweep across the landscape, then close-up on scoring.",
        lightingColor: "Warm terrain light with amber fitness points.",
        transition: "Crossfade",
        pacing: "Establish the population, then show scoring explicitly.",
        rationale: "Makes fitness problem-specific and prevents decorative or arbitrarily high scores.",
      },
      {
        objective: "Show selection, crossover, and mutation producing offspring.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "Selection tournament/ranking, parent cards recombining at a crossover point, and a mutation spark that preserves diversity.",
        camera: "Close-up on operators, then lateral pull-back to offspring.",
        lightingColor: "Cool selection/cyan, warm crossover/amber, coral mutation spark.",
        transition: "Cut on operator actions",
        pacing: "Clear operator sequence; avoid implying crossover/mutation always improve fitness.",
        rationale: "Shows the evolutionary operators as stochastic, diversity-preserving steps with no guaranteed global optimum.",
      },
      {
        objective: "Show the next generation and repeated generational loop.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A generation loop: offspring/elites form the next population, re-evaluate fitness, and repeat until a stopping criterion.",
        camera: "Top-down loop; split view of generations / convergence plot.",
        lightingColor: "Green generation glow with amber convergence line.",
        transition: "Crossfade",
        pacing: "Rhythmic loop, then a conclusive stop/return-best beat.",
        rationale: "Shows the generational process and stopping criteria without claiming guaranteed optimality.",
      },
    ],
    visualMetaphors: ["population cards", "fitness ridge", "selection tournament", "generation loop"],
    accuracyNotes: [
      "Use a real objective/fitness function; results are stochastic and not guaranteed globally optimal.",
      "Preserve diversity; do not imply crossover/mutation always improve fitness.",
      "Keep the topic in computational evolutionary search; exclude Bitcoin, neural networks, quantum, and sorting.",
    ],
    rationaleSummary:
      "The direction makes the evolutionary loop and operator roles visible while keeping fitness, stochasticity, and the lack of a global-optimum guarantee explicit.",
  },
  "computer_science/algorithms_sorting": {
    creativeApproach:
      "Data-viz sorting orchestra: high-contrast bars/tiles, a quicksort partition split, a merge-sort split/merge, and a final complexity/stability label.",
    visualIdentity: {
      palette: ["#0f172a", "#22d3ee", "#f59e0b", "#fb7185", "#f8fafc"],
      typography: "Clean grotesk for labels + mono for complexity and comparisons",
      motif: "Bars, pivot, merge runs, and complexity badges",
    },
    medium: "2D data visualization with algorithm animation",
    cameraMovement:
      "Rhythmic bar tracking, split-screen quicksort vs merge, and a pull-back to complexity/stability labels.",
    lighting:
      "Crisp studio light; cyan compare/swap highlights, amber pivot/merge, coral instability/limit accents.",
    colorGrade: "Slate/cyan/amber/coral with high contrast and clear semantic color roles.",
    transitions: "Cut on compare/swap; crossfade on merge; hold on final sorted reveal.",
    pacing: "Rhythmic comparison beat, deliberate partition/merge beats, then a clean sorted reveal.",
    sceneDirections: [
      {
        objective: "Show comparison sorting with compare/exchange on an array.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "Bars/tiles compared and swapped; a comparison counter increments with each exchange.",
        camera: "Rhythmic tracking across bars; cut on each compare/swap.",
        lightingColor: "Cyan comparisons with amber swaps.",
        transition: "Cut",
        pacing: "Rhythmic and legible; avoid implying every algorithm uses the same moves.",
        rationale: "Establishes comparison-based sorting and the concrete move set before partitioning/merging.",
      },
      {
        objective: "Show quicksort partition and its worst/average complexity.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "A pivot splits bars into lower/upper groups; recursive partitions continue; a complexity badge shows worst O(n²) vs typical O(n log n).",
        camera: "Split-screen partition, then pull-back to complexity badge.",
        lightingColor: "Amber pivot, cyan partitions, coral worst-case accent.",
        transition: "Crossfade",
        pacing: "Deliberate partition beat, then a clear complexity caveat.",
        rationale: "Shows partitioning and the input/pivot-dependent complexity without claiming quicksort is always O(n log n).",
      },
      {
        objective: "Show merge sort divide-and-conquer, O(n log n), and stability/in-place differences.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "Array split into halves, sorted runs merged; a stability marker and an in-place/extra-memory label.",
        camera: "Split/merge rhythm, then a pull-back to complexity and stability labels.",
        lightingColor: "Cyan merge runs with green stability/neutral memory accents.",
        transition: "Crossfade",
        pacing: "Clear split/merge rhythm, then a conclusive complexity comparison.",
        rationale: "Shows merge mechanics and distinguishes complexity/stability/in-place properties without overgeneralizing.",
      },
    ],
    visualMetaphors: ["bar sorting", "pivot partition", "merge runs", "complexity/stability badges"],
    accuracyNotes: [
      "State that complexities depend on algorithm, input, and assumptions; quicksort is not always O(n log n), merge sort is not always in-place.",
      "Distinguish comparison sorting from non-comparison sorting if mentioned; do not claim stability universally.",
      "Keep the topic in algorithms/sorting; exclude Bitcoin, neural networks, quantum entanglement, and genetic algorithms.",
    ],
    rationaleSummary:
      "The direction makes compare/swap, partition, and merge mechanics visually distinct while giving explicit complexity/stability caveats.",
  },
  "computer_science/algorithms_merge_sort": {
    creativeApproach:
      "Merge-split orchestra: recursive array halving, a two-pointer merge walk, and a stability/complexity certificate. Clean 2D data animation with one recurring merge-run visual.",
    visualIdentity: {
      palette: ["#0b1220", "#38bdf8", "#a78bfa", "#34d399", "#f8fafc"],
      typography: "Geometric sans for labels + mono for recurrence and complexity",
      motif: "Split halves, two merge pointers, and a stability stamp",
    },
    medium: "2D data animation with recursive split/merge storyboard",
    cameraMovement:
      "Top-down array tracking, rhythmic split cuts, then a lateral merge walk; slow push-in on the stability rule.",
    lighting:
      "Crisp studio light; cyan split pointers, violet merge runs, green stability accent, neutral complexity label.",
    colorGrade: "Deep navy base with cyan/violet/green semantic roles; no generic stock market imagery.",
    transitions: "Cut on split; crossfade on merge; hold on final complexity/stability card.",
    pacing: "Recursive split rhythm, clear merge beat, then a deliberate complexity/stability conclusion.",
    sceneDirections: [
      {
        objective: "Show Merge Sort, Split Half, and Conquer Sorted Halves.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "An array splitting into halves repeatedly until one-element base cases; recursive outlines show the call tree.",
        camera: "Top-down tracking with rhythmic split cuts; pull-back to the recursion tree.",
        lightingColor: "Cyan split edges with violet recursion outlines.",
        transition: "Cut",
        pacing: "Rhythmic halving, then a clear base-case beat.",
        rationale: "Makes the divide step and recursive base case concrete before merging.",
      },
      {
        objective: "Show Merge Two Sorted Runs with a two-pointer compare and stability tie rule.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "Two sorted runs advancing front pointers; the smaller value is appended, and a left-run tie marker preserves stability.",
        camera: "Lateral merge walk with a tight push-in on the tie rule.",
        lightingColor: "Violet run edges with green stability highlight.",
        transition: "Crossfade",
        pacing: "Deliberate merge comparisons, then a clear tie example.",
        rationale: "Shows the merge mechanism and why taking the left run on ties preserves stability.",
      },
      {
        objective: "Show Complexity O(n log n) and O(n) auxiliary space, and why merge sort is not in-place.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A merge tree with O(log n) levels and O(n) per-level work; an extra output buffer is shown alongside the array.",
        camera: "Pull-back to the merge tree, then a static complexity/memory card.",
        lightingColor: "Cyan complexity text with neutral memory-buffer accents.",
        transition: "Crossfade",
        pacing: "Calm and conclusive; separate time from space.",
        rationale: "States the standard complexity and auxiliary-space cost without overgeneralizing.",
      },
    ],
    visualMetaphors: ["recursive split tree", "two-pointer merge", "stability stamp", "complexity/memory card"],
    accuracyNotes: [
      "State O(n log n) time and O(n) auxiliary space under the standard model.",
      "Do not claim merge sort is in-place.",
      "Explain stability as taking the left run on equal keys, not a universal property of all merges.",
      "Keep the topic in algorithms/merge sort; exclude Bitcoin, neural networks, and quantum entanglement.",
    ],
    rationaleSummary:
      "The direction separates divide, merge, and complexity/stability claims while keeping the animation grounded in the actual algorithm.",
  },
  "algorithms/pathfinding_ast": {
    creativeApproach:
      "Graph-orbit navigation: a weighted graph with a start/goal pair, frontier nodes ordered by f=g+h, and a heuristic arrow to the goal. Precise 2D diagram with a moving frontier cursor.",
    visualIdentity: {
      palette: ["#0f172a", "#38bdf8", "#fbbf24", "#f87171", "#f8fafc"],
      typography: "Clean grotesk for graph labels + mono for f/g/h values",
      motif: "Graph nodes, frontier cursor, and f=g+h equation strip",
    },
    medium: "2D graph diagram with algorithm animation",
    cameraMovement:
      "Slow orbit around the graph, lateral frontier tracking, then a tight push-in on the goal expansion.",
    lighting:
      "Crisp studio light; cyan frontier nodes, amber heuristic arrows, red inadmissible/warning accents, neutral labels.",
    colorGrade: "Slate/cyan/amber/red semantic contrast; restrained saturation.",
    transitions: "Cut on frontier expansion; crossfade on path reconstruction; hold on final path.",
    pacing: "Explore/relax rhythm, a clear heuristic explanation, then a conclusive optimal-path reveal.",
    sceneDirections: [
      {
        objective: "Show A* Search, Graph Search, and Priority Queue.",
        visualMedium: "abstract_conceptual",
        visualMetaphor: "A weighted graph with start/goal nodes; a priority-queue lane holds frontier candidates ordered by f.",
        camera: "Slow orbit around the graph; lateral tracking along the frontier lane.",
        lightingColor: "Cyan graph nodes with amber frontier lane.",
        transition: "Crossfade",
        pacing: "Calm setup; one node/edge group per beat.",
        rationale: "Establishes the graph search problem and the priority-queue frontier before cost evaluation.",
      },
      {
        objective: "Show g Cost, h Cost, and f Cost with f(n)=g(n)+h(n).",
        visualMedium: "mathematical_visualization",
        visualMetaphor: "Node cards labeled g, h, and f; a live equation strip computes f=g+h while the frontier cursor moves.",
        camera: "Tight push-in on one node; split view of g/h/f values.",
        lightingColor: "Amber g, green h, cyan f accents.",
        transition: "Cut",
        pacing: "Pause on the equation, then show expansion order.",
        rationale: "Makes the f=g+h evaluation explicit and distinguishes actual cost from heuristic estimate.",
      },
      {
        objective: "Show Admissible Heuristic and Optimal Path under standard assumptions.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A heuristic arrow to the goal marked admissible; the chosen path reconstructs with a clear optimal-path label.",
        camera: "Lateral pull-back to the full graph, then a static optimal-path card.",
        lightingColor: "Green admissible/optimal accents with red caution for non-admissible cases.",
        transition: "Crossfade",
        pacing: "Deliberate heuristic explanation, then a conclusive path reveal.",
        rationale: "Connects admissibility to optimality without claiming every heuristic is admissible.",
      },
    ],
    visualMetaphors: ["weighted graph", "frontier priority queue", "f=g+h equation strip", "admissible heuristic arrow"],
    accuracyNotes: [
      "State that optimality depends on an admissible heuristic and standard graph-search assumptions.",
      "Do not claim any heuristic is admissible or that A* is always optimal.",
      "Explain that h is an estimate, not the true distance, unless known.",
      "Keep the topic in algorithms/pathfinding; exclude Bitcoin, neural networks, and quantum entanglement.",
    ],
    rationaleSummary:
      "The direction makes the f=g+h decision rule and the admissibility/optimality condition explicit while keeping the graph visual concrete.",
  },
  "biology/molecular_dna_replication": {
    creativeApproach:
      "Molecular replication journey: a double helix unwinding at a fork, leading and lagging strand synthesis, and Okazaki fragment ligation. Stylized 2D biology animation with clear enzyme callouts.",
    visualIdentity: {
      palette: ["#0b1220", "#60a5fa", "#f472b6", "#34d399", "#f8fafc"],
      typography: "Clean humanist sans for labels + mono for base/strand notation",
      motif: "Replication fork, leading/lagging lanes, and fragment ligation",
    },
    medium: "2D molecular animation with diagram callouts",
    cameraMovement:
      "Slow push-in on the fork, lateral tracking along leading/lagging lanes, then a pull-back to the full replication model.",
    lighting:
      "Soft studio light; blue helicase/fork, pink primer/fragments, green ligase/joining, neutral labels.",
    colorGrade: "Deep navy base with blue/pink/green semantic roles; no generic bio-stock imagery.",
    transitions: "Cut on fork movement; crossfade on strand synthesis; hold on final daughter duplexes.",
    pacing: "Unwind/priming beat, continuous vs discontinuous synthesis, then ligation and conclusion.",
    sceneDirections: [
      {
        objective: "Show Double Helix, Helicase, and Replication Primer.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A double helix unwinding at a fork; an RNA primer laid at the template to start synthesis.",
        camera: "Macro push-in on the fork; slow orbit around the unwound template.",
        lightingColor: "Blue fork/helix with pink primer accent.",
        transition: "Cut",
        pacing: "Calm and precise; separate unwinding from priming.",
        rationale: "Establishes the template, unwinding enzyme, and primer requirement before polymerase synthesis.",
      },
      {
        objective: "Show DNA Polymerase, Leading Strand, and Lagging Strand.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "Two lanes: continuous leading synthesis toward the fork and discontinuous lagging synthesis with Okazaki fragments.",
        camera: "Lateral lane tracking; split view of leading vs lagging.",
        lightingColor: "Blue leading lane with pink lagging fragments.",
        transition: "Crossfade",
        pacing: "Clear continuous/discontinuous contrast, then a direction callout.",
        rationale: "Shows polymerase action and the leading/lagging asymmetry without swapping them.",
      },
      {
        objective: "Show Okazaki Fragments and DNA Ligase joining them.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "Short lagging fragments with primer removal/gap filling, then a ligase seam joining adjacent fragments.",
        camera: "Tight push-in on a fragment junction; pull-back to the completed lagging lane.",
        lightingColor: "Pink fragments with green ligase seam.",
        transition: "Crossfade",
        pacing: "Deliberate fragment/join beat, then a conclusive completion card.",
        rationale: "Explains fragment synthesis, primer replacement, and ligation in the standard model.",
      },
    ],
    visualMetaphors: ["replication fork", "leading/lagging lanes", "Okazaki fragments", "ligase seam"],
    accuracyNotes: [
      "State that DNA polymerase needs a primer with a free 3'-OH.",
      "Explain leading versus lagging strand directionality without swapping them.",
      "Note primer removal/replacement and gap sealing in the standard model.",
      "Keep the topic in biology/molecular replication; exclude Bitcoin, neural networks, and quantum entanglement.",
    ],
    rationaleSummary:
      "The direction makes the replication fork, strand asymmetry, and fragment ligation concrete while keeping enzyme roles accurate.",
  },
  "physics/mechanics_projectile_motion": {
    creativeApproach:
      "Projectile lab: a launcher, a split velocity-vector diagram, a parabolic path, and a level-range formula. Clean 2D physics animation with a moving tracer.",
    visualIdentity: {
      palette: ["#0b1220", "#38bdf8", "#fbbf24", "#f87171", "#f8fafc"],
      typography: "Clean geometric sans for labels + mono for formulas",
      motif: "Launcher, velocity vector split, parabolic path, range marker",
    },
    medium: "2D physics animation with vector diagrams",
    cameraMovement:
      "Side-on tracking of the projectile, vector push-ins at launch and apex, then a pull-back to the range marker.",
    lighting:
      "Crisp studio light; cyan horizontal component, amber vertical component, red gravity/g caution, neutral trajectory.",
    colorGrade: "Navy/cyan/amber/red semantic contrast; restrained saturation.",
    transitions: "Cut on launch/apex; crossfade on formula cards; hold on final range.",
    pacing: "Launch/component beat, trajectory motion, then a conclusive range/ideal-model note.",
    sceneDirections: [
      {
        objective: "Show Gravity, Initial Velocity, and Launch Angle.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A launcher releases a projectile; a velocity vector splits into components while a gravity arrow acts downward.",
        camera: "Side-on wide shot; tight push-in on the vector split at launch.",
        lightingColor: "Cyan horizontal component, amber vertical component, red gravity.",
        transition: "Cut",
        pacing: "Calm launch setup; one component group per beat.",
        rationale: "Establishes the initial conditions and the constant downward acceleration before motion.",
      },
      {
        objective: "Show Horizontal Velocity, Vertical Velocity, and Parabolic Trajectory.",
        visualMedium: "algorithm_animation",
        visualMetaphor: "A tracer moves along a parabolic path while horizontal velocity stays constant and vertical velocity changes under gravity.",
        camera: "Side-on tracking along the path; split view of components at two times.",
        lightingColor: "Cyan horizontal, amber vertical, neutral trajectory.",
        transition: "Crossfade",
        pacing: "Rhythmic motion with clear component callouts; pause at apex.",
        rationale: "Shows independent horizontal and vertical motion and the resulting parabolic shape.",
      },
      {
        objective: "Show Horizontal Range and Air Resistance in the ideal model.",
        visualMedium: "scientific_simulation",
        visualMetaphor: "A level-ground range marker plus a comparison of ideal parabolic path vs a damped drag path.",
        camera: "Pull-back to range marker; then a split comparison of ideal vs air-resistance path.",
        lightingColor: "Cyan range marker with red air-resistance caution.",
        transition: "Crossfade",
        pacing: "Clear range calculation, then a deliberate model-limit note.",
        rationale: "States the ideal range result and warns that air resistance changes the path.",
      },
    ],
    visualMetaphors: ["launcher", "velocity vector split", "parabolic path", "range marker"],
    accuracyNotes: [
      "State the ideal model assumes constant g and no air resistance; note air resistance changes the path.",
      "Do not claim horizontal velocity changes under gravity in the ideal model.",
      "Do not claim vertical acceleration is zero at the apex; it is -g there.",
      "Keep the topic in physics/projectile motion; exclude Bitcoin, neural networks, and quantum entanglement.",
    ],
    rationaleSummary:
      "The direction separates launch conditions, independent motion components, and the ideal range result while flagging air-resistance limits.",
  },
};

export function buildP1CreativeDirection(
  semantic: P1SemanticUnderstanding | null
): P1CreativeDirection | null {
  if (!semantic) return null;
  const key = `${semantic.domain}/${semantic.subdomain}`;
  const spec = specs[key];
  if (!spec) return null;

  const sceneDirections: P1SceneDirection[] = spec.sceneDirections.map((s, index) => ({
    ...s,
    sceneIndex: index,
  }));

  return {
    schemaVersion: "p1.creative.v1",
    originalTopic: semantic.originalTopic,
    creativeApproach: spec.creativeApproach,
    visualIdentity: spec.visualIdentity,
    medium: spec.medium,
    cameraMovement: spec.cameraMovement,
    lighting: spec.lighting,
    colorGrade: spec.colorGrade,
    transitions: spec.transitions,
    pacing: spec.pacing,
    sceneDirections,
    visualMetaphors: spec.visualMetaphors,
    accuracyNotes: spec.accuracyNotes,
    confidence: 0.96,
    rationaleSummary: spec.rationaleSummary,
  };
}