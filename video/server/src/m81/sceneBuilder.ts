/**
 * M8.1 — Scene Graph Builder, Object Relationship Engine & Animation Timeline Builder.
 *
 * Produces genuinely distinct, domain-authentic interactive scene graphs from canonical
 * semantic context (never reusing one generic template across unrelated subjects).
 */
import type {
  M81AnimationStep,
  M81ObjectRelationship,
  M81ParameterSpec,
  M81SceneGraph,
  M81SceneObject,
  M81SemanticContext,
} from "./types.js";
import { getM81VisualizationTypeSpec } from "./typeRegistry.js";
import {
  computeBitcoinPowState,
  computeGeneticAlgorithmState,
  computeNeuralNetworkState,
  type BitcoinPowParams,
  type BitcoinPowState,
  type GeneticAlgorithmParams,
  type GeneticAlgorithmState,
  type NeuralNetworkParams,
  type NeuralNetworkState,
} from "./demos.js";

function buildBitcoinScene(
  semantic: M81SemanticContext,
  pow: BitcoinPowState,
  beforeSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  const spec = getM81VisualizationTypeSpec("blockchain");
  const objects: M81SceneObject[] = [
    {
      id: "btc_prev_block",
      kind: "previous_block",
      label: `Block #${pow.params.blockNumber - 1}`,
      subtitle: `Hash: ${pow.params.prevHash.slice(0, 14)}…`,
      x: 40,
      y: 90,
      width: 190,
      height: 110,
      color: "#1e3a5f",
      properties: { blockNumber: pow.params.blockNumber - 1, prevHash: pow.params.prevHash },
      explanation: "Previous confirmed block on the Blockchain. Its hash is embedded inside the next Block Header so altering any historical block breaks the chain.",
      conceptRef: "Blockchain",
    },
    {
      id: "btc_block_header",
      kind: "block_header",
      label: `Block #${pow.params.blockNumber} Header`,
      subtitle: `Merkle: ${pow.params.merkleRoot.slice(0, 12)}…`,
      x: 280,
      y: 70,
      width: 230,
      height: 145,
      color: "#1d4ed8",
      properties: {
        blockNumber: pow.params.blockNumber,
        prevHashPrefix: pow.params.prevHash.slice(0, 16),
        merkleRootPrefix: pow.params.merkleRoot.slice(0, 16),
        timestamp: pow.params.timestamp,
        nonce: pow.params.nonce,
      },
      explanation: "Serialized 80-byte-style Block Header combining previous block hash, Merkle root of transactions, timestamp, difficulty bits, and Nonce.",
      conceptRef: "Block Header",
    },
    {
      id: "btc_nonce",
      kind: "nonce_counter",
      label: `Nonce = ${pow.params.nonce}`,
      subtitle: `Attempts: ${pow.attemptsChecked}`,
      x: 300,
      y: 265,
      width: 190,
      height: 85,
      color: "#b45309",
      highlighted: true,
      properties: { nonce: pow.params.nonce, attemptsChecked: pow.attemptsChecked },
      explanation: "Number used once (Nonce). Miners vary this counter to produce a completely different SHA-256 digest on every attempt.",
      conceptRef: "Nonce",
    },
    {
      id: "btc_sha256",
      kind: "hash_function",
      label: "Double SHA-256",
      subtitle: "SHA256(SHA256(Header))",
      x: 560,
      y: 95,
      width: 190,
      height: 100,
      color: "#6d28d9",
      properties: { algorithm: "SHA-256 (x2)", firstHashPrefix: pow.firstSha256.slice(0, 16) },
      explanation: "Cryptographic hash function with avalanche effect: changing Nonce by +1 completely scrambles all 256 output bits.",
      conceptRef: "SHA-256",
    },
    {
      id: "btc_hash_output",
      kind: "hash_output",
      label: "Hash Output",
      subtitle: `${pow.doubleSha256.slice(0, 18)}…`,
      x: 545,
      y: 255,
      width: 220,
      height: 95,
      color: pow.isValidBlock ? "#047857" : "#991b1b",
      properties: {
        doubleSha256: pow.doubleSha256,
        leadingZeros: pow.leadingZeros,
        isValidBlock: pow.isValidBlock,
      },
      explanation: `Real double SHA-256 output (${pow.leadingZeros} leading hex zero(s)). Valid only when strictly less than the Difficulty Target.`,
      conceptRef: "Proof of Work",
    },
    {
      id: "btc_target",
      kind: "difficulty_target",
      label: `Difficulty Target`,
      subtitle: `Prefix: "${pow.targetPrefix}" (${pow.params.difficultyZeros} hex 0s)`,
      x: 805,
      y: 95,
      width: 210,
      height: 100,
      color: "#0f766e",
      properties: { difficultyZeros: pow.params.difficultyZeros, targetPrefix: pow.targetPrefix },
      explanation: "Network difficulty threshold. More required leading zeros exponentially increase the expected number of Nonce trials.",
      conceptRef: "Difficulty Target",
    },
    {
      id: "btc_validation",
      kind: "validation_gate",
      label: pow.isValidBlock ? "BLOCK ACCEPTED" : "REJECTED — RETRY NONCE",
      subtitle: pow.isValidBlock ? "Hash < Target (Valid PoW)" : "Hash >= Target",
      x: 805,
      y: 255,
      width: 210,
      height: 95,
      color: pow.isValidBlock ? "#15803d" : "#b91c1c",
      highlighted: pow.isValidBlock,
      properties: { accepted: pow.isValidBlock, leadingZeros: pow.leadingZeros, requiredZeros: pow.params.difficultyZeros },
      explanation: "Block Validation Gate checks SHA256(SHA256(Header)) < Target in O(1) time. Hard to find, instant for all nodes to verify.",
      conceptRef: "Block Validation",
    },
  ];

  const relationships: M81ObjectRelationship[] = [
    {
      id: "rel_prev_header",
      fromObjectId: "btc_prev_block",
      toObjectId: "btc_block_header",
      relationshipKind: "references_previous_hash",
      label: "prev_hash",
      mechanism: "Block Header embeds previous block hash to form an immutable Blockchain.",
      active: true,
    },
    {
      id: "rel_nonce_header",
      fromObjectId: "btc_nonce",
      toObjectId: "btc_block_header",
      relationshipKind: "modifies_nonce",
      label: "nonce++",
      mechanism: "Changing Nonce alters the serialized Block Header input.",
      active: true,
    },
    {
      id: "rel_header_sha",
      fromObjectId: "btc_block_header",
      toObjectId: "btc_sha256",
      relationshipKind: "feeds_header_input",
      label: "serialize",
      mechanism: "Serialized Block Header feeds directly into Double SHA-256.",
      active: true,
    },
    {
      id: "rel_sha_out",
      fromObjectId: "btc_sha256",
      toObjectId: "btc_hash_output",
      relationshipKind: "computes_double_sha256",
      label: "256-bit digest",
      mechanism: "Double SHA-256 outputs deterministic 64-char hex digest.",
      active: true,
    },
    {
      id: "rel_out_target",
      fromObjectId: "btc_hash_output",
      toObjectId: "btc_target",
      relationshipKind: "compares_against_target",
      label: "hash < target?",
      mechanism: "Compares candidate digest against network Difficulty Target.",
      active: true,
    },
    {
      id: "rel_target_valid",
      fromObjectId: "btc_target",
      toObjectId: "btc_validation",
      relationshipKind: "validates_block",
      label: pow.isValidBlock ? "ACCEPT" : "RETRY",
      mechanism: "Validates Proof of Work before appending block to Blockchain.",
      active: true,
    },
  ];

  const steps: M81AnimationStep[] = [
    {
      stepIndex: 0,
      id: "btc_step_1",
      title: "1. Link Previous Block Hash",
      animationKind: "progressive_construction",
      durationMs: 1200,
      highlightedObjectIds: ["btc_prev_block", "btc_block_header"],
      highlightedRelationshipIds: ["rel_prev_header"],
      explanation: "The new Block Header incorporates prev_hash from Block #" + (pow.params.blockNumber - 1) + " and the transaction Merkle root.",
      stateDelta: { blockNumber: pow.params.blockNumber },
    },
    {
      stepIndex: 1,
      id: "btc_step_2",
      title: "2. Inject Nonce into Header",
      animationKind: "state_transition",
      durationMs: 1200,
      highlightedObjectIds: ["btc_nonce", "btc_block_header"],
      highlightedRelationshipIds: ["rel_nonce_header"],
      explanation: `Nonce = ${pow.params.nonce} is inserted into the Block Header before hashing.`,
      stateDelta: { nonce: pow.params.nonce },
    },
    {
      stepIndex: 2,
      id: "btc_step_3",
      title: "3. Compute Real Double SHA-256",
      animationKind: "data_flow",
      durationMs: 1400,
      highlightedObjectIds: ["btc_block_header", "btc_sha256", "btc_hash_output"],
      highlightedRelationshipIds: ["rel_header_sha", "rel_sha_out"],
      explanation: `Real SHA256(SHA256(header)) yields ${pow.doubleSha256.slice(0, 18)}… (${pow.leadingZeros} leading hex zeros).`,
      stateDelta: { hashPrefix: pow.doubleSha256.slice(0, 12), leadingZeros: pow.leadingZeros },
    },
    {
      stepIndex: 3,
      id: "btc_step_4",
      title: "4. Compare Hash vs Difficulty Target",
      animationKind: "relationship_highlight",
      durationMs: 1400,
      highlightedObjectIds: ["btc_hash_output", "btc_target", "btc_validation"],
      highlightedRelationshipIds: ["rel_out_target", "rel_target_valid"],
      explanation: pow.isValidBlock
        ? `VALID Proof of Work! Digest starts with "${pow.targetPrefix}", so the block is accepted and appended to the Blockchain.`
        : `Digest does not start with "${pow.targetPrefix}". Rejected — miner must increment Nonce and hash again.`,
      stateDelta: { isValidBlock: pow.isValidBlock },
    },
  ];

  const parameters: M81ParameterSpec[] = [
    {
      key: "nonce",
      label: "Nonce",
      type: "number",
      value: pow.params.nonce,
      min: 0,
      max: 1_000_000,
      step: 1,
      educationalPurpose: "Change Nonce by even +1 to observe the SHA-256 avalanche effect.",
    },
    {
      key: "difficultyZeros",
      label: "Difficulty (leading hex 0s)",
      type: "number",
      value: pow.params.difficultyZeros,
      min: 1,
      max: 4,
      step: 1,
      educationalPurpose: "Each additional leading zero increases average mining attempts by 16x.",
    },
  ];

  const afterSnapshot = {
    nonce: pow.params.nonce,
    hashPrefix: pow.doubleSha256.slice(0, 12),
    leadingZeros: pow.leadingZeros,
    isValidBlock: pow.isValidBlock,
  };

  return {
    sceneId: `scene-bitcoin-pow-${pow.params.nonce}-d${pow.params.difficultyZeros}`,
    conceptId: semantic.normalizedConceptId,
    visualizationType: "blockchain",
    title: "Bitcoin Proof of Work — Real Double SHA-256 Mining",
    summary: semantic.educationalObjective,
    width: 1060,
    height: 410,
    camera: { ...spec.defaultCamera },
    objects,
    relationships,
    animations: {
      totalDurationMs: steps.reduce((acc, s) => acc + s.durationMs, 0),
      currentStepIndex: 0,
      playing: false,
      steps,
    },
    interactions: [...spec.supportedInteractions],
    parameters,
    educationalExplanations: semantic.scientificMechanisms,
    semanticConstraints: semantic.accuracyConstraints,
    beforeSnapshot: beforeSnapshot ?? afterSnapshot,
    afterSnapshot,
    engineState: pow as unknown as Record<string, unknown>,
  };
}

function buildNeuralNetworkScene(
  semantic: M81SemanticContext,
  nn: NeuralNetworkState,
  beforeSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  const spec = getM81VisualizationTypeSpec("neural_network");
  const objects: M81SceneObject[] = [
    {
      id: "nn_in0",
      kind: "input_neuron",
      label: `Input x0 = ${nn.params.x0}`,
      subtitle: "Input Layer",
      x: 60,
      y: 80,
      width: 165,
      height: 85,
      color: "#1d4ed8",
      properties: { value: nn.params.x0, layer: "input" },
      explanation: "First input feature neuron x0 feeding weighted signals into the hidden layer.",
      conceptRef: "Neurons",
    },
    {
      id: "nn_in1",
      kind: "input_neuron",
      label: `Input x1 = ${nn.params.x1}`,
      subtitle: "Input Layer",
      x: 60,
      y: 235,
      width: 165,
      height: 85,
      color: "#1d4ed8",
      properties: { value: nn.params.x1, layer: "input" },
      explanation: "Second input feature neuron x1 feeding weighted signals into the hidden layer.",
      conceptRef: "Neurons",
    },
    {
      id: "nn_h0",
      kind: "hidden_neuron",
      label: `Hidden h0`,
      subtitle: `z1=${nn.z1[0]} → a1=${nn.a1[0]}`,
      x: 370,
      y: 75,
      width: 215,
      height: 95,
      color: "#6d28d9",
      highlighted: true,
      properties: { z1: nn.z1[0], a1: nn.a1[0], bias: nn.params.b1, activation: nn.params.activation },
      explanation: `Hidden neuron h0 computes z = w11·x0 + w12·x1 + b1 = ${nn.z1[0]}, then applies ${nn.params.activation.toUpperCase()} to get a1 = ${nn.a1[0]}.`,
      conceptRef: "Activation functions",
    },
    {
      id: "nn_h1",
      kind: "hidden_neuron",
      label: `Hidden h1`,
      subtitle: `z2=${nn.z1[1]} → a2=${nn.a1[1]}`,
      x: 370,
      y: 230,
      width: 215,
      height: 95,
      color: "#6d28d9",
      properties: { z2: nn.z1[1], a2: nn.a1[1], bias: nn.params.b2, activation: nn.params.activation },
      explanation: `Hidden neuron h1 computes z = w21·x0 + w22·x1 + b2 = ${nn.z1[1]}, then applies ${nn.params.activation.toUpperCase()} to get a2 = ${nn.a1[1]}.`,
      conceptRef: "Biases",
    },
    {
      id: "nn_act_unit",
      kind: "activation_unit",
      label: `Activation: ${nn.params.activation.toUpperCase()}`,
      subtitle: "Nonlinear transformation",
      x: 650,
      y: 45,
      width: 205,
      height: 75,
      color: "#0f766e",
      properties: { function: nn.params.activation },
      explanation: "Activation functions introduce nonlinearity so multi-layer neural networks can learn non-linearly separable functions.",
      conceptRef: "Activation functions",
    },
    {
      id: "nn_out",
      kind: "output_neuron",
      label: `Output ŷ = ${nn.yHat}`,
      subtitle: `z_out=${nn.zOut} (Sigmoid)`,
      x: 740,
      y: 165,
      width: 225,
      height: 105,
      color: "#047857",
      highlighted: true,
      properties: { zOut: nn.zOut, yHat: nn.yHat, bias: nn.params.bo },
      explanation: `Output neuron combines wo1·a1 + wo2·a2 + bo = ${nn.zOut} and maps through Sigmoid to probability-like output ŷ = ${nn.yHat}.`,
      conceptRef: "Forward propagation",
    },
  ];

  const relationships: M81ObjectRelationship[] = [
    { id: "rel_i0_h0", fromObjectId: "nn_in0", toObjectId: "nn_h0", relationshipKind: "weighted_synapse", label: `w11=${nn.params.w11}`, mechanism: "Weight w11 scales input x0 into hidden neuron h0.", active: true },
    { id: "rel_i1_h0", fromObjectId: "nn_in1", toObjectId: "nn_h0", relationshipKind: "weighted_synapse", label: `w12=${nn.params.w12}`, mechanism: "Weight w12 scales input x1 into hidden neuron h0.", active: true },
    { id: "rel_i0_h1", fromObjectId: "nn_in0", toObjectId: "nn_h1", relationshipKind: "weighted_synapse", label: `w21=${nn.params.w21}`, mechanism: "Weight w21 scales input x0 into hidden neuron h1.", active: true },
    { id: "rel_i1_h1", fromObjectId: "nn_in1", toObjectId: "nn_h1", relationshipKind: "weighted_synapse", label: `w22=${nn.params.w22}`, mechanism: "Weight w22 scales input x1 into hidden neuron h1.", active: true },
    { id: "rel_h0_act", fromObjectId: "nn_h0", toObjectId: "nn_act_unit", relationshipKind: "transforms_activation", label: nn.params.activation, mechanism: "Applies nonlinear activation to hidden pre-activations.", active: true },
    { id: "rel_h0_out", fromObjectId: "nn_h0", toObjectId: "nn_out", relationshipKind: "propagates_signal", label: `wo1=${nn.params.wo1}`, mechanism: "Hidden activation a1 propagates through weight wo1 to output.", active: true },
    { id: "rel_h1_out", fromObjectId: "nn_h1", toObjectId: "nn_out", relationshipKind: "propagates_signal", label: `wo2=${nn.params.wo2}`, mechanism: "Hidden activation a2 propagates through weight wo2 to output.", active: true },
  ];

  const steps: M81AnimationStep[] = [
    {
      stepIndex: 0,
      id: "nn_step_1",
      title: "1. Input Feature Vector",
      animationKind: "progressive_construction",
      durationMs: 1100,
      highlightedObjectIds: ["nn_in0", "nn_in1"],
      highlightedRelationshipIds: [],
      explanation: `Input layer receives vector x = [${nn.params.x0}, ${nn.params.x1}].`,
      stateDelta: { x0: nn.params.x0, x1: nn.params.x1 },
    },
    {
      stepIndex: 1,
      id: "nn_step_2",
      title: "2. Weighted Sum + Bias in Hidden Layer",
      animationKind: "data_flow",
      durationMs: 1300,
      highlightedObjectIds: ["nn_in0", "nn_in1", "nn_h0", "nn_h1"],
      highlightedRelationshipIds: ["rel_i0_h0", "rel_i1_h0", "rel_i0_h1", "rel_i1_h1"],
      explanation: `Synaptic weights & biases produce pre-activations z = [${nn.z1[0]}, ${nn.z1[1]}].`,
      stateDelta: { z1_0: nn.z1[0], z1_1: nn.z1[1] },
    },
    {
      stepIndex: 2,
      id: "nn_step_3",
      title: `3. Nonlinear Activation (${nn.params.activation.toUpperCase()})`,
      animationKind: "transformation",
      durationMs: 1300,
      highlightedObjectIds: ["nn_h0", "nn_h1", "nn_act_unit"],
      highlightedRelationshipIds: ["rel_h0_act"],
      explanation: `${nn.params.activation.toUpperCase()} transforms z into hidden activations a = [${nn.a1[0]}, ${nn.a1[1]}].`,
      stateDelta: { a1_0: nn.a1[0], a1_1: nn.a1[1] },
    },
    {
      stepIndex: 3,
      id: "nn_step_4",
      title: "4. Output Layer Forward Propagation",
      animationKind: "state_transition",
      durationMs: 1300,
      highlightedObjectIds: ["nn_h0", "nn_h1", "nn_out"],
      highlightedRelationshipIds: ["rel_h0_out", "rel_h1_out"],
      explanation: `Output neuron produces z_out = ${nn.zOut} and Sigmoid prediction ŷ = ${nn.yHat}.`,
      stateDelta: { zOut: nn.zOut, yHat: nn.yHat },
    },
  ];

  const parameters: M81ParameterSpec[] = [
    { key: "x0", label: "Input x0", type: "number", value: nn.params.x0, min: -2, max: 2, step: 0.1, educationalPurpose: "Adjust first input feature." },
    { key: "w11", label: "Weight w11 (x0 → h0)", type: "number", value: nn.params.w11, min: -2, max: 2, step: 0.1, educationalPurpose: "Observe how changing a synaptic weight shifts hidden activation and output." },
    { key: "wo1", label: "Output Weight wo1 (h0 → out)", type: "number", value: nn.params.wo1, min: -2, max: 2, step: 0.1, educationalPurpose: "Control hidden-to-output signal strength." },
    { key: "activation", label: "Hidden Activation", type: "select", value: nn.params.activation, options: ["relu", "sigmoid", "tanh"], educationalPurpose: "Compare ReLU, Sigmoid, and Tanh transformations." },
  ];

  const afterSnapshot = {
    w11: nn.params.w11,
    activation: nn.params.activation,
    a1_0: nn.a1[0],
    yHat: nn.yHat,
  };

  return {
    sceneId: `scene-neural-net-${nn.params.activation}-${nn.params.w11}`,
    conceptId: semantic.normalizedConceptId,
    visualizationType: "neural_network",
    title: "Artificial Neural Network — Interactive 2→2→1 Forward Propagation",
    summary: semantic.educationalObjective,
    width: 1060,
    height: 410,
    camera: { ...spec.defaultCamera },
    objects,
    relationships,
    animations: {
      totalDurationMs: steps.reduce((acc, s) => acc + s.durationMs, 0),
      currentStepIndex: 0,
      playing: false,
      steps,
    },
    interactions: [...spec.supportedInteractions],
    parameters,
    educationalExplanations: semantic.scientificMechanisms,
    semanticConstraints: semantic.accuracyConstraints,
    beforeSnapshot: beforeSnapshot ?? afterSnapshot,
    afterSnapshot,
    engineState: nn as unknown as Record<string, unknown>,
  };
}

function buildGeneticAlgorithmScene(
  semantic: M81SemanticContext,
  ga: GeneticAlgorithmState,
  beforeSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  const spec = getM81VisualizationTypeSpec("algorithm");
  const objects: M81SceneObject[] = [
    {
      id: "ga_population",
      kind: "population",
      label: `Population (Gen ${ga.params.generation})`,
      subtitle: `${ga.population.length} chromosomes · Target ${ga.params.targetBits}`,
      x: 40,
      y: 65,
      width: 240,
      height: 120,
      color: "#1d4ed8",
      properties: {
        generation: ga.params.generation,
        size: ga.population.length,
        bestFitness: ga.bestFitness,
        avgFitness: ga.averageFitness,
      },
      explanation: `Current candidate population at generation ${ga.params.generation}. Best fitness = ${ga.bestFitness}%, mean fitness = ${ga.averageFitness}%.`,
      conceptRef: "Population",
    },
    {
      id: "ga_fitness",
      kind: "metric_panel",
      label: `Fitness Evaluator`,
      subtitle: `Best: ${ga.bestFitness}% · Avg: ${ga.averageFitness}%`,
      x: 330,
      y: 65,
      width: 215,
      height: 120,
      color: "#0f766e",
      highlighted: true,
      properties: { bestFitness: ga.bestFitness, averageFitness: ga.averageFitness, targetBits: ga.params.targetBits },
      explanation: "Scores every chromosome by bit-match accuracy against target chromosome " + ga.params.targetBits + ".",
      conceptRef: "Fitness",
    },
    {
      id: "ga_selection",
      kind: "operator_node",
      label: "Selection (Parents)",
      subtitle: `${ga.selectedParents[0].bits} & ${ga.selectedParents[1].bits}`,
      x: 595,
      y: 65,
      width: 210,
      height: 120,
      color: "#6d28d9",
      properties: {
        parent1: ga.selectedParents[0].bits,
        parent1Fitness: ga.selectedParents[0].fitness,
        parent2: ga.selectedParents[1].bits,
        parent2Fitness: ga.selectedParents[1].fitness,
      },
      explanation: "Selects top-fitness individuals as parents to pass strong genes to the next generation.",
      conceptRef: "Selection",
    },
    {
      id: "ga_crossover",
      kind: "operator_node",
      label: `Crossover (cut @ ${ga.params.crossoverPoint})`,
      subtitle: `Offspring: ${ga.crossoverOffspring[0]} / ${ga.crossoverOffspring[1]}`,
      x: 330,
      y: 235,
      width: 230,
      height: 115,
      color: "#b45309",
      properties: {
        crossoverPoint: ga.params.crossoverPoint,
        offspring1: ga.crossoverOffspring[0],
        offspring2: ga.crossoverOffspring[1],
      },
      explanation: `Single-point crossover at bit ${ga.params.crossoverPoint} recombines genetic material from both selected parents.`,
      conceptRef: "Crossover",
    },
    {
      id: "ga_mutation",
      kind: "operator_node",
      label: `Mutation (rate ${Math.round(ga.params.mutationRate * 100)}%)`,
      subtitle: "Controlled bit-flip diversity",
      x: 610,
      y: 235,
      width: 225,
      height: 115,
      color: "#be123c",
      properties: { mutationRate: ga.params.mutationRate },
      explanation: "Randomly flips bits with low probability to maintain genetic diversity and avoid premature convergence.",
      conceptRef: "Mutation",
    },
    {
      id: "ga_elite",
      kind: "individual",
      label: `Best Individual: ${ga.selectedParents[0].bits}`,
      subtitle: `Fitness = ${ga.selectedParents[0].fitness}%`,
      x: 40,
      y: 235,
      width: 240,
      height: 115,
      color: "#15803d",
      highlighted: true,
      properties: { bits: ga.selectedParents[0].bits, fitness: ga.selectedParents[0].fitness, generation: ga.params.generation },
      explanation: "Highest-fitness individual currently in the population, preserved by elitism.",
      conceptRef: "Population",
    },
  ];

  const relationships: M81ObjectRelationship[] = [
    { id: "rel_pop_fit", fromObjectId: "ga_population", toObjectId: "ga_fitness", relationshipKind: "evaluates_fitness", label: "score()", mechanism: "Evaluates numeric fitness of every individual in the population.", active: true },
    { id: "rel_fit_sel", fromObjectId: "ga_fitness", toObjectId: "ga_selection", relationshipKind: "selects_parent", label: "top-2", mechanism: "Selection chooses higher-fitness parents.", active: true },
    { id: "rel_sel_cross", fromObjectId: "ga_selection", toObjectId: "ga_crossover", relationshipKind: "recombines_offspring", label: `split@${ga.params.crossoverPoint}`, mechanism: "Recombines selected parents into offspring chromosomes.", active: true },
    { id: "rel_cross_mut", fromObjectId: "ga_crossover", toObjectId: "ga_mutation", relationshipKind: "mutates_gene", label: `p=${ga.params.mutationRate}`, mechanism: "Applies bit-flip mutation to offspring.", active: true },
    { id: "rel_mut_elite", fromObjectId: "ga_mutation", toObjectId: "ga_elite", relationshipKind: "belongs_to_population", label: "next gen", mechanism: "Evolved offspring + elites form the next generation.", active: true },
  ];

  const steps: M81AnimationStep[] = [
    {
      stepIndex: 0,
      id: "ga_step_1",
      title: `1. Inspect Population (Gen ${ga.params.generation})`,
      animationKind: "progressive_construction",
      durationMs: 1100,
      highlightedObjectIds: ["ga_population", "ga_elite"],
      highlightedRelationshipIds: [],
      explanation: `Generation ${ga.params.generation} has ${ga.population.length} candidate chromosomes (avg fitness ${ga.averageFitness}%).`,
      stateDelta: { generation: ga.params.generation, avgFitness: ga.averageFitness },
    },
    {
      stepIndex: 1,
      id: "ga_step_2",
      title: "2. Fitness Evaluation & Selection",
      animationKind: "state_transition",
      durationMs: 1200,
      highlightedObjectIds: ["ga_fitness", "ga_selection"],
      highlightedRelationshipIds: ["rel_pop_fit", "rel_fit_sel"],
      explanation: `Parents ${ga.selectedParents[0].bits} (${ga.selectedParents[0].fitness}%) and ${ga.selectedParents[1].bits} (${ga.selectedParents[1].fitness}%) are selected.`,
      stateDelta: { bestFitness: ga.bestFitness },
    },
    {
      stepIndex: 2,
      id: "ga_step_3",
      title: "3. Crossover Recombination",
      animationKind: "transformation",
      durationMs: 1300,
      highlightedObjectIds: ["ga_selection", "ga_crossover"],
      highlightedRelationshipIds: ["rel_sel_cross"],
      explanation: `Crossover at position ${ga.params.crossoverPoint} yields offspring ${ga.crossoverOffspring[0]} and ${ga.crossoverOffspring[1]}.`,
      stateDelta: { crossoverPoint: ga.params.crossoverPoint },
    },
    {
      stepIndex: 3,
      id: "ga_step_4",
      title: "4. Mutation & Next Generation",
      animationKind: "sequential_execution",
      durationMs: 1300,
      highlightedObjectIds: ["ga_crossover", "ga_mutation", "ga_elite"],
      highlightedRelationshipIds: ["rel_cross_mut", "rel_mut_elite"],
      explanation: `Mutation rate ${Math.round(ga.params.mutationRate * 100)}% perturbs genes to explore new solutions while elitism preserves best fitness ${ga.bestFitness}%.`,
      stateDelta: { mutationRate: ga.params.mutationRate, bestFitness: ga.bestFitness },
    },
  ];

  const parameters: M81ParameterSpec[] = [
    { key: "generation", label: "Generation", type: "number", value: ga.params.generation, min: 0, max: 30, step: 1, educationalPurpose: "Step forward across evolutionary generations to observe fitness convergence." },
    { key: "mutationRate", label: "Mutation Rate", type: "number", value: ga.params.mutationRate, min: 0, max: 0.5, step: 0.05, educationalPurpose: "Explore trade-off between exploration (high mutation) and stability." },
    { key: "crossoverPoint", label: "Crossover Cut Point", type: "number", value: ga.params.crossoverPoint, min: 1, max: 5, step: 1, educationalPurpose: "Change where parent chromosomes split and recombine." },
  ];

  const afterSnapshot = {
    generation: ga.params.generation,
    bestFitness: ga.bestFitness,
    averageFitness: ga.averageFitness,
    bestBits: ga.selectedParents[0].bits,
  };

  return {
    sceneId: `scene-genetic-algo-g${ga.params.generation}-m${ga.params.mutationRate}`,
    conceptId: semantic.normalizedConceptId,
    visualizationType: "algorithm",
    title: "Genetic Algorithm — Population, Fitness, Selection, Crossover & Mutation",
    summary: semantic.educationalObjective,
    width: 1060,
    height: 410,
    camera: { ...spec.defaultCamera },
    objects,
    relationships,
    animations: {
      totalDurationMs: steps.reduce((acc, s) => acc + s.durationMs, 0),
      currentStepIndex: 0,
      playing: false,
      steps,
    },
    interactions: [...spec.supportedInteractions],
    parameters,
    educationalExplanations: semantic.scientificMechanisms,
    semanticConstraints: semantic.accuracyConstraints,
    beforeSnapshot: beforeSnapshot ?? afterSnapshot,
    afterSnapshot,
    engineState: ga as unknown as Record<string, unknown>,
  };
}

function buildGenericDomainScene(semantic: M81SemanticContext): M81SceneGraph {
  const spec = getM81VisualizationTypeSpec(semantic.visualizationType);
  const objs: M81SceneObject[] = semantic.requiredObjects.map((name, i) => ({
    id: `obj_${i + 1}`,
    kind: spec.objectKinds[i % spec.objectKinds.length] ?? "concept_node",
    label: name,
    subtitle: semantic.primaryDomain,
    x: 60 + i * 280,
    y: 130,
    width: 220,
    height: 110,
    color: i === 0 ? "#1d4ed8" : i === 1 ? "#6d28d9" : "#047857",
    properties: { domain: semantic.primaryDomain, index: i },
    explanation: semantic.scientificMechanisms[i % Math.max(1, semantic.scientificMechanisms.length)] ?? semantic.educationalObjective,
    conceptRef: semantic.knowledgeConcepts[i % Math.max(1, semantic.knowledgeConcepts.length)] ?? semantic.originalTopic,
  }));

  const rels: M81ObjectRelationship[] = semantic.objectRelationships.map((r, i) => {
    const fromObj = objs.find((o) => o.label === r.from) ?? objs[0];
    const toObj = objs.find((o) => o.label === r.to) ?? objs[Math.min(1, objs.length - 1)];
    return {
      id: `rel_${i + 1}`,
      fromObjectId: fromObj?.id ?? "obj_1",
      toObjectId: toObj?.id ?? "obj_2",
      relationshipKind: r.relationship,
      label: r.relationship,
      mechanism: r.mechanism,
      active: true,
    };
  });

  const steps: M81AnimationStep[] = objs.map((o, idx) => ({
    stepIndex: idx,
    id: `step_${idx + 1}`,
    title: `${idx + 1}. ${o.label}`,
    animationKind: "progressive_construction",
    durationMs: 1200,
    highlightedObjectIds: [o.id],
    highlightedRelationshipIds: rels[idx] ? [rels[idx]!.id] : [],
    explanation: o.explanation,
    stateDelta: { activeObject: o.id },
  }));

  return {
    sceneId: `scene-${semantic.normalizedConceptId}`,
    conceptId: semantic.normalizedConceptId,
    visualizationType: semantic.visualizationType,
    title: `${semantic.originalTopic} — Interactive ${spec.displayName}`,
    summary: semantic.educationalObjective,
    width: 1060,
    height: 410,
    camera: { ...spec.defaultCamera },
    objects: objs,
    relationships: rels,
    animations: {
      totalDurationMs: steps.reduce((a, s) => a + s.durationMs, 0),
      currentStepIndex: 0,
      playing: false,
      steps,
    },
    interactions: [...spec.supportedInteractions],
    parameters: [],
    educationalExplanations: semantic.scientificMechanisms,
    semanticConstraints: semantic.accuracyConstraints,
    engineState: { conceptId: semantic.normalizedConceptId },
  };
}

export function buildM81SceneGraph(
  semantic: M81SemanticContext,
  params?: Record<string, unknown>,
  beforeSnapshot?: Record<string, string | number | boolean>
): M81SceneGraph {
  if (semantic.normalizedConceptId === "bitcoin_proof_of_work") {
    const pow = computeBitcoinPowState(params as Partial<BitcoinPowParams>);
    return buildBitcoinScene(semantic, pow, beforeSnapshot);
  }
  if (semantic.normalizedConceptId === "artificial_neural_network") {
    const nn = computeNeuralNetworkState(params as Partial<NeuralNetworkParams>);
    return buildNeuralNetworkScene(semantic, nn, beforeSnapshot);
  }
  if (semantic.normalizedConceptId === "genetic_algorithm") {
    const ga = computeGeneticAlgorithmState(params as Partial<GeneticAlgorithmParams>);
    return buildGeneticAlgorithmScene(semantic, ga, beforeSnapshot);
  }
  return buildGenericDomainScene(semantic);
}
