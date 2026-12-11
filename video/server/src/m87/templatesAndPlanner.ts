/**
 * M8.7 — Reusable Experience Composition Templates & Semantic-to-Experience Concept Planner
 *
 * Consumes canonical semantic output from M7.9/M7.10/M8.1 (`buildCanonicalSemanticContext`)
 * and M8.3 (`planM83ExperienceMode`) to derive topic-specific pedagogical scene sequences.
 * NEVER forces unrelated topics into Bitcoin or Neural Network templates.
 */
import { buildCanonicalSemanticContext } from "../m81/semanticAdapter.js";
import type { M81SemanticContext } from "../m81/types.js";
import { planM83RenderMode } from "../m83/modePlanner.js";
import {
  classifyNonScienceTopicDomain,
  detectScienceExperimentForTopic,
  isAstronomyOrbitalTopic,
  isChemistryOrbitalTopic,
} from "../m85/unitsAndValidation.js";
import { findCuratedStemSpec } from "./curatedStemRegistry.js";

/** M8.2 simulation used for generic (non-science-keyword) topics, keyed by classified domain. */
const UNMATCHED_TOPIC_SIMULATION_BY_DOMAIN: Record<string, string> = {
  mathematics: "sim_mathematical_dynamics",
  ai: "sim_neural_network_ff",
  algorithms: "sim_data_structure_ops",
  cryptography: "sim_cryptographic_sha256",
  biology: "sim_biological_evolution",
  chemistry: "sim_chemistry_kinetics",
  astronomy: "sim_system_dynamics",
  physics: "sim_physics_kinematics",
};
import type {
  M87CompositionLayout,
  M87LearningObjective,
  M87SceneExecutionPolicy,
  M87SceneModelBinding,
  M87TemplateDefinition,
  M87TemplateId,
} from "./types.js";

export const M87_TEMPLATE_REGISTRY: Record<M87TemplateId, M87TemplateDefinition> = {
  algorithm_explanation: {
    templateId: "algorithm_explanation",
    name: "Algorithm Explanation",
    description: "Step-by-step execution trace paired with live inputs, state visualization, and complexity notes.",
    suitableDomains: ["algorithms", "computer_science", "cryptography"],
    defaultLayout: "step_by_step_algorithm",
    defaultSceneExecutionPolicy: "algorithm_driven",
    supports3D: true,
    supportsLiveParameters: true,
  },
  mathematics_lesson: {
    templateId: "mathematics_lesson",
    name: "Mathematics Lesson",
    description: "Interactive mathematical model plots paired with symbolic definitions and parameter sensitivity.",
    suitableDomains: ["mathematics", "optimization"],
    defaultLayout: "split_screen_explanation",
    defaultSceneExecutionPolicy: "simulation_driven",
    supports3D: false,
    supportsLiveParameters: true,
  },
  physics_experiment: {
    templateId: "physics_experiment",
    name: "Physics Experiment",
    description: "Real numerical/analytical physical simulation with live parameter panel and trajectory/state graphs.",
    suitableDomains: ["physics", "astronomy"],
    defaultLayout: "simulation_with_parameter_panel",
    defaultSceneExecutionPolicy: "simulation_driven",
    supports3D: true,
    supportsLiveParameters: true,
  },
  biology_lesson: {
    templateId: "biology_lesson",
    name: "Biology Lesson",
    description: "Structural 2D/3D biological models paired with real molecular or physiological calculations.",
    suitableDomains: ["biology"],
    defaultLayout: "comparison_2d_3d",
    defaultSceneExecutionPolicy: "simulation_driven",
    supports3D: true,
    supportsLiveParameters: true,
  },
  chemistry_demonstration: {
    templateId: "chemistry_demonstration",
    name: "Chemistry Demonstration",
    description: "Exact stoichiometry, atomic shell structure, or Arrhenius kinetics with live parameter validation.",
    suitableDomains: ["chemistry"],
    defaultLayout: "visualization_with_side_panel",
    defaultSceneExecutionPolicy: "simulation_driven",
    supports3D: true,
    supportsLiveParameters: true,
  },
  computer_science_lesson: {
    templateId: "computer_science_lesson",
    name: "Computer Science Lesson",
    description: "Interactive systems, machine learning, or protocol exploration synchronized with live state.",
    suitableDomains: ["computer_science", "ai", "cryptography"],
    defaultLayout: "visualization_with_side_panel",
    defaultSceneExecutionPolicy: "simulation_driven",
    supports3D: true,
    supportsLiveParameters: true,
  },
  interactive_data_visualization: {
    templateId: "interactive_data_visualization",
    name: "Interactive Data Visualization",
    description: "Full-screen synchronized visual scene with timeline presentation and interactive inspection.",
    suitableDomains: ["general", "economics", "statistics"],
    defaultLayout: "timeline_presentation",
    defaultSceneExecutionPolicy: "fixed_duration",
    supports3D: false,
    supportsLiveParameters: true,
  },
  spatial_3d_exploration: {
    templateId: "spatial_3d_exploration",
    name: "3D Scientific Exploration",
    description: "3D spatial model with automatic WebGL-to-2D fallback and live orbital/structural parameters.",
    suitableDomains: ["astronomy", "biology", "physics"],
    defaultLayout: "comparison_2d_3d",
    defaultSceneExecutionPolicy: "user_controlled",
    supports3D: true,
    supportsLiveParameters: true,
  },
};

export interface PlannedSceneBlueprint {
  sceneKey: string;
  title: string;
  purpose: string;
  objectiveIndex: number;
  concepts: string[];
  executionPolicy: M87SceneExecutionPolicy;
  durationSec: number;
  layout: M87CompositionLayout;
  primaryVisualElement: string;
  narrationScript: string;
  modelBinding: M87SceneModelBinding | null;
  interactiveParameterIds: string[];
  blocksAutoAdvance: boolean;
}

export interface SemanticExperiencePlan {
  semanticContext: M81SemanticContext;
  title: string;
  description: string;
  domain: string;
  templateId: M87TemplateId;
  learningObjectives: M87LearningObjective[];
  scenes: PlannedSceneBlueprint[];
  spatial3DPlan: {
    mode: string;
    rationale: string;
  };
}

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

export function selectTemplateForSemanticContext(ctx: M81SemanticContext, topicFolded: string): M87TemplateId {
  if (/bitcoin|proof of work|sha-?256|cryptographic\s*hash|ham\s*bam|blockchain|\brsa\b|public\s*key|asymmetric\s*encrypt|ma\s*hoa\s*khoa\s*cong\s*khai|a\*|astar|pathfinding|dijkstra|pagerank|page\s*rank|xep\s*hang\s*trang|merge sort|quicksort|bubble sort|sap\s*xep|genetic algorithm/.test(topicFolded)) {
    return "algorithm_explanation";
  }
  if (/neural|transformer|attention|backprop|perceptron|deep learning|mang no-?ron/.test(topicFolded)) {
    return "computer_science_lesson";
  }
  if (/dna|helix|photosynthesis|quang hop|cell|genetics|crispr|cas9|gene\s*edit|chinh\s*sua\s*gen|action\s*potential|neuron\s*action|xung\s*than\s*kinh/.test(topicFolded)) {
    return "biology_lesson";
  }
  if (/projectile|nem xien|gravity|newton|ideal gas|pendulum|con lac|kinematics|khi ly tuong|pv\s*=\s*nrt|entanglement|vuong\s*viu\s*luong\s*tu|roi\s*luong\s*tu|bell'?s?\s*inequality|double\s*slit|two\s*slit|khe\s*kep|hai\s*khe|khe\s*doi|chaos\s*theory|butterfly\s*effect|lorenz|ly\s*thuyet\s*hon\s*loan|hieu\s*ung\s*canh\s*buom/.test(topicFolded)) {
    return "physics_experiment";
  }
  if (isChemistryOrbitalTopic(topicFolded)) {
    return "chemistry_demonstration";
  }
  if (isAstronomyOrbitalTopic(topicFolded)) {
    return "spatial_3d_exploration";
  }
  if (/chemical|atom|ph|acid|kinetics|reaction/.test(topicFolded)) {
    return "chemistry_demonstration";
  }
  if (/gradient descent|calculus|quadratic|derivative|integral|fourier|bayes|bayesian|dinh\s*ly\s*bayes|fibonacci|golden\s*ratio|ty\s*le\s*vang|ti\s*le\s*vang|game\s*theory|prisoner'?s?\s*dilemma|nash\s*equilibrium|ly\s*thuyet\s*tro\s*choi|math/.test(topicFolded)) {
    return "mathematics_lesson";
  }
  const d = ctx.primaryDomain.toLowerCase();
  if (d.includes("phys")) return "physics_experiment";
  if (d.includes("bio")) return "biology_lesson";
  if (d.includes("chem")) return "chemistry_demonstration";
  if (d.includes("math")) return "mathematics_lesson";
  if (d.includes("algo") || d.includes("crypto")) return "algorithm_explanation";
  if (d.includes("ai") || d.includes("computer")) return "computer_science_lesson";
  return "interactive_data_visualization";
}

/**
 * Derive a pedagogically ordered, concept-grounded multi-scene experience plan directly from the topic.
 */
export function buildSemanticExperiencePlan(
  topic: string,
  options?: { audienceLevel?: "beginner" | "intermediate" | "advanced"; suppliedSemantic?: Partial<M81SemanticContext> }
): SemanticExperiencePlan {
  const semanticContext = buildCanonicalSemanticContext(topic, options?.suppliedSemantic);
  const f = fold(topic);
  const templateId = selectTemplateForSemanticContext(semanticContext, f);
  const m83Plan = planM83RenderMode(semanticContext);
  const m83Rationale = Array.isArray(m83Plan.rationale) ? m83Plan.rationale.join(" ") : String(m83Plan.rationale);

  // 1a. RSA Public Key Encryption — 3-scene blueprint (aligns rsa_* localization)
  if (/\brsa\b|public\s*key|asymmetric\s*encrypt|ma\s*hoa\s*khoa\s*cong\s*khai|ma\s*hoa\s*rsa/.test(f)) {
    const rsaConcepts = [
      "Prime Factorization Trapdoor n = p·q",
      "Euler's Totient φ(n) = (p-1)(q-1) & Key Pair (e, d)",
      "Modular Exponentiation c = m^e mod n & HTTPS",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-rsa-1",
        statement: "Explain the prime factorization trapdoor: multiplying p·q = n is instant while factoring 2048-bit n is classically intractable.",
        targetConcepts: [rsaConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Contrast microsecond multiplication of two 1024-bit primes against classical factoring cost.",
      },
      {
        objectiveId: "obj-rsa-2",
        statement: "Derive RSA public key (e, n) and private key (d, n) from φ(n) = (p-1)(q-1) using modular inverse e·d ≡ 1 (mod φ(n)).",
        targetConcepts: [rsaConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify e·d mod φ(n) = 1 for textbook primes p = 61, q = 53, e = 17, d = 2753.",
      },
      {
        objectiveId: "obj-rsa-3",
        statement: "Apply modular exponentiation c = m^e mod n to encrypt messages and m = c^d mod n to decrypt securely in TLS/HTTPS.",
        targetConcepts: [rsaConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how anyone can lock with public (e, n) while only the private key d unlocks m.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "rsa_trapdoor_primes",
        title: "1. Prime Factorization Trapdoor: Easy Forward, Hard Reverse",
        purpose: "Show why multiplying two large primes p·q = n is instantaneous while factoring n classically takes billions of years.",
        objectiveIndex: 0,
        concepts: [rsaConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Asymmetric Prime Multiplication (p × q = n) vs Classical Factorization Wall",
        narrationScript:
          "Multiplying two massive prime numbers p and q to get n takes a millionth of a second, yet factoring a 2048-bit modulus n back into p and q would take classical supercomputers billions of years.",
        modelBinding: {
          modelId: "sim_bitcoin_pow",
          engineSource: "m82_simulation",
          initialParameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 100 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["nonce", "difficultyZeros"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "rsa_public_private_keys",
        title: "2. Public Padlock (e, n) & Private Key (d, n)",
        purpose: "Show Euler's totient φ(n) = (p-1)(q-1) generating modular inverse keys e·d ≡ 1 (mod φ(n)).",
        objectiveIndex: 1,
        concepts: [rsaConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Public Key (e, n) Encryption c = m^e mod n & Private Key d Inversion",
        narrationScript:
          "Using Euler's totient phi of n equals p minus 1 times q minus 1, RSA creates a public padlock e, n anyone can use to lock c = m^e mod n, while only the secret inverse d opens it.",
        modelBinding: {
          modelId: "sim_bitcoin_pow",
          engineSource: "m82_simulation",
          initialParameters: { nonce: 7, difficultyZeros: 1, miningAttemptLimit: 100 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["nonce", "difficultyZeros"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "rsa_modular_https",
        title: "3. Securing HTTPS, Banking & the Quantum Frontier",
        purpose: "Demonstrate private-key decryption m = c^d mod n powering TLS, digital signatures, and Shor's algorithm context.",
        objectiveIndex: 2,
        concepts: [rsaConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "HTTPS TLS Handshake Decryption m = c^d mod n & Post-Quantum Roadmap",
        narrationScript:
          "Every HTTPS handshake and digital signature relies on modular exponentiation m = c^d mod n to keep banking and messages private across public networks, until future quantum computers challenge factorization.",
        modelBinding: {
          modelId: "sim_bitcoin_pow",
          engineSource: "m82_simulation",
          initialParameters: { nonce: 17, difficultyZeros: 1, miningAttemptLimit: 100 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["nonce", "difficultyZeros"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "RSA Public Key Encryption — Prime Trapdoor & Modular Exponentiation",
      description: "Interactive 3-scene cryptography lesson covering n = p·q prime factorization asymmetry, Euler's totient φ(n), and c = m^e mod n / m = c^d mod n.",
      domain: "cryptography",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 1. Bitcoin Proof of Work & SHA-256 Cryptographic Hash (strict cryptographic sequence — ZERO neural network leakage)
  if (!findCuratedStemSpec(topic) && /bitcoin|proof of work|dao bitcoin|thuat toan bitcoin|sha-?256|cryptographic\s*hash|ham\s*bam|blockchain/.test(f)) {
    const objectives: M87LearningObjective[] = [
      { objectiveId: "obj-btc-1", statement: "Understand how block data and a mutable nonce form the SHA-256 input header.", targetConcepts: ["Block Data", "Nonce"], masteryClaimAllowed: false, assessmentHint: "Explain why changing 1 bit of the nonce completely alters the digest." },
      { objectiveId: "obj-btc-2", statement: "Observe real SHA-256 hashing, target difficulty leading zeros, and hash rejection.", targetConcepts: ["SHA-256", "Target Difficulty", "Hash Rejection"], masteryClaimAllowed: false, assessmentHint: "Adjust difficultyZeros and compare rejected vs valid hashes." },
      { objectiveId: "obj-btc-3", statement: "Explore Proof of Work mining search and rapid deterministic block verification.", targetConcepts: ["Proof of Work", "Verification"], masteryClaimAllowed: false, assessmentHint: "Verify a discovered nonce in a single SHA-256 evaluation." },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "btc_block_data",
        title: "1. Block Data & Transaction Payload",
        purpose: "Introduce the immutable transaction payload and header fields hashed by miners.",
        objectiveIndex: 0,
        concepts: ["Block Data"],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Bitcoin Block Header Structure (Transactions + Previous Hash + Nonce slot)",
        narrationScript: "Every Bitcoin block packages verified transactions and metadata into a structured block header. Miners cannot forge valid transactions, so they prepare this payload before searching for a valid cryptographic proof.",
        modelBinding: { modelId: "sim_bitcoin_pow", engineSource: "m82_simulation", initialParameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 100 }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["blockData"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "btc_nonce_input",
        title: "2. Nonce as a Changing Input",
        purpose: "Show how incrementing the integer nonce perturbs the SHA-256 header input.",
        objectiveIndex: 0,
        concepts: ["Nonce"],
        executionPolicy: "user_controlled",
        durationSec: 8,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Interactive Nonce Counter Linked to Live SHA-256 Input Buffer",
        narrationScript: "The nonce is an integer counter that miners vary on every attempt. Try changing the nonce parameter right now to watch the real cryptographic input update immediately.",
        modelBinding: { modelId: "sim_bitcoin_pow", engineSource: "m82_simulation", initialParameters: { nonce: 1, difficultyZeros: 1, miningAttemptLimit: 100 }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["nonce", "blockData"],
        blocksAutoAdvance: true,
      },
      {
        sceneKey: "btc_sha256_hash",
        title: "3. Real SHA-256 Hashing & Avalanche Effect",
        purpose: "Execute actual double SHA-256 hashing and visualize the 64-character hex digest.",
        objectiveIndex: 1,
        concepts: ["SHA-256"],
        executionPolicy: "algorithm_driven",
        durationSec: 8,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Live Double SHA-256 Digest & Bit-Flip Avalanche Readout",
        narrationScript: "Passing the header and nonce through real double SHA-256 produces a deterministic 256-bit hexadecimal digest. Changing the nonce by even one integer flips roughly half of all output bits unpredictably.",
        modelBinding: { modelId: "sim_bitcoin_pow", engineSource: "m82_simulation", initialParameters: { nonce: 7, difficultyZeros: 1, miningAttemptLimit: 100 }, recommendedSteps: 2, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["nonce"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "btc_target_rejection",
        title: "4. Target Difficulty & Rejected Hashes",
        purpose: "Explain the leading-zero threshold and demonstrate why non-matching hashes are rejected.",
        objectiveIndex: 1,
        concepts: ["Target Difficulty", "Hash Rejection"],
        executionPolicy: "simulation_driven",
        durationSec: 8,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Difficulty Threshold Comparator (Leading Hex Zeros vs Computed Hash)",
        narrationScript: "The Bitcoin protocol requires the block hash to fall below a numeric target, represented here by leading hexadecimal zeros. Whenever a hash fails this target threshold, the candidate is immediately rejected and mining continues.",
        modelBinding: { modelId: "sim_bitcoin_pow", engineSource: "m82_simulation", initialParameters: { nonce: 0, difficultyZeros: 2, miningAttemptLimit: 200 }, recommendedSteps: 3, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["difficultyZeros", "nonce"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "btc_valid_pow_verification",
        title: "5. Valid Proof of Work Discovery & Verification",
        purpose: "Demonstrate discovering a valid nonce under the target and verifying it in O(1) hash time.",
        objectiveIndex: 2,
        concepts: ["Proof of Work", "Verification"],
        executionPolicy: "user_controlled",
        durationSec: 9,
        layout: "comparison_2d_3d",
        primaryVisualElement: "Valid Mined Block Hash & Fast Single-Hash Network Verification",
        narrationScript: "Once a miner discovers a nonce whose SHA-256 digest satisfies the target zeros, the Proof of Work succeeds. Any node on the network can verify that nonce in a single SHA-256 computation without repeating the search.",
        modelBinding: { modelId: "sim_bitcoin_pow", engineSource: "m82_simulation", initialParameters: { nonce: 0, difficultyZeros: 1, miningAttemptLimit: 500 }, recommendedSteps: 12, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["difficultyZeros", "miningAttemptLimit", "nonce"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Bitcoin Proof of Work — Real SHA-256 Mining & Verification",
      description: "Multi-modal cryptographic walkthrough linking block headers, nonce iteration, real SHA-256 hashing, target difficulty, rejection, and fast verification.",
      domain: "cryptography",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 2a. Neural Attention Transformer — 3-scene blueprint (aligns tf_* localization; must precede generic Neural Network)
  if (/transformer|self-?attention|scaled\s*dot-?product|attention\s*mechanism|co\s*che\s*chu\s*y/.test(f)) {
    const tfConcepts = [
      "Query, Key, Value (Q, K, V) Token Projections",
      "Scaled Dot-Product Attention softmax(QK^T / √d_k) V",
      "Multi-Head Self-Attention & Parallel Context",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-tf-1",
        statement: "Explain how every input token is projected into Query (Q), Key (K), and Value (V) vectors.",
        targetConcepts: [tfConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Describe the distinct roles of Query matching, Key indexing, and Value aggregation.",
      },
      {
        objectiveId: "obj-tf-2",
        statement: "Compute Scaled Dot-Product Attention softmax((Q K^T)/sqrt(d_k)) V and explain why scaling by sqrt(d_k) stabilizes gradients.",
        targetConcepts: [tfConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify how large dot products without 1/sqrt(d_k) saturate softmax outputs.",
      },
      {
        objectiveId: "obj-tf-3",
        statement: "Contrast parallel Multi-Head Self-Attention against sequential RNN recurrence for long-range context.",
        targetConcepts: [tfConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how multiple heads attend to syntax and coreference simultaneously.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "tf_qkv_tokens",
        title: "1. Query, Key & Value (Q, K, V) Token Projections",
        purpose: "Project each token embedding into Query, Key, and Value vectors for contextual lookup.",
        objectiveIndex: 0,
        concepts: [tfConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "comparison_2d_3d",
        primaryVisualElement: "Token Embeddings Projected into Query (Q), Key (K), and Value (V) Vectors",
        narrationScript:
          "How does a Transformer know which word a pronoun refers to across a paragraph? It projects every token into three learned vectors: a Query to ask, a Key to match, and a Value carrying meaning.",
        modelBinding: {
          modelId: "sim_neural_network_ff",
          engineSource: "m82_simulation",
          initialParameters: { x0: 1, x1: 0.6, w11: 0.8, w22: -0.3, b1: 0.1, activation: "relu" },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["x0", "x1", "w11", "b1"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "tf_scaled_attention",
        title: "2. Scaled Dot-Product Attention: softmax(Q·K^T / √d_k) · V",
        purpose: "Score all token pairs via dot products, divide by sqrt(d_k), and apply softmax weights to V.",
        objectiveIndex: 1,
        concepts: [tfConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Scaled Dot-Product Attention Heatmap softmax(Q·K^T / √d_k) · V",
        narrationScript:
          "Multiplying Q by K-transpose scores how strongly every pair of words relates. Dividing by square-root of d_k keeps softmax gradients healthy before weighting the Value vectors.",
        modelBinding: {
          modelId: "sim_neural_network_ff",
          engineSource: "m82_simulation",
          initialParameters: { x0: 1, x1: 0.8, w11: 1.1, w22: 0.4, b1: 0.05, activation: "sigmoid" },
          recommendedSteps: 2,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["w11", "w22", "b1", "activation"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "tf_multihead_llm",
        title: "3. Multi-Head Self-Attention & Parallel LLM Context",
        purpose: "Run multiple attention heads in parallel to capture syntax, coreference, and global semantics.",
        objectiveIndex: 2,
        concepts: [tfConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Multi-Head Parallel Attention Subspaces & Output Context Vector",
        narrationScript:
          "Multi-Head Attention runs several attention subspaces in parallel so the model tracks grammar, entities, and long-range meaning all at once — powering every modern large language model.",
        modelBinding: {
          modelId: "sim_neural_network_ff",
          engineSource: "m82_simulation",
          initialParameters: { x0: 0.9, x1: 0.7, w11: 0.9, b1: 0.1, learningRate: 0.25, enableTrainingStep: true },
          recommendedSteps: 4,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["learningRate", "w11", "b1"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Neural Attention Transformer — Q/K/V, Scaled Dot-Product & Multi-Head Attention",
      description: "Interactive 3-scene AI lesson covering Q/K/V projections, softmax(QK^T / √d_k) V, and parallel Multi-Head Self-Attention.",
      domain: "ai",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 2. Neural Network Forward Propagation & Training
  if (/neural|mang no-?ron|backprop|perceptron|deep learning/.test(f)) {
    const objectives: M87LearningObjective[] = [
      { objectiveId: "obj-nn-1", statement: "Understand how input features combine with learnable weights and biases into a weighted sum.", targetConcepts: ["Input Layer", "Weights & Biases", "Weighted Sum"], masteryClaimAllowed: false, assessmentHint: "Predict how increasing w11 shifts the hidden neuron pre-activation." },
      { objectiveId: "obj-nn-2", statement: "Observe nonlinear activation functions and forward propagation to the predicted output ŷ.", targetConcepts: ["Activation Function", "Forward Propagation"], masteryClaimAllowed: false, assessmentHint: "Switch activation between ReLU and Sigmoid and inspect output ŷ." },
      { objectiveId: "obj-nn-3", statement: "Measure MSE loss against the target and inspect gradient-based weight updates.", targetConcepts: ["Loss Calculation", "Weight Update"], masteryClaimAllowed: false, assessmentHint: "Adjust learningRate and step forward to watch MSE loss change." },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "nn_inputs_weights",
        title: "1. Input Layer, Weights & Biases",
        purpose: "Present input vector (x0, x1) multiplied by learnable weights (w11, w22) and bias b1.",
        objectiveIndex: 0,
        concepts: ["Input Layer", "Weights & Biases"],
        executionPolicy: "fixed_duration",
        durationSec: 7,
        layout: "comparison_2d_3d",
        primaryVisualElement: "Layered Neural Graph with Real Weight Edges (w11, w22, b1)",
        narrationScript: "A feedforward neural network starts with numeric inputs x0 and x1. Each connection scales its signal by a learnable weight and shifts it with a bias term before entering the hidden layer.",
        modelBinding: { modelId: "sim_neural_network_ff", engineSource: "m82_simulation", initialParameters: { x0: 1, x1: 0.5, w11: 0.5, w22: -0.4, b1: 0.1, activation: "relu" }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["x0", "x1", "w11", "b1"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "nn_weighted_sum_activation",
        title: "2. Weighted Sum & Nonlinear Activation",
        purpose: "Compute z = Σ(w·x) + b and apply the selected activation function in real time.",
        objectiveIndex: 1,
        concepts: ["Weighted Sum", "Activation Function"],
        executionPolicy: "user_controlled",
        durationSec: 8,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Live Pre-Activation z and Activation Curve Output (a1_0)",
        narrationScript: "Each hidden neuron sums its weighted inputs plus bias to produce z, then applies a nonlinear activation such as ReLU or Sigmoid. Adjust w11, b1, or the activation function now to observe the real numerical change.",
        modelBinding: { modelId: "sim_neural_network_ff", engineSource: "m82_simulation", initialParameters: { x0: 1, x1: 0.5, w11: 1.2, w22: -0.3, b1: 0.2, activation: "relu" }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["w11", "w22", "b1", "activation"],
        blocksAutoAdvance: true,
      },
      {
        sceneKey: "nn_forward_loss",
        title: "3. Forward Propagation & Loss Calculation",
        purpose: "Propagate hidden activations to output prediction ŷ and compute exact MSE loss.",
        objectiveIndex: 1,
        concepts: ["Forward Propagation", "Loss Calculation"],
        executionPolicy: "simulation_driven",
        durationSec: 7,
        layout: "visualization_with_side_panel",
        primaryVisualElement: "Output Prediction ŷ vs Target Y & Mean Squared Error Readout",
        narrationScript: "Forward propagation combines the hidden activations into the final prediction y-hat. Comparing y-hat against the target label computes the Mean Squared Error loss that quantifies prediction error.",
        modelBinding: { modelId: "sim_neural_network_ff", engineSource: "m82_simulation", initialParameters: { x0: 1, x1: 0.5, w11: 0.8, b1: 0.1, targetY: 1, learningRate: 0.25 }, recommendedSteps: 1, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["targetY", "wo1"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "nn_training_update",
        title: "4. Gradient Descent Weight Updates",
        purpose: "Run live training steps to observe weight adjustments reducing MSE loss.",
        objectiveIndex: 2,
        concepts: ["Weight Update"],
        executionPolicy: "user_controlled",
        durationSec: 9,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Interactive Training Step Controller & Live Loss Trajectory",
        narrationScript: "During training, gradients with respect to each weight guide small updates scaled by the learning rate. Step the model forward or adjust learningRate to observe how the weights converge toward lower loss.",
        modelBinding: { modelId: "sim_neural_network_ff", engineSource: "m82_simulation", initialParameters: { x0: 1, x1: 0.5, w11: 0.5, b1: 0.1, learningRate: 0.3, enableTrainingStep: true }, recommendedSteps: 5, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["learningRate", "w11", "b1", "enableTrainingStep"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Neural Network Forward Propagation & Training Lab",
      description: "Interactive multi-modal neural network lesson connecting inputs, weights, biases, activations, MSE loss, and real gradient updates.",
      domain: "ai",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 2b. Dijkstra Shortest Path — 3-scene blueprint (aligns dijkstra_* localization)
  if (/dijkstra/.test(f)) {
    const dijkstraConcepts = [
      "Weighted Graph & Source Initialization",
      "Min-Heap Greedy Edge Relaxation",
      "O((V+E) log V) & Non-Negative Guarantee",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-dijkstra-1",
        statement: "Initialize source distance to 0 and all other vertices to infinity on a weighted graph.",
        targetConcepts: [dijkstraConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify why dist[source] = 0 while every unvisited node begins at infinity.",
      },
      {
        objectiveId: "obj-dijkstra-2",
        statement: "Pop the minimum-distance vertex from a min-heap and relax outgoing edges via dist[v] = min(dist[v], dist[u] + w).",
        targetConcepts: [dijkstraConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Trace one relaxation step updating a neighbor with a shorter cumulative cost.",
      },
      {
        objectiveId: "obj-dijkstra-3",
        statement: "Analyze O((V+E) log V) min-heap complexity and explain why negative edge weights break optimality.",
        targetConcepts: [dijkstraConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Explain why finalizing a node greedily requires all edge weights w >= 0.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "dijkstra_graph_init",
        title: "1. Weighted Graph & Source Initialization",
        purpose: "Assign dist[source] = 0 and infinity to every other node on a weighted graph.",
        objectiveIndex: 0,
        concepts: [dijkstraConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Weighted Graph Network with Source Distance 0 and Infinity Frontier",
        narrationScript:
          "Dijkstra's algorithm finds the shortest path across a weighted graph by setting the source distance to zero and every other vertex to infinity.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "" },
          recommendedSteps: 4,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "dijkstra_greedy_relax",
        title: "2. Min-Heap Selection & Edge Relaxation",
        purpose: "Pop the closest unvisited node from the min-heap and relax each adjacent edge.",
        objectiveIndex: 1,
        concepts: [dijkstraConcepts[1]!],
        executionPolicy: "algorithm_driven",
        durationSec: 6,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Priority Queue Min-Heap & Live Edge Relaxation Trace",
        narrationScript:
          "At each step, Dijkstra pops the closest node from the min-heap and relaxes every outgoing edge whenever dist of u plus weight beats the current best distance.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "2:0,2:1,2:2,2:3" },
          recommendedSteps: 12,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["obstacles", "goalX"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "dijkstra_optimal_limit",
        title: "3. O((V+E) log V) Optimality & Non-Negative Limit",
        purpose: "Confirm exact shortest-path optimality when all edge weights are non-negative.",
        objectiveIndex: 2,
        concepts: [dijkstraConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Reconstructed Shortest Path & Non-Negative Weight Guarantee",
        narrationScript:
          "With a binary min-heap, Dijkstra runs in O of V plus E times log V and guarantees the exact shortest path as long as no edge has a negative weight.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "2:0,2:1,2:2,2:3,4:3,4:4,4:5" },
          recommendedSteps: 20,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX", "obstacles"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Dijkstra Shortest Path — Min-Heap Relaxation & Optimality",
      description: "Interactive 3-scene shortest-path walkthrough covering graph initialization, min-heap edge relaxation, and O((V+E) log V) non-negative guarantees.",
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 3. A* Pathfinding
  if (/a\*|astar|pathfinding|duong di ngan nhat/.test(f)) {
    const objectives: M87LearningObjective[] = [
      { objectiveId: "obj-astar-1", statement: "Understand grid state, start/goal coordinates, and f(n) = g(n) + h(n) priority scoring.", targetConcepts: ["Grid Graph", "Heuristic f=g+h"], masteryClaimAllowed: false, assessmentHint: "Compare Manhattan vs Euclidean heuristic expansion counts." },
      { objectiveId: "obj-astar-2", statement: "Observe how obstacles alter the explored closed set and optimal reconstructed path.", targetConcepts: ["Open/Closed Sets", "Obstacle Detour", "Optimal Path"], masteryClaimAllowed: false, assessmentHint: "Insert an obstacle barrier and inspect the recalculated pathCost." },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "astar_grid_heuristic",
        title: "1. Start, Goal & Heuristic f(n) = g(n) + h(n)",
        purpose: "Introduce path cost g(n) from start and admissible heuristic h(n) to goal.",
        objectiveIndex: 0,
        concepts: ["Grid Graph", "Heuristic f=g+h"],
        executionPolicy: "fixed_duration",
        durationSec: 7,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "2D Navigation Grid with Start/Goal Nodes & Priority Queue",
        narrationScript: "A-star pathfinding searches a grid by ranking candidate cells using f of n equals g of n plus h of n, balancing distance already traveled with an admissible heuristic estimate to the goal.",
        modelBinding: { modelId: "sim_astar_pathfinding", engineSource: "m82_simulation", initialParameters: { startX: 0, startY: 0, goalX: 6, goalY: 5, obstacles: "", heuristic: "manhattan" }, recommendedSteps: 8, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["heuristic", "goalX", "goalY"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "astar_open_closed_expansion",
        title: "2. Open Set vs Closed Set Frontier Expansion",
        purpose: "Step through frontier expansion on an open grid to find the shortest baseline path.",
        objectiveIndex: 1,
        concepts: ["Open/Closed Sets", "Optimal Path"],
        executionPolicy: "algorithm_driven",
        durationSec: 8,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Live Open Set, Closed Set & Reconstructed Shortest Path",
        narrationScript: "At each step, A-star pops the lowest-f node from the open set, moves it into the closed set, and relaxes valid neighbors until the shortest path to the goal is reconstructed.",
        modelBinding: { modelId: "sim_astar_pathfinding", engineSource: "m82_simulation", initialParameters: { startX: 0, startY: 0, goalX: 6, goalY: 5, obstacles: "", heuristic: "manhattan" }, recommendedSteps: 25, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["heuristic"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "astar_obstacle_detour",
        title: "3. Interactive Obstacles & Dynamic Rerouting",
        purpose: "Allow the user to modify obstacles and immediately observe real A* rerouting.",
        objectiveIndex: 1,
        concepts: ["Obstacle Detour", "Optimal Path"],
        executionPolicy: "user_controlled",
        durationSec: 9,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Interactive Obstacle Wall Editor & Live Detour Cost Metric",
        narrationScript: "Adding obstacle cells blocks direct corridors and forces A-star to expand around walls. Edit the obstacles string or change the heuristic now to trigger real pathfinding recomputation.",
        modelBinding: { modelId: "sim_astar_pathfinding", engineSource: "m82_simulation", initialParameters: { startX: 0, startY: 0, goalX: 6, goalY: 5, obstacles: "2:0,2:1,2:2,2:3,2:4,4:2,4:3,4:4,4:5", heuristic: "manhattan" }, recommendedSteps: 40, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["obstacles", "heuristic", "startX", "goalX"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "A* Pathfinding — Heuristic Search & Obstacle Rerouting",
      description: "Step-by-step interactive A* search demonstrating f(n)=g(n)+h(n), open/closed sets, and real obstacle rerouting.",
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4.0 CRISPR Gene Editing (Biology — placed before DNA Replication so "CRISPR DNA" matches here)
  // Neuron Action Potential — 3-scene curated biology blueprint (aligns action_potential_* localization)
  if (/action\s*potential|neuron\s*action|xung\s*than\s*kinh|dien\s*the\s*hoat\s*dong/.test(f)) {
    const apConcepts = [
      "Resting Potential (-70 mV) & All-or-None Threshold (-55 mV)",
      "Depolarization (+40 mV, Na+ Influx) & Repolarization (-80 mV, K+ Efflux)",
      "Myelin Sheath & Saltatory Conduction (~100 m/s at Nodes of Ranvier)",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-ap-1",
        statement: "Explain how the Na+/K+ pump maintains a -70 mV resting potential and why crossing -55 mV triggers an all-or-none spike.",
        targetConcepts: [apConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify that sub-threshold stimuli fail to fire while stimuli >= -55 mV always reach full amplitude.",
      },
      {
        objectiveId: "obj-ap-2",
        statement: "Trace voltage-gated Na+ influx driving depolarization to +40 mV followed by K+ efflux driving repolarization and -80 mV hyperpolarization.",
        targetConcepts: [apConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Identify the ion channel responsible for the rising phase (Na+) and falling phase (K+).",
      },
      {
        objectiveId: "obj-ap-3",
        statement: "Compare slow unmyelinated conduction (~1 m/s) against rapid saltatory conduction (~100 m/s) jumping between Nodes of Ranvier.",
        targetConcepts: [apConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Explain why myelin insulation accelerates impulse propagation along axons.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "action_potential_resting",
        title: "1. Resting Potential (-70 mV) & Threshold (-55 mV)",
        purpose: "Show the polarized neuron membrane at -70 mV and the -55 mV all-or-none firing threshold.",
        objectiveIndex: 0,
        concepts: [apConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Neuron Membrane Polarized at -70 mV with Na+/K+ Gradient and -55 mV Threshold",
        narrationScript:
          "At rest, a neuron holds minus 70 millivolts across its membrane. When a stimulus crosses minus 55 millivolts, the neuron fires an all-or-none action potential.",
        modelBinding: {
          modelId: "sim_biological_evolution",
          engineSource: "m82_simulation",
          initialParameters: {},
          isExplanatoryIllustrationOnly: true,
        },
        interactiveParameterIds: [],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "action_potential_depolarization",
        title: "2. Na+ Influx (+40 mV) & K+ Repolarization (-80 mV)",
        purpose: "Plot the live action potential waveform as Na+ channels open to +40 mV and K+ channels repolarize to -80 mV.",
        objectiveIndex: 1,
        concepts: [apConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Live Action Potential Voltage Waveform (-70 mV -> -55 mV -> +40 mV -> -80 mV)",
        narrationScript:
          "Voltage-gated sodium channels snap open and voltage spikes to plus 40 millivolts. Then potassium channels open, dropping voltage to minus 80 millivolts before recovery.",
        modelBinding: {
          modelId: "sim_biological_evolution",
          engineSource: "m82_simulation",
          initialParameters: {},
          isExplanatoryIllustrationOnly: true,
        },
        interactiveParameterIds: [],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "action_potential_myelin",
        title: "3. Saltatory Conduction Along Myelinated Axons (~100 m/s)",
        purpose: "Show the electrical impulse jumping node-to-node across Nodes of Ranvier at up to 100 m/s.",
        objectiveIndex: 2,
        concepts: [apConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Myelinated Axon with Saltatory Impulse Jumping Across Nodes of Ranvier",
        narrationScript:
          "Insulating myelin sheaths force the signal to leap from node to node at up to 100 meters per second, carrying thoughts and reflexes almost instantaneously.",
        modelBinding: {
          modelId: "sim_biological_evolution",
          engineSource: "m82_simulation",
          initialParameters: {},
          isExplanatoryIllustrationOnly: true,
        },
        interactiveParameterIds: [],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: `${topic} — Ion Channels & Saltatory Conduction`,
      description: "Curated 3-scene neurobiology experience covering resting potential (-70 mV), Na+/K+ depolarization spike (+40 mV), and myelinated saltatory conduction (~100 m/s).",
      domain: "biology",
      templateId: "biology_lesson",
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  if (/crispr|cas9|gene\s*edit|chinh\s*sua\s*gen/.test(f)) {
    const crisprConcepts = [
      "Guide RNA (20-nt gRNA) Target Recognition",
      "Cas9 Endonuclease & 5'-NGG-3' PAM Cleavage",
      "DNA Repair: NHEJ Knockout vs HDR Template",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-crispr-1",
        statement: "Explain how a programmable 20-nucleotide guide RNA locates a complementary DNA target site.",
        targetConcepts: [crisprConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify complementary base pairing between the 20-nt guide RNA spacer and the target DNA strand.",
      },
      {
        objectiveId: "obj-crispr-2",
        statement: "Identify why SpCas9 requires a 5'-NGG-3' PAM motif adjacent to the target before creating a double-strand break.",
        targetConcepts: [crisprConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Locate the 5'-NGG-3' PAM sequence immediately downstream of the cut site.",
      },
      {
        objectiveId: "obj-crispr-3",
        statement: "Contrast Non-Homologous End Joining (NHEJ) gene knockout against Homology-Directed Repair (HDR) precision insertion.",
        targetConcepts: [crisprConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare indel knockouts under NHEJ against donor-templated edits under HDR.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "crispr_guide_rna",
        title: "1. Programmable 20-nt Guide RNA Targeting",
        purpose: "Show how guide RNA acts as molecular GPS matching a specific 20-base DNA sequence.",
        objectiveIndex: 0,
        concepts: [crisprConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "comparison_2d_3d",
        primaryVisualElement: "3D DNA Double Helix with Complementary 20-nt Guide RNA Complex",
        narrationScript:
          "How do scientists edit one letter out of three billion DNA base pairs? CRISPR uses a 20-base guide RNA like molecular GPS to lock onto the exact target gene.",
        modelBinding: {
          modelId: "bio_dna_replication",
          engineSource: "m85_science",
          initialParameters: { dnaSequence: "ATGGCTAGCTAA" },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "crispr_cas9_cut",
        title: "2. Cas9 PAM 5'-NGG-3' Recognition & Double-Strand Break",
        purpose: "Demonstrate Cas9 verifying the 5'-NGG-3' PAM motif and cleaving both DNA strands.",
        objectiveIndex: 1,
        concepts: [crisprConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "SpCas9 Endonuclease Cleavage Site at 5'-NGG-3' PAM Motif",
        narrationScript:
          "Once the guide RNA matches the target sequence next to a 5-prime NGG 3-prime PAM site, the Cas9 enzyme cuts cleanly through both strands of the DNA helix.",
        modelBinding: {
          modelId: "bio_dna_replication",
          engineSource: "m85_science",
          initialParameters: { dnaSequence: "ATGGCCGGTTAA" },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "crispr_dna_repair",
        title: "3. Cellular DNA Repair: NHEJ Knockout vs HDR Precision Edit",
        purpose: "Compare error-prone NHEJ knockouts with donor-templated HDR precision gene repair.",
        objectiveIndex: 2,
        concepts: [crisprConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "NHEJ Knockout vs HDR Donor Template Repair Pathways",
        narrationScript:
          "After Cas9 makes the cut, the cell's own repair machinery takes over — either disabling a faulty gene via NHEJ or copying a healthy donor sequence via HDR.",
        modelBinding: {
          modelId: "bio_dna_replication",
          engineSource: "m85_science",
          initialParameters: { dnaSequence: "ATGCGATCGTAA" },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "CRISPR-Cas9 Gene Editing — Guide RNA, PAM & DNA Repair",
      description: "Interactive 3-scene molecular biology lesson covering 20-nt gRNA targeting, SpCas9 5'-NGG-3' PAM cleavage, and NHEJ vs HDR repair.",
      domain: "biology",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4. DNA Replication (Biology)
  if (/dna|adn|double helix|chuoi xoan kep/.test(f)) {
    const objectives: M87LearningObjective[] = [
      { objectiveId: "obj-dna-1", statement: "Identify complementary base pairing (A-T, C-G) along the antiparallel DNA double helix.", targetConcepts: ["DNA Double Helix", "Base Pairing"], masteryClaimAllowed: false, assessmentHint: "Verify the complementary 3'->5' strand for any valid A/T/C/G sequence." },
      { objectiveId: "obj-dna-2", statement: "Trace strand separation, transcription to mRNA, and codon translation into amino acids.", targetConcepts: ["Strand Separation", "Transcription & Translation"], masteryClaimAllowed: false, assessmentHint: "Edit dnaSequence and inspect the resulting mRNA and polypeptide sequence." },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "dna_helix_pairing",
        title: "1. DNA Double Helix & Complementary Base Pairing",
        purpose: "Visualize 3D helical geometry and verify exact Watson-Crick complementarity (A-T, C-G).",
        objectiveIndex: 0,
        concepts: ["DNA Double Helix", "Base Pairing"],
        executionPolicy: "fixed_duration",
        durationSec: 7,
        layout: "comparison_2d_3d",
        primaryVisualElement: "3D DNA Double Helix with Base-Pair Complementarity Table",
        narrationScript: "DNA forms a double helix of two antiparallel strands paired strictly by complementary hydrogen bonding: adenine pairs with thymine, and cytosine pairs with guanine.",
        modelBinding: { modelId: "bio_dna_replication", engineSource: "m85_science", initialParameters: { dnaSequence: "ATGGCTAGCTAA" }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "dna_strand_separation",
        title: "2. Strand Separation & Replication Fork",
        purpose: "Explain helicase unwinding and semi-conservative template copying.",
        objectiveIndex: 1,
        concepts: ["Strand Separation"],
        executionPolicy: "simulation_driven",
        durationSec: 7,
        layout: "split_screen_explanation",
        primaryVisualElement: "Unwound Template Strands & GC-Content Readout",
        narrationScript: "At the replication fork, helicase separates the paired strands so DNA polymerase can synthesize complementary leading and lagging strands from each original template.",
        modelBinding: { modelId: "bio_dna_replication", engineSource: "m85_science", initialParameters: { dnaSequence: "ATGGCTAGCTAA" }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "dna_interactive_translation",
        title: "3. Interactive Sequence Editing, mRNA & Translation",
        purpose: "Let learners edit the coding DNA sequence and observe real transcription and translation.",
        objectiveIndex: 1,
        concepts: ["Transcription & Translation"],
        executionPolicy: "user_controlled",
        durationSec: 9,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Live DNA -> mRNA -> Amino Acid Codon Translator",
        narrationScript: "Modify the coding DNA sequence to observe real-time complementary strand verification, mRNA transcription, and amino acid translation via the standard genetic code.",
        modelBinding: { modelId: "bio_dna_replication", engineSource: "m85_science", initialParameters: { dnaSequence: "ATGGCCGGTTAA" }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["dnaSequence"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "DNA Replication, Base Pairing & Gene Translation",
      description: "Multi-modal molecular biology experience combining 3D double-helix context with real Watson-Crick base pairing, transcription, and codon translation.",
      domain: "biology",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4b. Ideal Gas Law — 3-scene blueprint (aligns idealgas_* localization)
  if (/ideal\s*gas|khi\s*ly\s*tuong|pv\s*=\s*nrt|boyle|charles/.test(f)) {
    const gasConcepts = [
      "State Equation PV = nRT",
      "Boyle & Charles Gas Laws",
      "22.414 L/mol STP & Real Gas Limits",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-idealgas-1",
        statement: "Relate pressure P, volume V, moles n, and Kelvin temperature T via PV = nRT.",
        targetConcepts: [gasConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compute pressure in atmospheres for n = 1 mol at T = 300 K and V = 22.4 L.",
      },
      {
        objectiveId: "obj-idealgas-2",
        statement: "Observe inverse P-V scaling at constant temperature (Boyle) and thermal expansion with T (Charles).",
        targetConcepts: [gasConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Halve volumeL while keeping temperatureK constant and check that pressure doubles.",
      },
      {
        objectiveId: "obj-idealgas-3",
        statement: "Verify the 22.414 L/mol STP benchmark and recognize high-pressure real gas deviations.",
        targetConcepts: [gasConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Evaluate 1 mol at T = 273.15 K and V = 22.4 L to confirm ~1 atm.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "idealgas_pv_nrt",
        title: "1. Ideal Gas State Equation PV = nRT",
        purpose: "Connect pressure P, volume V, amount n, and absolute temperature T in Kelvin.",
        objectiveIndex: 0,
        concepts: [gasConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Interactive Gas Piston Cylinder & Live PV = nRT Telemetry",
        narrationScript:
          "The Ideal Gas Law links pressure, volume, moles, and Kelvin temperature in one equation: P times V equals n R T with R equal to 8.314.",
        modelBinding: {
          modelId: "phys_ideal_gas",
          engineSource: "m85_science",
          initialParameters: { moles: 1, temperatureK: 300, volumeL: 22.4 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["moles", "temperatureK", "volumeL"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "idealgas_boyle_charles",
        title: "2. Boyle Compression & Charles Heating",
        purpose: "Demonstrate inverse pressure-volume scaling at constant T and expansion under heating.",
        objectiveIndex: 1,
        concepts: [gasConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Isothermal P(V) Curve & Thermal Compression Readout",
        narrationScript:
          "Hold temperature steady and cut the volume in half: wall collisions occur twice as often, doubling the pressure. Heat the gas, and it expands rapidly.",
        modelBinding: {
          modelId: "phys_ideal_gas",
          engineSource: "m85_science",
          initialParameters: { moles: 1, temperatureK: 300, volumeL: 11.2 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["volumeL", "temperatureK"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "idealgas_real_limits",
        title: "3. 22.414 L/mol at STP & Real Gas Deviations",
        purpose: "Verify standard molar volume and explain why extreme pressure requires real gas corrections.",
        objectiveIndex: 2,
        concepts: [gasConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "STP Molar Volume Verification & High-Pressure Limit Panel",
        narrationScript:
          "At standard temperature and pressure, one mole of ideal gas occupies 22.414 liters. Under extreme compression near liquefaction, real gases deviate from PV equals nRT.",
        modelBinding: {
          modelId: "phys_ideal_gas",
          engineSource: "m85_science",
          initialParameters: { moles: 1, temperatureK: 273.15, volumeL: 22.4 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["moles", "temperatureK", "volumeL"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Ideal Gas Law — PV = nRT, Boyle/Charles & Real Gas Limits",
      description: "Interactive 3-scene thermodynamics lab exploring PV = nRT, isothermal compression, and STP real-gas boundaries.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4c. Simple Pendulum — 3-scene blueprint (aligns pendulum_* localization)
  if (/pendulum|con\s*lac/.test(f)) {
    const pendulumConcepts = [
      "Period T = 2π·sqrt(L/g)",
      "Potential & Kinetic Energy Swap",
      "Small-Angle sin(θ) ≈ θ vs Nonlinearity",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-pendulum-1",
        statement: "Verify that small-angle pendulum period T = 2π·sqrt(L/g) depends on length L and gravity g, not bob mass.",
        targetConcepts: [pendulumConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Change mass from 1 kg to 10 kg and observe that period stays unchanged.",
      },
      {
        objectiveId: "obj-pendulum-2",
        statement: "Track continuous exchange between gravitational potential energy at turning points and kinetic energy at the bottom.",
        targetConcepts: [pendulumConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare KE and PE at maximum angle versus θ = 0°.",
      },
      {
        objectiveId: "obj-pendulum-3",
        statement: "Contrast small-angle harmonic motion sin(θ) ≈ θ against large-angle nonlinear period lengthening.",
        targetConcepts: [pendulumConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Increase angleDeg from 10° to 90° and inspect anharmonicShiftPct.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "pendulum_period_formula",
        title: "1. Period T = 2π·sqrt(L/g) & Mass Independence",
        purpose: "Show that period depends on rod length L and gravity g rather than bob mass.",
        objectiveIndex: 0,
        concepts: [pendulumConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "RK4 Pendulum Oscillator with Length L and Period Telemetry",
        narrationScript:
          "Hanging a heavier bob does not make a simple pendulum swing faster. Its period T equals two pi times the square root of L over g, depending only on length and gravity.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 15, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["length", "g", "mass"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "pendulum_energy_swap",
        title: "2. Conservation & Potential-Kinetic Energy Swap",
        purpose: "Visualize PE peaking at both endpoints and converting cleanly into KE at the lowest point.",
        objectiveIndex: 1,
        concepts: [pendulumConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Live Potential vs Kinetic Energy Exchange Plot",
        narrationScript:
          "At each highest turning point, the bob pauses with maximum potential energy, then accelerates through the bottom where all that energy becomes kinetic energy.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 30, g: 9.81, mass: 2, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "mass", "damping"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "pendulum_small_angle",
        title: "3. Small-Angle sin(θ) ≈ θ vs Nonlinear Swing",
        purpose: "Compare small-angle harmonic period against large-angle RK4 nonlinear period shift.",
        objectiveIndex: 2,
        concepts: [pendulumConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Small-Angle SHM vs Large-Angle Nonlinear Period Comparator",
        narrationScript:
          "For small angles, sine of theta approximates theta and keeps steady clockwork time. Release the pendulum from a wide angle, and the true nonlinear period grows noticeably slower.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 90, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length", "g"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Simple Pendulum — Period Law, Energy Swap & Nonlinearity",
      description: "Interactive 3-scene RK4 pendulum lab covering T = 2π·sqrt(L/g), mechanical energy conservation, and large-angle anharmonic shift.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4d. Fourier Transform — 3-scene blueprint (aligns fourier_* localization)
  if (/fourier/.test(f)) {
    const fourierConcepts = [
      "Time-Domain Composite Signal",
      "Frequency-Domain Projection e^{-iωt}",
      "Fast Fourier Transform O(N log N)",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-fourier-1",
        statement: "Decompose a complex time-domain waveform into constituent sinusoidal frequencies.",
        targetConcepts: [fourierConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Identify how summing distinct sine waves produces a composite signal.",
      },
      {
        objectiveId: "obj-fourier-2",
        statement: "Interpret frequency-domain projection via complex exponential winding e^{-iωt} and spectral peaks.",
        targetConcepts: [fourierConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe why matching a test frequency produces a sharp magnitude peak.",
      },
      {
        objectiveId: "obj-fourier-3",
        statement: "Understand how the Fast Fourier Transform (FFT) reduces complexity from O(N^2) to O(N log N).",
        targetConcepts: [fourierConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Connect FFT speedup to real-time audio, Wi-Fi, 5G, and MRI imaging.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "fourier_signal_mix",
        title: "1. Composite Time-Domain Signal to Pure Sine Waves",
        purpose: "Show how any complex waveform decomposes into summed sinusoids of distinct frequencies.",
        objectiveIndex: 0,
        concepts: [fourierConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Composite Waveform & Constituent Sinusoid Decomposition",
        narrationScript:
          "How does a computer split a tangled audio wave into individual musical notes? The Fourier Transform decomposes any complex time signal into pure sine waves.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 2, force: 4, dt: 0.5 },
          recommendedSteps: 4,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "fourier_spectrum_split",
        title: "2. Frequency Projection via Complex Exponential e^{-iωt}",
        purpose: "Wrap the signal around the complex unit circle to expose resonant frequency peaks.",
        objectiveIndex: 1,
        concepts: [fourierConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Complex Winding Plane & Magnitude Spectrum Peaks",
        narrationScript:
          "By multiplying the signal by e to the minus i omega t and integrating across time, only the frequencies present in the signal align to create sharp spectral spikes.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 2, force: 8, dt: 0.25 },
          recommendedSteps: 8,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "fourier_fft_world",
        title: "3. Fast Fourier Transform O(N log N) in Modern Tech",
        purpose: "Contrast O(N^2) DFT against O(N log N) FFT powering Wi-Fi, 5G, MP3, and MRI.",
        objectiveIndex: 2,
        concepts: [fourierConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "DFT O(N^2) vs FFT O(N log N) Spectrum Pipeline",
        narrationScript:
          "The Fast Fourier Transform slashes computation from O of N squared down to O of N log N, quietly powering Wi-Fi, 5G, MP3 compression, and medical MRI scanners.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 4, force: 12, dt: 0.2 },
          recommendedSteps: 12,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Fourier Transform — Signal Decomposition, Spectrum & FFT",
      description: "Interactive 3-scene mathematics lesson linking time-domain signals, complex frequency projection, and O(N log N) FFT.",
      domain: "mathematics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4e. Bayes Theorem — 3-scene blueprint (aligns bayes_* localization)
  if (/bayes|bayesian|dinh\s*ly\s*bayes/.test(f)) {
    const bayesConcepts = [
      "Base Rate Fallacy & Prior P(A)",
      "Bayes Posterior Update P(A|B) = P(B|A)·P(A) / P(B)",
      "Real-World Bayesian Inference (AI, Spam, Medicine)",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-bayes-1",
        statement: "Explain why a low base rate P(A) causes false positives to dominate even for a 99% accurate test.",
        targetConcepts: [bayesConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare true positives against false positives when prevalence is 1%.",
      },
      {
        objectiveId: "obj-bayes-2",
        statement: "Compute posterior probability P(A|B) = P(B|A)·P(A) / P(B) by combining prior belief with new evidence.",
        targetConcepts: [bayesConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify how normalizing by total evidence P(B) updates the posterior.",
      },
      {
        objectiveId: "obj-bayes-3",
        statement: "Apply sequential Bayesian updating to spam filtering, medical diagnostics, and autonomous AI systems.",
        targetConcepts: [bayesConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how repeated independent evidence sharpens posterior confidence.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "bayes_prior_trap",
        title: "1. Base Rate Fallacy & Prior Probability P(A)",
        purpose: "Demonstrate how a 1% base rate makes a 99% accurate positive test only ~16.7% likely to be true.",
        objectiveIndex: 0,
        concepts: [bayesConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Base Rate Contingency Matrix & False-Positive Trap Breakdown",
        narrationScript:
          "If a 99 percent accurate test comes back positive, is your chance of having the disease 99 percent? No — when the base rate is 1 percent, false positives outnumber true positives.",
        modelBinding: {
          modelId: "sim_probability_sampling",
          engineSource: "m82_simulation",
          initialParameters: { mutationRate: 0.05, seed: 42 },
          recommendedSteps: 2,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mutationRate", "seed"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bayes_formula_update",
        title: "2. Bayes Formula: P(A|B) = P(B|A)·P(A) / P(B)",
        purpose: "Combine prior P(A) with likelihood P(B|A) normalized by marginal evidence P(B).",
        objectiveIndex: 1,
        concepts: [bayesConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Interactive Prior-to-Posterior Bayesian Update Readout",
        narrationScript:
          "Bayes Theorem multiplies the prior probability P of A by the likelihood P of B given A, then divides by total evidence P of B to produce an exact posterior.",
        modelBinding: {
          modelId: "sim_probability_sampling",
          engineSource: "m82_simulation",
          initialParameters: { mutationRate: 0.15, seed: 42 },
          recommendedSteps: 4,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mutationRate", "seed"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bayes_real_world",
        title: "3. Bayesian Updating in AI, Spam Filters & Medicine",
        purpose: "Show how sequential evidence updates beliefs in real-world probabilistic systems.",
        objectiveIndex: 2,
        concepts: [bayesConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Sequential Evidence Belief Convergence Plot",
        narrationScript:
          "From email spam filters and clinical diagnostics to self-driving perception and modern AI, Bayesian inference continuously updates probabilities as new evidence arrives.",
        modelBinding: {
          modelId: "sim_probability_sampling",
          engineSource: "m82_simulation",
          initialParameters: { mutationRate: 0.25, seed: 108 },
          recommendedSteps: 6,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mutationRate", "seed"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Bayes Theorem — Base Rate Fallacy & Posterior Updating",
      description: "Interactive 3-scene probability lesson covering base-rate priors, Bayes posterior formula, and real-world Bayesian inference.",
      domain: "mathematics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4f. Black Hole Event Horizon — 3-scene blueprint (aligns bh_* localization)
  if (/black\s*hole|event\s*horizon|schwarzschild|ho\s*den|lo\s*den|chan\s*troi\s*su\s*kien/.test(f)) {
    const bhConcepts = [
      "Schwarzschild Radius r_s = 2GM/c^2",
      "Gravitational Time Dilation Near r_s",
      "Tidal Gradient & Spaghettification",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-bh-1",
        statement: "Relate central mass M to the Schwarzschild event horizon radius r_s = 2GM/c^2 where escape speed reaches c.",
        targetConcepts: [bhConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify how increasing starMassSolar scales gravitational pull and horizon radius.",
      },
      {
        objectiveId: "obj-bh-2",
        statement: "Interpret extreme gravitational time dilation and Earth/Sun Schwarzschild compression scales.",
        targetConcepts: [bhConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare the Sun's 2.95 km Schwarzschild radius against Earth's 8.87 mm radius.",
      },
      {
        objectiveId: "obj-bh-3",
        statement: "Explain how steep radial gravity gradients across an infalling body produce tidal spaghettification.",
        targetConcepts: [bhConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how reducing orbital distance intensifies the radial gravitational gradient.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "bh_schwarzschild_radius",
        title: "1. Event Horizon & Schwarzschild Radius r_s = 2GM/c^2",
        purpose: "Define the point-of-no-return boundary where escape velocity equals the speed of light c.",
        objectiveIndex: 0,
        concepts: [bhConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "comparison_2d_3d",
        primaryVisualElement: "3D Black Hole Accretion Disk & Schwarzschild Radius Boundary",
        narrationScript:
          "The event horizon is a black hole's boundary of no return. At the Schwarzschild radius r_s equals 2 G M over c squared, even light cannot escape.",
        modelBinding: {
          modelId: "space_planetary_orbit",
          engineSource: "m85_science",
          initialParameters: { semiMajorAU: 1.0, eccentricity: 0.1, starMassSolar: 3.0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["starMassSolar", "semiMajorAU"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bh_time_dilation",
        title: "2. Extreme Compression & Gravitational Time Dilation",
        purpose: "Contrast Earth's 8.87 mm and the Sun's 2.95 km horizon scales alongside slowing clocks near r_s.",
        objectiveIndex: 1,
        concepts: [bhConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Spacetime Curvature Well & Clock Dilation Comparator",
        narrationScript:
          "Compressing Earth into a black hole shrinks it to 8.87 millimeters. Near that horizon, curved spacetime slows an infalling clock nearly to a standstill for distant observers.",
        modelBinding: {
          modelId: "space_planetary_orbit",
          engineSource: "m85_science",
          initialParameters: { semiMajorAU: 0.5, eccentricity: 0.35, starMassSolar: 4.5 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["starMassSolar", "eccentricity"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bh_spaghettification",
        title: "3. Tidal Force Gradient & Spaghettification",
        purpose: "Visualize extreme differential gravity stretching infalling matter along the radial axis.",
        objectiveIndex: 2,
        concepts: [bhConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Radial Tidal Stretching & Eccentric Periapsis Dive",
        narrationScript:
          "Close to a black hole, gravity pulls vastly harder on your feet than your head. That steep tidal gradient stretches matter into a thin stream called spaghettification.",
        modelBinding: {
          modelId: "space_planetary_orbit",
          engineSource: "m85_science",
          initialParameters: { semiMajorAU: 0.35, eccentricity: 0.65, starMassSolar: 5.0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["starMassSolar", "semiMajorAU", "eccentricity"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Black Hole Event Horizon — Schwarzschild Radius & Spacetime",
      description: "Interactive 3-scene astrophysics exploration covering Schwarzschild radius, gravitational time dilation, and tidal spaghettification.",
      domain: "astronomy",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4g. PageRank Algorithm — 3-scene blueprint (aligns pr_* localization)
  if (/pagerank|page\s*rank|xep\s*hang\s*trang/.test(f)) {
    const prConcepts = [
      "Weighted Hyperlink Votes",
      "Random Surfer & Damping Factor d = 0.85",
      "Power Iteration & Markov Stationary Eigenvector",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-pr-1",
        statement: "Model web pages as a directed graph where incoming links act as authority-weighted votes.",
        targetConcepts: [prConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Explain why a link from a high-authority hub transfers more rank than many low-rank links.",
      },
      {
        objectiveId: "obj-pr-2",
        statement: "Incorporate the random surfer damping factor d = 0.85 to escape dangling nodes and spider traps.",
        targetConcepts: [prConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify the 85% link-follow vs 15% random-teleport transition split.",
      },
      {
        objectiveId: "obj-pr-3",
        statement: "Trace power iteration of PR(u) = (1-d)/N + d·Sum(PR(v)/L(v)) converging to a unique stationary vector.",
        targetConcepts: [prConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how repeated matrix-vector updates stabilize page rank scores.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "pr_link_votes",
        title: "1. Web Graph & Authority-Weighted Link Votes",
        purpose: "Represent hyperlinks as directed endorsements weighted by the source page's own importance.",
        objectiveIndex: 0,
        concepts: [prConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Directed Web Graph with Authority-Weighted Incoming Links",
        narrationScript:
          "How did Google rank billions of web pages? PageRank treats every hyperlink as a vote, where endorsements from already-trusted pages carry far greater weight.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "" },
          recommendedSteps: 4,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "pr_damping_surfer",
        title: "2. Random Surfer Model & Damping Factor d = 0.85",
        purpose: "Combine 85% link traversal with 15% random teleportation to eliminate dead-end traps.",
        objectiveIndex: 1,
        concepts: [prConcepts[1]!],
        executionPolicy: "algorithm_driven",
        durationSec: 6,
        layout: "step_by_step_algorithm",
        primaryVisualElement: "Random Surfer Transition Graph (d = 0.85 Follow / 0.15 Teleport)",
        narrationScript:
          "PageRank models a random surfer with damping factor d equal to 0.85: 85 percent of clicks follow an outgoing link, while 15 percent jump to a random page to escape dead ends.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "2:1,2:2,4:2,4:3" },
          recommendedSteps: 10,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["obstacles", "goalX"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "pr_power_iteration",
        title: "3. Power Iteration & Markov Stationary Convergence",
        purpose: "Iterate PR(u) = (1-d)/N + d·Sum(PR(v)/L(v)) until global rankings converge.",
        objectiveIndex: 2,
        concepts: [prConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Power Iteration Rank Convergence & Stationary Distribution",
        narrationScript:
          "Running power iteration on PR of u over a few dozen rounds converges every node to the unique principal eigenvector and stationary distribution of the Markov web graph.",
        modelBinding: {
          modelId: "sim_network_routing",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 6, obstacles: "2:0,2:1,2:2,4:3,4:4" },
          recommendedSteps: 18,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX", "obstacles"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "PageRank Algorithm — Link Votes, Random Surfer & Power Iteration",
      description: "Interactive 3-scene algorithm walkthrough covering weighted web-graph votes, d=0.85 random surfer teleportation, and Markov power iteration.",
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4h. Fibonacci and Golden Ratio — 3-scene blueprint (aligns fib_* localization)
  if (/fibonacci|golden\s*ratio|ty\s*le\s*vang|ti\s*le\s*vang/.test(f)) {
    const fibConcepts = [
      "Fibonacci Recurrence F(n) = F(n-1) + F(n-2)",
      "Golden Ratio φ = (1 + √5)/2 ≈ 1.618034",
      "Golden Angle 137.5° Botanical Phyllotaxis",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-fib-1",
        statement: "Generate Fibonacci terms via F(n) = F(n-1) + F(n-2) starting from F(0) = 0 and F(1) = 1.",
        targetConcepts: [fibConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify consecutive sums 1, 1, 2, 3, 5, 8, 13, 21, 34, 55.",
      },
      {
        objectiveId: "obj-fib-2",
        statement: "Demonstrate that consecutive Fibonacci ratios F(n+1)/F(n) converge to φ = (1 + √5)/2 ≈ 1.618034.",
        targetConcepts: [fibConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Check 55/34 and 89/55 approaching the positive root of φ² = φ + 1.",
      },
      {
        objectiveId: "obj-fib-3",
        statement: "Connect the golden angle 360°/φ² ≈ 137.5° to optimal seed packing in sunflowers and pinecones.",
        targetConcepts: [fibConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe why irrational golden-angle turns prevent radial spoke overlap.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "fib_sequence_growth",
        title: "1. Fibonacci Recurrence F(n) = F(n-1) + F(n-2)",
        purpose: "Build the sequence 1, 1, 2, 3, 5, 8, 13, 21 where each term sums the prior two.",
        objectiveIndex: 0,
        concepts: [fibConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Fibonacci Tiled Squares & Exponential Term Growth Plot",
        narrationScript:
          "Start with 1 and 1, then add the previous two numbers to get the next: 2, 3, 5, 8, 13, 21. That simple recurrence builds the legendary Fibonacci sequence.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 1, force: 2, dt: 0.5 },
          recommendedSteps: 5,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "fib_golden_ratio_phi",
        title: "2. Convergence to Golden Ratio φ = (1 + √5)/2 ≈ 1.618",
        purpose: "Track F(n+1)/F(n) oscillating tightly onto the irrational constant φ ≈ 1.618034.",
        objectiveIndex: 1,
        concepts: [fibConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Consecutive Ratio F(n+1)/F(n) Convergence Curve to φ = 1.618034",
        narrationScript:
          "Divide any Fibonacci number by the one before it and the ratio locks onto a remarkable constant: the Golden Ratio phi, approximately 1.618034, solving phi squared equals phi plus one.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 2, force: 5, dt: 0.25 },
          recommendedSteps: 8,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "fib_nature_spiral",
        title: "3. Golden Angle 137.5° & Nature's Optimal Packing",
        purpose: "Show how rotating seeds by 360°/φ² ≈ 137.5° maximizes packing density in phyllotaxis.",
        objectiveIndex: 2,
        concepts: [fibConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Phyllotaxis Sunflower Spiral at Golden Angle 137.5°",
        narrationScript:
          "From sunflower heads to pinecones, nature places each new seed at the golden angle of 137.5 degrees so spirals pack as densely as possible without wasting space.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 3, force: 8, dt: 0.2 },
          recommendedSteps: 13,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Fibonacci and Golden Ratio — Recurrence, φ = 1.618 & Phyllotaxis",
      description: "Interactive 3-scene mathematics lesson covering F(n)=F(n-1)+F(n-2), convergence to φ=(1+√5)/2, and 137.5° botanical packing.",
      domain: "mathematics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4i. Quantum Entanglement — 3-scene blueprint (aligns qe_* localization)
  if (/entanglement|vuong\s*viu\s*luong\s*tu|roi\s*luong\s*tu|bell'?s?\s*inequality|epr\s*paradox/.test(f)) {
    const qeConcepts = [
      "Non-Separable Bell State |Φ+> = (|00>+|11>)/√2",
      "Bell / CHSH Inequality Violation (2√2 > 2)",
      "No-Communication Theorem (No FTL Signaling)",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-qe-1",
        statement: "Explain why an entangled Bell state links measurement outcomes of two separated particles instantly.",
        targetConcepts: [qeConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify that |Φ+> cannot be written as a product of two independent single-qubit states.",
      },
      {
        objectiveId: "obj-qe-2",
        statement: "Interpret Bell's CHSH inequality violation (2√2 ≈ 2.828 > 2) ruling out local hidden variables.",
        targetConcepts: [qeConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare the classical local-realism bound |S| <= 2 against the quantum Tsirelson bound 2√2.",
      },
      {
        objectiveId: "obj-qe-3",
        statement: "Apply the No-Communication Theorem to explain why entanglement never sends faster-than-light messages.",
        targetConcepts: [qeConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Note that each local measurement yields a 50/50 random bit until compared via a classical channel.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "qe_spooky_pair",
        title: "1. Entangled Bell Pair |Φ+> Across Cosmic Distances",
        purpose: "Introduce non-separable two-qubit spin correlation independent of spatial separation.",
        objectiveIndex: 0,
        concepts: [qeConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Entangled Bell State |Φ+> = (|00>+|11>)/√2 Spin Correlation Stage",
        narrationScript:
          "Create an entangled pair of quantum particles and separate them across a galaxy: measuring the spin of one immediately determines the correlated state of its twin.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 15, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "qe_bell_inequality",
        title: "2. Bell / CHSH Inequality Violation (2√2 > 2)",
        purpose: "Show how Nobel-winning Bell tests violate the classical bound S <= 2 up to 2√2 ≈ 2.828.",
        objectiveIndex: 1,
        concepts: [qeConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Classical Local-Realism Limit (2.0) vs Quantum CHSH Correlation (2.828)",
        narrationScript:
          "Einstein called it spooky action at a distance. Yet the 2022 Nobel Prize Bell tests broke the classical limit of 2 up to 2.828, ruling out local hidden variables.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 45, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "qe_no_ftl_limit",
        title: "3. No-Communication Theorem & Quantum Cryptography",
        purpose: "Clarify why local randomness prevents FTL signaling while enabling quantum key distribution.",
        objectiveIndex: 2,
        concepts: [qeConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "No-Communication Theorem & Quantum Key Distribution (QKD) Channel",
        narrationScript:
          "Entanglement cannot send messages faster than light because each local outcome is purely random until compared classically — yet it powers quantum computing and unbreakable quantum cryptography.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 60, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Quantum Entanglement — Bell States, CHSH Violation & No-Communication",
      description: "Interactive 3-scene quantum physics lesson covering entangled Bell pairs, CHSH violation (2√2 > 2), and the No-Communication Theorem.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4j. Game Theory Prisoner Dilemma — 3-scene blueprint (aligns gt_* localization)
  if (/game\s*theory|prisoner'?s?\s*dilemma|nash\s*equilibrium|ly\s*thuyet\s*tro\s*choi|the\s*tien\s*thoai\s*luong\s*nan/.test(f)) {
    const gtConcepts = [
      "Payoff Matrix (Cooperate vs Defect: T > R > P > S)",
      "Dominant Strategy & Nash Equilibrium (Defect, Defect)",
      "Iterated Prisoner's Dilemma & Tit-for-Tat Cooperation",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-gt-1",
        statement: "Read a 2x2 Prisoner's Dilemma payoff matrix and compare Mutual Cooperation against unilateral Defection.",
        targetConcepts: [gtConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify the payoff ordering T > R > P > S (e.g., 5 > 3 > 1 > 0).",
      },
      {
        objectiveId: "obj-gt-2",
        statement: "Prove why Mutual Defection is the unique Nash Equilibrium despite being Pareto-inferior to Mutual Cooperation.",
        targetConcepts: [gtConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Check that neither player can improve their payoff by unilaterally switching from Defect to Cooperate.",
      },
      {
        objectiveId: "obj-gt-3",
        statement: "Explain how repeated interaction enables Tit-for-Tat to sustain cooperation in iterated games.",
        targetConcepts: [gtConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Contrast one-shot defection against Axelrod's iterated tournament winning strategy.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "gt_payoff_matrix",
        title: "1. Prisoner's Dilemma Payoff Matrix (Cooperate vs Defect)",
        purpose: "Present the 2x2 payoff matrix where unilateral defection beats mutual cooperation.",
        objectiveIndex: 0,
        concepts: [gtConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "2x2 Prisoner's Dilemma Payoff Matrix (T > R > P > S)",
        narrationScript:
          "Two suspects are interrogated separately: if both stay silent they serve only one year, yet betraying a silent partner sets you completely free.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 1, force: 3, dt: 0.5 },
          recommendedSteps: 5,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "gt_nash_equilibrium",
        title: "2. Nash Equilibrium — The Trap of Rational Self-Interest",
        purpose: "Show why Defect is a strictly dominant strategy leading both players to a worse outcome.",
        objectiveIndex: 1,
        concepts: [gtConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Dominant Strategy Arrows Converging on Mutual Defection Nash Equilibrium",
        narrationScript:
          "No matter what the other player chooses, defecting yields a better individual payoff. So two rational players both defect and end up worse off — the classic Nash Equilibrium.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 2, force: 1, dt: 0.25 },
          recommendedSteps: 8,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "gt_tit_for_tat",
        title: "3. Iterated Games & Tit-for-Tat Cooperation",
        purpose: "Demonstrate how repeated rounds let Tit-for-Tat outperform pure defectors.",
        objectiveIndex: 2,
        concepts: [gtConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Iterated Prisoner's Dilemma Cumulative Payoff Chart (Tit-for-Tat vs Always Defect)",
        narrationScript:
          "When the game repeats over many rounds, Tit-for-Tat — start by cooperating, then mirror your opponent's last move — wins tournaments and sustains mutual trust.",
        modelBinding: {
          modelId: "sim_mathematical_dynamics",
          engineSource: "m82_simulation",
          initialParameters: { mass: 3, force: 5, dt: 0.2 },
          recommendedSteps: 10,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mass", "force", "dt"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Game Theory Prisoner Dilemma — Payoff Matrix, Nash Equilibrium & Tit-for-Tat",
      description: "Interactive 3-scene mathematics lesson covering the Prisoner's Dilemma payoff matrix, Nash Equilibrium, and iterated Tit-for-Tat cooperation.",
      domain: "mathematics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4k. Double Slit Experiment — 3-scene blueprint (aligns ds_* localization)
  if (/double\s*slit|two\s*slit|khe\s*kep|hai\s*khe|khe\s*doi|thi\s*nghiem\s*young|young'?s?\s*slit/.test(f)) {
    const dsConcepts = [
      "Interference Fringes d·sin(θ) = m·λ",
      "Single-Particle Wave Superposition |ψ1 + ψ2|²",
      "Which-Path Measurement & Quantum Decoherence",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-ds-1",
        statement: "Predict bright and dark interference fringe positions using d·sin(θ) = m·λ.",
        targetConcepts: [dsConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Verify how increasing wavelength λ or decreasing slit spacing d widens fringe spacing.",
      },
      {
        objectiveId: "obj-ds-2",
        statement: "Explain how single particles fired one by one still form wave interference via |ψ1 + ψ2|².",
        targetConcepts: [dsConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Identify the cross term 2 Re(ψ1* ψ2) responsible for constructive and destructive bands.",
      },
      {
        objectiveId: "obj-ds-3",
        statement: "Describe how which-path detection destroys phase coherence and collapses fringes into two classical bands.",
        targetConcepts: [dsConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Note that physical entanglement with a detector, not human consciousness, causes decoherence.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "ds_wave_fringes",
        title: "1. Single Particles Forming Wave Interference Fringes",
        purpose: "Show particles passing through two slits building alternating bright and dark fringes d·sin(θ) = m·λ.",
        objectiveIndex: 0,
        concepts: [dsConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Double-Slit Wavefront & Constructive Fringe Pattern (d·sin(θ) = m·λ)",
        narrationScript:
          "Fire single electrons one by one through two narrow slits. Instead of two classical stripes, the detector screen builds alternating bright and dark interference fringes just like water waves.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 20, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "ds_single_electron",
        title: "2. Probability Amplitude Superposition |ψ1 + ψ2|²",
        purpose: "Explain how each particle propagates as a probability wave interfering with itself.",
        objectiveIndex: 1,
        concepts: [dsConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Superposition Intensity Curve I = |ψ1 + ψ2|² vs Classical |ψ1|² + |ψ2|²",
        narrationScript:
          "In quantum mechanics, each individual particle travels as a probability amplitude wave passing through both slits at once, interfering with itself according to |psi-1 plus psi-2| squared.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 1.5, angleDeg: 35, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "ds_observer_collapse",
        title: "3. Which-Path Detector & Decoherence Collapse",
        purpose: "Show how measuring which slit the particle enters destroys phase coherence into two classical bands.",
        objectiveIndex: 2,
        concepts: [dsConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Which-Path Sensor Toggle: Interference Fringes vs Two Classical Bands",
        narrationScript:
          "Place a which-path detector at the slits and the interference pattern vanishes instantly, collapsing into two classical bands as measurement interaction breaks wave phase coherence.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2.5, angleDeg: 50, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Double Slit Experiment — Wave-Particle Duality & Decoherence",
      description: "Interactive 3-scene quantum physics lesson covering d·sin(θ)=m·λ interference fringes, |ψ1+ψ2|² superposition, and which-path decoherence.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 4l. Chaos Theory Butterfly Effect — 3-scene blueprint (aligns chaos_* localization)
  if (/chaos\s*theory|butterfly\s*effect|lorenz|ly\s*thuyet\s*hon\s*loan|hieu\s*ung\s*canh\s*buom/.test(f)) {
    const chaosConcepts = [
      "Deterministic Chaos & Initial Condition Sensitivity",
      "Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)",
      "Positive Lyapunov Exponent λ > 0 & Weather Horizon",
    ];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-chaos-1",
        statement: "Explain how deterministic nonlinear equations with zero randomness produce wildly diverging trajectories from 0.0001 initial differences.",
        targetConcepts: [chaosConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Contrast deterministic chaos against stochastic random noise.",
      },
      {
        objectiveId: "obj-chaos-2",
        statement: "Describe the 3D Lorenz strange attractor (σ=10, ρ=28, β=8/3) whose bounded butterfly-wing trajectories never repeat or intersect.",
        targetConcepts: [chaosConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Observe how trajectories switch unpredictably between the two butterfly lobes.",
      },
      {
        objectiveId: "obj-chaos-3",
        statement: "Quantify exponential divergence |δ(t)| ≈ |δ₀|·e^(λt) with positive Lyapunov exponent λ > 0 and its ~2-week weather forecast limit.",
        targetConcepts: [chaosConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Note that improving measurement precision by 10x adds only a fixed constant to the predictability horizon.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "chaos_butterfly_sensitivity",
        title: "1. Deterministic Chaos & 0.0001 Initial Sensitivity",
        purpose: "Show two nearly identical initial states diverging dramatically under exact deterministic equations.",
        objectiveIndex: 0,
        concepts: [chaosConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Dual Trajectories Starting Δx₀ = 0.0001 Apart Diverging Over Time",
        narrationScript:
          "Chaos is not randomness. Even when exact differential equations govern every step, a tiny 0.0001 difference in initial conditions causes two trajectories to split completely apart — the Butterfly Effect.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2, angleDeg: 45, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "chaos_lorenz_attractor",
        title: "2. The Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)",
        purpose: "Visualize Edward Lorenz's 3-equation atmospheric convection system tracing a fractal butterfly attractor.",
        objectiveIndex: 1,
        concepts: [chaosConcepts[1]!],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "3D Lorenz Butterfly Attractor Phase-Space Orbit",
        narrationScript:
          "Meteorologist Edward Lorenz discovered that three simple convection equations with sigma 10, rho 28, and beta 8 thirds trace a bounded butterfly-shaped strange attractor that never repeats or intersects.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 1.5, angleDeg: 60, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "chaos_lyapunov_horizon",
        title: "3. Positive Lyapunov Exponent & Weather Forecast Horizon",
        purpose: "Explain exponential error growth |δ(t)| ≈ |δ₀|·e^(λt) imposing a hard ~2-week atmospheric limit.",
        objectiveIndex: 2,
        concepts: [chaosConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Exponential Error Divergence e^(λt) vs Finite Predictability Horizon",
        narrationScript:
          "Because a positive Lyapunov exponent amplifies microscopic errors exponentially as e to the lambda t, even the fastest supercomputers face a hard predictability horizon of about two weeks for exact weather.",
        modelBinding: {
          modelId: "phys_pendulum",
          engineSource: "m85_science",
          initialParameters: { length: 2.5, angleDeg: 75, g: 9.81, mass: 1, damping: 0 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["angleDeg", "length"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Chaos Theory Butterfly Effect — Lorenz Attractor & Lyapunov Horizon",
      description: "Interactive 3-scene physics lesson covering deterministic chaos, the Lorenz strange attractor (σ=10, ρ=28, β=8/3), and exponential Lyapunov divergence.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 5. Physics Projectile Motion
  if (/projectile|nem xien|ballistic|parabolic motion|gravity/.test(f)) {
    const objectives: M87LearningObjective[] = [
      { objectiveId: "obj-phys-1", statement: "Analyze horizontal and vertical velocity decomposition under uniform gravity.", targetConcepts: ["Velocity Components", "Gravity"], masteryClaimAllowed: false, assessmentHint: "Compare 45° launch range against 30° and 60°." },
      { objectiveId: "obj-phys-2", statement: "Observe how gravity g, launch speed v₀, mass, and linear air drag reshape real RK4 trajectories.", targetConcepts: ["RK4 Trajectory", "Air Drag & Energy"], masteryClaimAllowed: false, assessmentHint: "Reduce g from 9.81 m/s² (Earth) to 3.71 m/s² (Mars) or add linear drag." },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "phys_launch_vectors",
        title: "1. Initial Speed, Launch Angle & Velocity Components",
        purpose: "Introduce launch vector decomposition vₓ = v₀ cos(θ) and vᵧ = v₀ sin(θ).",
        objectiveIndex: 0,
        concepts: ["Velocity Components"],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "RK4 Vacuum Trajectory Plot (v₀=25 m/s, θ=45°, g=9.81 m/s²)",
        narrationScript: "A projectile launched at speed v-zero and angle theta separates into constant horizontal velocity and vertically accelerated motion under gravity.",
        modelBinding: { modelId: "phys_projectile_motion", engineSource: "m85_science", initialParameters: { v0: 25, angleDeg: 45, g: 9.81, y0: 0, mass: 2, dragCoeff: 0 }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["v0", "angleDeg"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "phys_gravity_comparison",
        title: "2. Gravity & Planetary Trajectory Sensitivity",
        purpose: "Demonstrate real RK4 trajectory changes when gravitational acceleration g changes.",
        objectiveIndex: 1,
        concepts: ["Gravity", "RK4 Trajectory"],
        executionPolicy: "user_controlled",
        durationSec: 9,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Live Gravity Slider & Multi-Curve Range/Height Plot",
        narrationScript: "Adjust gravitational acceleration g right now, for example from Earth at 9.81 meters per second squared down to Mars at 3.71, to watch the real Runge-Kutta solver recompute range, max height, and flight time.",
        modelBinding: { modelId: "phys_projectile_motion", engineSource: "m85_science", initialParameters: { v0: 25, angleDeg: 45, g: 9.81, y0: 0, mass: 2, dragCoeff: 0 }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["g", "v0", "angleDeg", "mass"],
        blocksAutoAdvance: true,
      },
      {
        sceneKey: "phys_drag_energy",
        title: "3. Air Drag Dissipation vs Vacuum Energy Conservation",
        purpose: "Compare conservative vacuum trajectories against dissipative linear drag.",
        objectiveIndex: 1,
        concepts: ["Air Drag & Energy"],
        executionPolicy: "simulation_driven",
        durationSec: 8,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Dissipative Drag Trajectory & Mechanical Energy Conservation Readout",
        narrationScript: "In an idealized vacuum, total mechanical energy stays conserved along the parabola. Adding linear air drag dissipates kinetic energy continuously, shortening horizontal range and making the arc asymmetric.",
        modelBinding: { modelId: "phys_projectile_motion", engineSource: "m85_science", initialParameters: { v0: 25, angleDeg: 45, g: 9.81, y0: 0, mass: 2, dragCoeff: 0.4 }, isExplanatoryIllustrationOnly: false },
        interactiveParameterIds: ["dragCoeff", "mass", "g"],
        blocksAutoAdvance: false,
      },
    ];
    return {
      semanticContext,
      title: "Physics Projectile Motion — Real RK4 Dynamics & Gravity Lab",
      description: "Interactive physics experiment combining RK4 trajectory plots, velocity decomposition, planetary gravity control, and drag energy dissipation.",
      domain: "physics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 5b. Genetic Algorithm — 3-scene viral blueprint (aligns genalg_* localization + 30fps genetic visual mode)
  if (/genetic algorithm|thuat toan di truyen|evolutionary algorithm/.test(f)) {
    const gaConcepts = ["Population & Fitness", "Crossover & Mutation", "Generational Convergence"];
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-ga-1",
        statement: "Score fitness across a seeded population of encoded chromosomes.",
        targetConcepts: [gaConcepts[0]!],
        masteryClaimAllowed: false,
        assessmentHint: "Identify elite individuals with fitness >= 0.85.",
      },
      {
        objectiveId: "obj-ga-2",
        statement: "Apply parent selection, crossover splitting, and bit-flip mutation.",
        targetConcepts: [gaConcepts[1]!],
        masteryClaimAllowed: false,
        assessmentHint: "Watch one mutation bit flip escape a local optimum.",
      },
      {
        objectiveId: "obj-ga-3",
        statement: "Track fitness convergence across generations 1..40 toward a global optimum.",
        targetConcepts: [gaConcepts[2]!],
        masteryClaimAllowed: false,
        assessmentHint: "Compare generation 5 vs generation 40 average fitness.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "genalg_population",
        title: "1. Population & Fitness Chromosomes",
        purpose: "Initialize candidates and rank fitness scores under a reproducible seed.",
        objectiveIndex: 0,
        concepts: [gaConcepts[0]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "30fps Population Matrix & Live Fitness Bars",
        narrationScript:
          "A genetic algorithm starts with many random-encoded solutions — each chromosome earns a fitness score that decides survival.",
        modelBinding: {
          modelId: "sim_genetic_algorithm",
          engineSource: "m82_simulation",
          initialParameters: { populationSize: 8, mutationRate: 0.12, crossoverRate: 0.85, seed: 42 },
          recommendedSteps: 1,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["populationSize", "seed"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "genalg_crossover_mutation",
        title: "2. Crossover Split & Mutation Spark",
        purpose: "Recombine high-fitness parents and inject controlled bit-flip diversity.",
        objectiveIndex: 1,
        concepts: [gaConcepts[1]!],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "30fps Parent Crossover & Red Mutation Bit Stage",
        narrationScript:
          "Elite parents exchange gene segments through crossover, while rare mutations prevent the population from locking into weak local optima.",
        modelBinding: {
          modelId: "sim_genetic_algorithm",
          engineSource: "m82_simulation",
          initialParameters: { populationSize: 8, mutationRate: 0.15, crossoverRate: 0.9, seed: 42 },
          recommendedSteps: 2,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["mutationRate", "crossoverRate"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "genalg_convergence",
        title: "3. Fitness Convergence Curve (Gen 1→40)",
        purpose: "Visualize average and best fitness rising across successive generations.",
        objectiveIndex: 2,
        concepts: [gaConcepts[2]!],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "30fps Generational Fitness Convergence Plot",
        narrationScript:
          "After dozens of generations of selection pressure, the population fitness curve climbs sharply and stabilizes near the optimum.",
        modelBinding: {
          modelId: "sim_genetic_algorithm",
          engineSource: "m82_simulation",
          initialParameters: { populationSize: 12, mutationRate: 0.1, crossoverRate: 0.88, seed: 42 },
          recommendedSteps: 6,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["populationSize", "seed"],
        blocksAutoAdvance: false,
      },
    ];
    return {
      semanticContext,
      title: "Genetic Algorithm — Evolution & Convergence Lab",
      description: "Interactive 3-scene evolutionary optimization: population fitness, crossover/mutation, and multi-generation convergence.",
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 5b2. Binary Search — Sorted Array Halving & O(log n) Complexity
  if (/binary\s*search|tim\s*kiem\s*nhi\s*phan/.test(f)) {
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-bs-1",
        statement: "Verify the sorted-array precondition and halve the search interval [low, high] at each step.",
        targetConcepts: ["Sorted Precondition", "Midpoint mid = floor((low+high)/2)", "Half-Space Elimination"],
        masteryClaimAllowed: false,
        assessmentHint: "Check why comparing target against arr[mid] safely discards half of all remaining elements.",
      },
      {
        objectiveId: "obj-bs-2",
        statement: "Compare O(log2 n) Binary Search step growth against O(n) Linear Search.",
        targetConcepts: ["O(log n) Complexity", "Worst-Case Comparison Bound"],
        masteryClaimAllowed: false,
        assessmentHint: "For n = 1,000,000 sorted items, Binary Search needs at most 20 comparisons.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "bs_sorted_halving",
        title: "1. Sorted Array & Midpoint Split",
        purpose: "Check sorted order and inspect midpoint arr[mid] to discard half the array.",
        objectiveIndex: 0,
        concepts: ["Sorted Precondition", "Midpoint mid = floor((low+high)/2)"],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "Sorted Array [3, 8, 12, 17, 24, 31, 45, 58] with low/mid/high pointers",
        narrationScript:
          "Binary Search requires a sorted array. By checking the middle element first, every comparison eliminates half of the remaining search space immediately.",
        modelBinding: {
          modelId: "sim_data_structure_ops",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 7, heuristic: "manhattan" },
          recommendedSteps: 3,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX", "heuristic"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bs_mid_compare",
        title: "2. Narrowing [low..high] to Find Target",
        purpose: "Shift low = mid + 1 when arr[mid] < target until arr[mid] matches target.",
        objectiveIndex: 0,
        concepts: ["Half-Space Elimination", "Pointer Narrowing", "Target Lock"],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Active Subarray [24, 31, 45, 58] Locking Onto Target 31 at Index 5",
        narrationScript:
          "Because 17 is smaller than target 31, we discard the entire left half and move low to index 4. On the very next step, mid lands directly on 31.",
        modelBinding: {
          modelId: "sim_data_structure_ops",
          engineSource: "m82_simulation",
          initialParameters: { startX: 4, goalX: 5, heuristic: "manhattan" },
          recommendedSteps: 2,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX", "heuristic"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "bs_log_complexity",
        title: "3. Why O(log n) Crushes Linear O(n)",
        purpose: "Contrast logarithmic halving steps against linear scanning at scale.",
        objectiveIndex: 1,
        concepts: ["O(log n) Complexity", "Worst-Case Comparison Bound", "Linear vs Binary"],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "comparison_2d_3d",
        primaryVisualElement: "Binary Search O(log2 n) vs Linear Search O(n) Comparison",
        narrationScript:
          "Halving on every step gives O of log n time complexity. Even in one million sorted elements, Binary Search finishes in at most 20 comparisons.",
        modelBinding: {
          modelId: "sim_data_structure_ops",
          engineSource: "m82_simulation",
          initialParameters: { startX: 0, goalX: 5, heuristic: "manhattan" },
          recommendedSteps: 3,
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["startX", "goalX", "heuristic"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: `Binary Search — O(log n) Logarithmic Halving`,
      description: `Step-by-step Binary Search walkthrough on a sorted array with low/mid/high pointer narrowing and O(log n) vs O(n) comparison.`,
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 5c. Merge Sort & Comparison Sorting (real M8.4 sorting trace rendered in M8.9)
  if (/merge sort|sap xep tron|quicksort|quick sort|sap xep nhanh|bubble sort|sap xep noi bot|sorting algorithm/.test(f)) {
    const isQuick = /quick/.test(f);
    const isBubble = /bubble|noi bot/.test(f);
    const label = isQuick ? "QuickSort" : isBubble ? "Bubble Sort" : "Merge Sort";
    const objectives: M87LearningObjective[] = isQuick
      ? [
          {
            objectiveId: "obj-sort-1",
            statement: "Understand how QuickSort picks a pivot and partitions elements in place.",
            targetConcepts: ["Pivot Selection", "In-Place Partition"],
            masteryClaimAllowed: false,
            assessmentHint: "Verify that elements <= pivot move left and elements > pivot move right.",
          },
          {
            objectiveId: "obj-sort-2",
            statement: "Trace recursive partitioning and contrast O(n log n) average speed against O(n^2) worst case.",
            targetConcepts: ["Recursive Divide & Conquer", "O(n log n) Average", "O(n^2) Worst Case"],
            masteryClaimAllowed: false,
            assessmentHint: "Identify which pivot choice triggers worst-case O(n^2) partitioning.",
          },
        ]
      : isBubble
        ? [
            {
              objectiveId: "obj-sort-1",
              statement: "Understand how Bubble Sort compares adjacent pairs and swaps out-of-order neighbors.",
              targetConcepts: ["Adjacent Comparison", "Swap"],
              masteryClaimAllowed: false,
              assessmentHint: "Trace one full pass over an unsorted array and count adjacent swaps.",
            },
            {
              objectiveId: "obj-sort-2",
              statement: "Verify how each pass grows the sorted suffix and why worst-case complexity is O(n^2).",
              targetConcepts: ["Pass Invariant", "Sorted Suffix", "O(n^2) Time", "Stable In-Place"],
              masteryClaimAllowed: false,
              assessmentHint: "Explain why Bubble Sort preserves stability yet scales quadratically.",
            },
          ]
        : [
            {
              objectiveId: "obj-sort-1",
              statement: `Understand how ${label} splits an unsorted array into smaller subproblems.`,
              targetConcepts: ["Divide and Conquer", "Subarray Split"],
              masteryClaimAllowed: false,
              assessmentHint: "Identify the midpoint splitting an 8-element array into two halves.",
            },
            {
              objectiveId: "obj-sort-2",
              statement: "Trace real element comparisons and stable merging into guaranteed sorted order.",
              targetConcepts: ["Linear Merge", "O(n log n) Scaling", "Sorted Invariant"],
              masteryClaimAllowed: false,
              assessmentHint: "Count comparisons needed to merge two sorted halves of length 4.",
            },
          ];
    const scenes: PlannedSceneBlueprint[] = isQuick
      ? [
          {
            sceneKey: "qs_pivot_partition",
            title: "1. QuickSort — Choose Pivot & Partition",
            purpose: "Pick a pivot and move smaller elements left, larger elements right in place.",
            objectiveIndex: 0,
            concepts: ["Pivot Selection", "In-Place Partition"],
            executionPolicy: "fixed_duration",
            durationSec: 6,
            layout: "step_by_step_algorithm",
            primaryVisualElement: "Unsorted Array with Active Pivot Partition Beam",
            narrationScript:
              "QuickSort picks one pivot element and partitions the array in place: everything smaller moves left, everything larger moves right.",
            modelBinding: {
              modelId: "sim_data_structure_ops",
              engineSource: "m82_simulation",
              initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
              isExplanatoryIllustrationOnly: false,
            },
            interactiveParameterIds: ["heuristic"],
            blocksAutoAdvance: false,
          },
          {
            sceneKey: "qs_recursive_sort",
            title: "2. Recursive Partition on Both Sides",
            purpose: "Recursively partition left and right subarrays until every pivot locks in place.",
            objectiveIndex: 1,
            concepts: ["Recursive Divide & Conquer", "In-Place Swaps"],
            executionPolicy: "algorithm_driven",
            durationSec: 6,
            layout: "step_by_step_algorithm",
            primaryVisualElement: "Live QuickSort Swaps & Locked Pivot Positions",
            narrationScript:
              "Once partitioned, the pivot is already in its final sorted slot! QuickSort repeats the exact same partition recursively on the left and right sides.",
            modelBinding: {
              modelId: "sim_data_structure_ops",
              engineSource: "m82_simulation",
              initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
              recommendedSteps: 4,
              isExplanatoryIllustrationOnly: false,
            },
            interactiveParameterIds: ["heuristic"],
            blocksAutoAdvance: false,
          },
          {
            sceneKey: "qs_complexity_tradeoff",
            title: "3. Fast O(n log n) Average vs O(n^2) Pivot Trap",
            purpose: "Contrast cache-friendly O(n log n) speed against the O(n^2) bad-pivot trap.",
            objectiveIndex: 1,
            concepts: ["O(n log n) Average", "O(n^2) Worst Case"],
            executionPolicy: "user_controlled",
            durationSec: 6,
            layout: "comparison_2d_3d",
            primaryVisualElement: "Sorted Array & QuickSort Complexity Tradeoff",
            narrationScript:
              "In practice QuickSort averages O(n log n) with tiny memory overhead, but choosing a bad pivot on sorted data drops it to O(n squared) — and it is not stable.",
            modelBinding: {
              modelId: "sim_data_structure_ops",
              engineSource: "m82_simulation",
              initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
              recommendedSteps: 8,
              isExplanatoryIllustrationOnly: false,
            },
            interactiveParameterIds: ["startX", "goalX", "heuristic"],
            blocksAutoAdvance: true,
          },
        ]
      : isBubble
        ? [
            {
              sceneKey: "bsort_adjacent_swap",
              title: "1. Bubble Sort — Compare Adjacent Pairs",
              purpose: "Scan neighbors left to right and swap whenever left > right.",
              objectiveIndex: 0,
              concepts: ["Adjacent Comparison", "Swap"],
              executionPolicy: "fixed_duration",
              durationSec: 6,
              layout: "step_by_step_algorithm",
              primaryVisualElement: "Adjacent Pair Swap Animation",
              narrationScript:
                "Bubble Sort walks through adjacent pairs one by one and swaps them whenever the left number is bigger than the right.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["heuristic"],
              blocksAutoAdvance: false,
            },
            {
              sceneKey: "bsort_pass_bubble",
              title: "2. Largest Value Bubbles to the Right",
              purpose: "Each full pass locks the next largest element into its final right-end slot.",
              objectiveIndex: 1,
              concepts: ["Pass Invariant", "Sorted Suffix"],
              executionPolicy: "algorithm_driven",
              durationSec: 6,
              layout: "step_by_step_algorithm",
              primaryVisualElement: "Bubble Pass Growing Sorted Suffix",
              narrationScript:
                "After every full pass, the largest remaining number floats all the way to the right end like a bubble rising to the surface.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                recommendedSteps: 4,
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["heuristic"],
              blocksAutoAdvance: false,
            },
            {
              sceneKey: "bsort_complexity",
              title: "3. Simple & Stable — But O(n^2) Slow at Scale",
              purpose: "Understand why Bubble Sort is great for teaching yet O(n^2) on large arrays.",
              objectiveIndex: 1,
              concepts: ["O(n^2) Time", "Stable In-Place"],
              executionPolicy: "user_controlled",
              durationSec: 6,
              layout: "comparison_2d_3d",
              primaryVisualElement: "Sorted Array & O(n^2) Tradeoff",
              narrationScript:
                "Bubble Sort is stable and uses O(1) extra memory, but nested passes cost O(n squared) time — making it slow for large datasets.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                recommendedSteps: 8,
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["startX", "goalX", "heuristic"],
              blocksAutoAdvance: true,
            },
          ]
        : [
            {
              sceneKey: "ms_divide_halves",
              title: `1. ${label} — Divide into Subarrays`,
              purpose: "Split the unsorted 8-element array recursively down to single-element base cases.",
              objectiveIndex: 0,
              concepts: ["Divide and Conquer", "Subarray Split"],
              executionPolicy: "fixed_duration",
              durationSec: 6,
              layout: "step_by_step_algorithm",
              primaryVisualElement: "Unsorted Array Bars & Recursive Midpoint Split",
              narrationScript:
                "Merge Sort starts by dividing an unsorted array cleanly in half again and again until every subarray holds a single sorted element.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["heuristic"],
              blocksAutoAdvance: false,
            },
            {
              sceneKey: "ms_sort_subarrays",
              title: "2. Merging Sorted Halves Step by Step",
              purpose: "Compare front elements of left and right halves to merge them in O(n) time.",
              objectiveIndex: 1,
              concepts: ["Linear Merge"],
              executionPolicy: "algorithm_driven",
              durationSec: 6,
              layout: "step_by_step_algorithm",
              primaryVisualElement: "Live Array Comparison Trace & Active Merge Window",
              narrationScript:
                "During the merge phase, two pointers compare the smallest remaining elements from the left and right halves, placing the smaller value into the merged output.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                recommendedSteps: 4,
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["heuristic"],
              blocksAutoAdvance: false,
            },
            {
              sceneKey: "ms_merge_verify",
              title: "3. Guaranteed O(n log n) & Verified Order",
              purpose: "Complete the top-level merge and verify monotonic order across all elements.",
              objectiveIndex: 1,
              concepts: ["O(n log n) Scaling", "Sorted Invariant"],
              executionPolicy: "user_controlled",
              durationSec: 6,
              layout: "comparison_2d_3d",
              primaryVisualElement: "Verified Monotonic Sorted Array & Comparison Telemetry",
              narrationScript:
                "With log n recursion levels and O(n) work per level, Merge Sort guarantees O(n log n) worst-case performance and preserves stable element order.",
              modelBinding: {
                modelId: "sim_data_structure_ops",
                engineSource: "m82_simulation",
                initialParameters: { startX: 0, goalX: 6, heuristic: "manhattan" },
                recommendedSteps: 8,
                isExplanatoryIllustrationOnly: false,
              },
              interactiveParameterIds: ["startX", "goalX", "heuristic"],
              blocksAutoAdvance: true,
            },
          ];
    return {
      semanticContext,
      title: `${label} — Divide & Conquer O(n log n) Execution`,
      description: `Step-by-step ${label} walkthrough with real M8.4 comparison trace, subarray merging, and sorted-order verification.`,
      domain: "algorithms",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 5d. Calculus — Derivatives & Integrals (real M8.4 mathEngine curve, tangent & Simpson integral)
  if (/calculus|derivative|integral|dao ham|tich phan|giai tich/.test(f)) {
    const objectives: M87LearningObjective[] = [
      {
        objectiveId: "obj-calc-1",
        statement: "Interpret the derivative f'(x0) as the limit of secant slopes as Δx approaches 0.",
        targetConcepts: ["Secant Slope", "Limit Δx -> 0", "Derivative f'(x)"],
        masteryClaimAllowed: false,
        assessmentHint: "Compare the secant slope over Δx = 1.2 against the exact tangent slope f'(x0) = 2x0.",
      },
      {
        objectiveId: "obj-calc-2",
        statement: "Connect the moving tangent line slope f'(x) with definite area accumulation via Simpson's Rule.",
        targetConcepts: ["Tangent Line", "Definite Integral", "Fundamental Theorem of Calculus"],
        masteryClaimAllowed: false,
        assessmentHint: "Verify that ∫_0^3 x^2 dx equals 9.0000 via composite Simpson quadrature.",
      },
    ];
    const scenes: PlannedSceneBlueprint[] = [
      {
        sceneKey: "calc_secant_limit",
        title: "1. Function Curve & Secant Line Δx -> 0",
        purpose: "Measure average rate of change (f(x0+Δx) - f(x0)) / Δx along f(x) = x^2.",
        objectiveIndex: 0,
        concepts: ["Secant Slope", "Limit Δx -> 0"],
        executionPolicy: "fixed_duration",
        durationSec: 6,
        layout: "split_screen_explanation",
        primaryVisualElement: "f(x) = x^2 Curve with Secant Chord Shrinking Δx -> 0",
        narrationScript:
          "Start with the parabola f of x equals x squared. A secant line connects two points separated by delta x to measure the average rate of change.",
        modelBinding: {
          modelId: "alg_gradient_descent",
          engineSource: "m84_algorithm",
          initialParameters: { a: 1, b: 0, startX: -1.5, learningRate: 0.2, iterations: 10 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["a", "startX", "learningRate"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "calc_tangent_slope",
        title: "2. Instantaneous Derivative f'(x0) = 2x0",
        purpose: "As Δx approaches 0, the secant converges to the tangent line with exact slope f'(x0).",
        objectiveIndex: 0,
        concepts: ["Derivative f'(x)", "Tangent Line"],
        executionPolicy: "simulation_driven",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Exact Tangent Line at x0 with Central-Difference Derivative Readout",
        narrationScript:
          "As delta x shrinks toward zero, the secant rotates smoothly into the tangent line. At x equals 1.5, the exact instantaneous slope f prime equals 3.00.",
        modelBinding: {
          modelId: "alg_gradient_descent",
          engineSource: "m84_algorithm",
          initialParameters: { a: 1, b: 0, startX: 1.5, learningRate: 0.2, iterations: 12 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["a", "b", "startX"],
        blocksAutoAdvance: false,
      },
      {
        sceneKey: "calc_simpson_integral",
        title: "3. Definite Integral & Area Under Curve",
        purpose: "Accumulate exact area ∫_0^3 x^2 dx = 9.00 using composite Simpson quadrature.",
        objectiveIndex: 1,
        concepts: ["Definite Integral", "Fundamental Theorem of Calculus"],
        executionPolicy: "user_controlled",
        durationSec: 6,
        layout: "simulation_with_parameter_panel",
        primaryVisualElement: "Shaded Riemann/Simpson Area Partitions under f(x) = x^2 on [0, 3]",
        narrationScript:
          "Summing thin vertical slices under f of x from 0 to 3 yields the definite integral. By composite Simpson quadrature and the Fundamental Theorem, the exact area equals 9.00.",
        modelBinding: {
          modelId: "alg_gradient_descent",
          engineSource: "m84_algorithm",
          initialParameters: { a: 1, b: 0, startX: 2, learningRate: 0.2, iterations: 15 },
          isExplanatoryIllustrationOnly: false,
        },
        interactiveParameterIds: ["a", "b", "learningRate", "iterations"],
        blocksAutoAdvance: true,
      },
    ];
    return {
      semanticContext,
      title: "Calculus — Derivatives, Tangent Slope & Definite Integrals",
      description: "Real M8.4 mathematical visualization connecting secant limits, central-difference derivatives, tangent lines, and Simpson integration on f(x) = x^2.",
      domain: "mathematics",
      templateId,
      learningObjectives: objectives,
      scenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 6. General Science / Math / Algorithm Dynamic Fallback (uses M8.5 science detector or M8.4 gradient descent)
  const detectedScience = detectScienceExperimentForTopic(topic);
  // Unmatched topics must NEVER inherit the physics projectile default: use their classified domain and a
  // domain-appropriate M8.2 simulation instead.
  const nonScienceDomain = detectedScience.matched ? null : classifyNonScienceTopicDomain(f);
  const genericDomain = detectedScience.matched ? detectedScience.domain : nonScienceDomain ?? "science";
  const modelId = detectedScience.matched
    ? detectedScience.modelId
    : (UNMATCHED_TOPIC_SIMULATION_BY_DOMAIN[nonScienceDomain ?? ""] ?? "sim_system_dynamics");
  const engineSource: M87SceneModelBinding["engineSource"] = detectedScience.matched ? "m85_science" : "m82_simulation";

  if (/photosynthesis|quang\s*hop/.test(f)) {
    const photoConcepts = ["Light Reaction (H2O -> ATP + O2)", "Calvin Cycle (CO2 -> Glucose)", "Balanced Equation 6CO2 + 6H2O -> C6H12O6 + 6O2"];
    return {
      semanticContext,
      title: `${topic} — Light Reaction & Calvin Cycle`,
      description: `Interactive 3-scene biology experience covering chloroplast light capture, Calvin cycle CO2 fixation, and the balanced photosynthesis equation.`,
      domain: "biology",
      templateId,
      learningObjectives: [
        { objectiveId: "obj-photo-1", statement: "Explain how chlorophyll uses sunlight to split H2O into ATP and O2.", targetConcepts: [photoConcepts[0]!], masteryClaimAllowed: false, assessmentHint: "Track photon input and oxygen release." },
        { objectiveId: "obj-photo-2", statement: "Describe how the Calvin Cycle converts CO2 + ATP into Glucose.", targetConcepts: [photoConcepts[1]!], masteryClaimAllowed: false, assessmentHint: "Trace carbon fixation in the stroma." },
        { objectiveId: "obj-photo-3", statement: "Verify stoichiometry in 6CO2 + 6H2O -> C6H12O6 + 6O2.", targetConcepts: [photoConcepts[2]!], masteryClaimAllowed: false, assessmentHint: "Balance 6 C, 12 H, and 18 O atoms." },
      ],
      scenes: [
        {
          sceneKey: "photo_light_capture",
          title: "1. Light Reaction in Chloroplasts",
          purpose: "Capture sunlight photons to split H2O into ATP and release O2.",
          objectiveIndex: 0,
          concepts: [photoConcepts[0]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps Chloroplast Light Reaction Animation",
          narrationScript: "Chlorophyll absorbs sunlight photons to split water molecules, generating ATP and releasing oxygen gas.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "photo_calvin_cycle",
          title: "2. Calvin Cycle Carbon Fixation",
          purpose: "Use ATP and NADPH to assemble CO2 into glucose (C6H12O6).",
          objectiveIndex: 1,
          concepts: [photoConcepts[1]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps Rotating Calvin Cycle Animation",
          narrationScript: "The Calvin Cycle uses ATP energy to fix atmospheric CO2 into energy-rich glucose molecules.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "photo_equation_summary",
          title: "3. Balanced Photosynthesis Equation",
          purpose: "Summarize 6CO2 + 6H2O + Light -> C6H12O6 + 6O2.",
          objectiveIndex: 2,
          concepts: [photoConcepts[2]!],
          executionPolicy: "user_controlled",
          durationSec: 6,
          layout: "simulation_with_parameter_panel",
          primaryVisualElement: "Balanced 6CO2 + 6H2O -> C6H12O6 + 6O2 Summary Stage",
          narrationScript: "Six CO2 and six H2O molecules under sunlight yield one glucose molecule and six O2 molecules.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
      ],
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  if (/newton|co\s*hoc\s*newton|dinh\s*luat\s*newton/.test(f)) {
    const newtonConcepts = ["First Law (Inertia, ΣF=0)", "Second Law (F = m·a)", "Third Law (Action-Reaction)"];
    return {
      semanticContext,
      title: `${topic} — Three Laws of Motion`,
      description: `Interactive 3-scene physics experience covering inertia, F = m·a acceleration vs mass, and action-reaction rocket propulsion.`,
      domain: "physics",
      templateId,
      learningObjectives: [
        { objectiveId: "obj-newton-1", statement: "Explain constant-velocity motion under zero net force (inertia).", targetConcepts: [newtonConcepts[0]!], masteryClaimAllowed: false, assessmentHint: "Observe frictionless satellite motion." },
        { objectiveId: "obj-newton-2", statement: "Calculate acceleration a = F/m for 2 kg vs 8 kg masses under 20 N.", targetConcepts: [newtonConcepts[1]!], masteryClaimAllowed: false, assessmentHint: "Compare 10 m/s^2 vs 2.5 m/s^2." },
        { objectiveId: "obj-newton-3", statement: "Connect rocket exhaust thrust (-F) to upward reaction force (+F).", targetConcepts: [newtonConcepts[2]!], masteryClaimAllowed: false, assessmentHint: "Identify equal and opposite force pairs." },
      ],
      scenes: [
        {
          sceneKey: "newton_first_law",
          title: "1. First Law: Inertia in Deep Space",
          purpose: "Show constant velocity v = 7.8 km/s when net force is zero.",
          objectiveIndex: 0,
          concepts: [newtonConcepts[0]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps Frictionless Satellite Inertia Stage",
          narrationScript: "With zero friction and zero net force, an object in motion keeps moving at constant velocity forever.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "newton_second_law",
          title: "2. Second Law: F = m · a Race",
          purpose: "Compare 2 kg (10 m/s^2) vs 8 kg (2.5 m/s^2) under equal 20 N force.",
          objectiveIndex: 1,
          concepts: [newtonConcepts[1]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps F=ma Mass Acceleration Race",
          narrationScript: "Under the same 20 N force, a 2 kg mass accelerates 4 times faster than an 8 kg mass.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "newton_third_law",
          title: "3. Third Law: Rocket Action-Reaction",
          purpose: "Demonstrate downward exhaust force (-F) generating upward thrust (+F).",
          objectiveIndex: 2,
          concepts: [newtonConcepts[2]!],
          executionPolicy: "user_controlled",
          durationSec: 6,
          layout: "simulation_with_parameter_panel",
          primaryVisualElement: "30fps Rocket Action-Reaction Launch Stage",
          narrationScript: "As a rocket expels hot exhaust downward, an equal and opposite reaction force propels it upward into orbit.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
      ],
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  if (
    !findCuratedStemSpec(topic) &&
    /atomic\s*structure|bohr|acid[- ]?base|\bph\s*(?:scale|=|level)|thang\s*ph|cấu trúc nguyên tử|nguyên tử bohr/i.test(topic)
  ) {
    const chemConcepts = ["Bohr Atomic Shells (Carbon Z=6)", "Logarithmic pH Scale", "Balanced Reaction 2H2 + O2 -> 2H2O"];
    return {
      semanticContext,
      title: `${topic} — Atomic Structure & pH Lab`,
      description: `Interactive 3-scene chemistry experience covering Bohr shells, logarithmic pH 0..14, and 2H2 + O2 -> 2H2O conservation.`,
      domain: "chemistry",
      templateId,
      learningObjectives: [
        { objectiveId: "obj-chem-1", statement: "Visualize Carbon K/L electron shells (2e-, 4e-).", targetConcepts: [chemConcepts[0]!], masteryClaimAllowed: false, assessmentHint: "Count inner K and outer L valence electrons." },
        { objectiveId: "obj-chem-2", statement: "Understand 10x [H+] scaling per unit on the pH 0..14 scale.", targetConcepts: [chemConcepts[1]!], masteryClaimAllowed: false, assessmentHint: "Compare pH=2 vs pH=4 acidity." },
        { objectiveId: "obj-chem-3", statement: "Verify mass conservation in 2H2 + O2 -> 2H2O.", targetConcepts: [chemConcepts[2]!], masteryClaimAllowed: false, assessmentHint: "Count 4 H and 2 O atoms before and after." },
      ],
      scenes: [
        {
          sceneKey: "chem_bohr_atom",
          title: "1. Bohr Atomic Model (Carbon Z=6)",
          purpose: "Show 6p+ nucleus with 2 K-shell and 4 L-shell valence electrons.",
          objectiveIndex: 0,
          concepts: [chemConcepts[0]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps Bohr Atomic Orbital Animation",
          narrationScript: "Carbon has 6 protons, 2 inner K-shell electrons, and 4 valence electrons ready to form covalent bonds.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "chem_ph_scale",
          title: "2. Logarithmic pH Scale (0..14)",
          purpose: "Demonstrate 10x change in [H+] per 1-unit shift in pH.",
          objectiveIndex: 1,
          concepts: [chemConcepts[1]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "Interactive pH 0..14 Logarithmic Indicator Bar",
          narrationScript: "Because pH = -log10[H+], every 1-unit decrease makes a solution 10 times more acidic.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "chem_water_reaction",
          title: "3. Balanced Reaction: 2H2 + O2 -> 2H2O",
          purpose: "Show atom conservation forming two water molecules.",
          objectiveIndex: 2,
          concepts: [chemConcepts[2]!],
          executionPolicy: "user_controlled",
          durationSec: 6,
          layout: "simulation_with_parameter_panel",
          primaryVisualElement: "Balanced 2H2 + O2 -> 2H2O Molecular Collision Stage",
          narrationScript: "Four hydrogen atoms and two oxygen atoms recombine into exactly two H2O molecules with mass conserved.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
      ],
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  if (!findCuratedStemSpec(topic) && isChemistryOrbitalTopic(f)) {
    const orbitalConcepts = [
      "Atomic Orbitals (s & p Electron Probability Clouds)",
      "Molecular Orbital Bonding (σ, π) vs Antibonding (σ*, π*)",
      "Orbital Hybridization (sp, sp², sp³) & Molecular Geometry",
    ];
    return {
      semanticContext,
      title: `${topic} — Molecular & Atomic Orbitals Lab`,
      description: `Interactive 3-scene chemistry experience covering s/p atomic orbitals, LCAO bonding (σ, π) vs antibonding (σ*, π*) molecular orbitals, and sp/sp²/sp³ hybridization.`,
      domain: "chemistry",
      templateId,
      learningObjectives: [
        { objectiveId: "obj-chem-orb-1", statement: "Visualize spherical s orbitals and dumbbell-shaped p atomic orbitals as 3D electron probability clouds.", targetConcepts: [orbitalConcepts[0]!], masteryClaimAllowed: false, assessmentHint: "Compare 1s spherical symmetry with 2p nodal plane." },
        { objectiveId: "obj-chem-orb-2", statement: "Explain how constructive and destructive LCAO overlap produces bonding (σ, π) and antibonding (σ*, π*) molecular orbitals.", targetConcepts: [orbitalConcepts[1]!], masteryClaimAllowed: false, assessmentHint: "Compute bond order = (bonding − antibonding) / 2." },
        { objectiveId: "obj-chem-orb-3", statement: "Relate sp, sp², and sp³ orbital hybridization to linear, trigonal planar, and tetrahedral molecular geometries.", targetConcepts: [orbitalConcepts[2]!], masteryClaimAllowed: false, assessmentHint: "Match CH4 (sp³, 109.5°) and C2H4 (sp², 120°)." },
      ],
      scenes: [
        {
          sceneKey: "chem_atomic_orbitals",
          title: "1. Atomic Orbitals (s & p Electron Clouds)",
          purpose: "Show quantum electron probability densities for spherical s and dumbbell-shaped p atomic orbitals.",
          objectiveIndex: 0,
          concepts: [orbitalConcepts[0]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "3D s/p Atomic Orbital Probability Cloud Diagram",
          narrationScript: "Electrons do not trace flat rings; they occupy 3D quantum atomic orbitals — spherical s orbitals and dumbbell-shaped p orbitals.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "chem_molecular_bonding",
          title: "2. Bonding (σ, π) vs Antibonding (σ*, π*) Orbitals",
          purpose: "Demonstrate constructive LCAO overlap forming lower-energy bonding orbitals and destructive overlap forming antibonding nodes.",
          objectiveIndex: 1,
          concepts: [orbitalConcepts[1]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "Molecular Orbital Energy Level & σ/π Overlap Diagram",
          narrationScript: "When atomic orbitals overlap in phase, electron density builds between nuclei to form stable σ and π bonding molecular orbitals; out-of-phase overlap creates higher-energy σ* and π* antibonding orbitals.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "chem_orbital_hybridization",
          title: "3. Orbital Hybridization (sp, sp², sp³)",
          purpose: "Connect s/p orbital mixing to real molecular geometries such as tetrahedral CH4 (109.5°).",
          objectiveIndex: 2,
          concepts: [orbitalConcepts[2]!],
          executionPolicy: "user_controlled",
          durationSec: 6,
          layout: "simulation_with_parameter_panel",
          primaryVisualElement: "sp / sp² / sp³ Hybrid Orbital Geometry Visualizer",
          narrationScript: "Mixing s and p atomic orbitals yields sp, sp², and sp³ hybrid orbitals that explain why methane forms a 109.5-degree tetrahedron.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
      ],
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  if (!findCuratedStemSpec(topic) && semanticContext.primaryDomain !== "chemistry" && isAstronomyOrbitalTopic(f)) {
    const astroConcepts = ["Orbital Speed v = sqrt(GM/r)", "Kepler's Second Law", "Escape Velocity v_esc = sqrt(2GM/R)"];
    return {
      semanticContext,
      title: `${topic} — Solar System & Kepler Lab`,
      description: `Interactive 3-scene astronomy experience covering planetary orbital velocities, Kepler II equal areas, and escape velocity.`,
      domain: "astronomy",
      templateId,
      learningObjectives: [
        { objectiveId: "obj-astro-1", statement: "Explain why inner planets orbit faster than outer planets.", targetConcepts: [astroConcepts[0]!], masteryClaimAllowed: false, assessmentHint: "Compare Mercury vs Mars orbital speed." },
        { objectiveId: "obj-astro-2", statement: "Visualize Kepler's Second Law perihelion speedup.", targetConcepts: [astroConcepts[1]!], masteryClaimAllowed: false, assessmentHint: "Observe speed near Sun vs aphelion." },
        { objectiveId: "obj-astro-3", statement: "Compare escape velocities across Moon, Mars, Earth, and Jupiter.", targetConcepts: [astroConcepts[2]!], masteryClaimAllowed: false, assessmentHint: "Contrast Earth 11.2 km/s with Jupiter 59.5 km/s." },
      ],
      scenes: [
        {
          sceneKey: "astro_solar_orbits",
          title: "1. Inner Solar System Orbits",
          purpose: "Show Mercury, Venus, Earth, and Mars orbiting at v = sqrt(GM/r).",
          objectiveIndex: 0,
          concepts: [astroConcepts[0]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "30fps Inner Solar System Orbital Animation",
          narrationScript: "Closer planets experience stronger gravity and orbit faster — Mercury completes a year in 88 days.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "astro_kepler_second",
          title: "2. Kepler's Second Law (Elliptical Orbit)",
          purpose: "Demonstrate faster motion at perihelion sweeping equal areas in equal time.",
          objectiveIndex: 1,
          concepts: [astroConcepts[1]!],
          executionPolicy: "fixed_duration",
          durationSec: 6,
          layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
          primaryVisualElement: "Kepler II Elliptical Orbit Visualization",
          narrationScript: "Planets follow elliptical orbits, accelerating near perihelion so equal areas are swept in equal time.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
        {
          sceneKey: "astro_escape_velocity",
          title: "3. Planetary Escape Velocity Comparison",
          purpose: "Compare escape speeds from Moon 2.4 km/s up to Jupiter 59.5 km/s.",
          objectiveIndex: 2,
          concepts: [astroConcepts[2]!],
          executionPolicy: "user_controlled",
          durationSec: 6,
          layout: "simulation_with_parameter_panel",
          primaryVisualElement: "Planetary Escape Velocity Comparison Chart",
          narrationScript: "Escaping Earth requires 11.2 km/s, while escaping massive Jupiter requires 59.5 km/s.",
          modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
          interactiveParameterIds: [],
          blocksAutoAdvance: false,
        },
      ],
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  // 6b. Data-driven Curated STEM Knowledge Registry (covers all 34 Wave 48-49 topics with 3 verified scenes)
  const curatedStem = findCuratedStemSpec(topic);
  if (curatedStem) {
    const curatedModelId =
      detectedScience.matched
        ? detectedScience.modelId
        : (UNMATCHED_TOPIC_SIMULATION_BY_DOMAIN[curatedStem.domain] ?? "sim_system_dynamics");
    const curatedEngineSource: M87SceneModelBinding["engineSource"] = detectedScience.matched
      ? "m85_science"
      : "m82_simulation";
    const curatedTemplateId =
      curatedStem.domain === "algorithms" || curatedStem.domain === "cryptography"
        ? "algorithm_explanation"
        : curatedStem.domain === "mathematics"
          ? "mathematics_lesson"
          : curatedStem.domain === "ai"
            ? "computer_science_lesson"
            : curatedStem.domain === "biology"
              ? "biology_lesson"
              : curatedStem.domain === "chemistry"
                ? "chemistry_demonstration"
                : curatedStem.domain === "astronomy"
                  ? "spatial_3d_exploration"
                  : "physics_experiment";
    const curatedObjectives: M87LearningObjective[] = curatedStem.scenes.map((sc, idx) => ({
      objectiveId: `obj-${curatedStem.id}-${idx + 1}`,
      statement: sc.purpose,
      targetConcepts: [...sc.cards],
      masteryClaimAllowed: false,
      assessmentHint: sc.cards[0],
    }));
    const curatedScenes: PlannedSceneBlueprint[] = curatedStem.scenes.map((sc, idx) => ({
      sceneKey: `curated_stem_${curatedStem.id}_${idx}`,
      title: sc.title,
      purpose: sc.purpose,
      objectiveIndex: idx,
      concepts: [...sc.cards],
      executionPolicy: idx === 2 ? "user_controlled" : idx === 1 ? "simulation_driven" : "fixed_duration",
      durationSec: 6,
      layout: M87_TEMPLATE_REGISTRY[curatedTemplateId].defaultLayout,
      primaryVisualElement: `${sc.title} (${curatedStem.keyFormula})`,
      narrationScript: sc.script,
      modelBinding: {
        modelId: curatedModelId,
        engineSource: curatedEngineSource,
        initialParameters: {},
        isExplanatoryIllustrationOnly: !detectedScience.matched,
      },
      interactiveParameterIds: [],
      blocksAutoAdvance: idx === 2,
    }));
    return {
      semanticContext,
      title: `${topic} — ${curatedStem.scenes[0].title.replace(/^\d+\.\s*/, "")}`,
      description: `${curatedStem.scenes[0].purpose} ${curatedStem.keyFormula}`,
      domain: curatedStem.domain,
      templateId: curatedTemplateId,
      learningObjectives: curatedObjectives,
      scenes: curatedScenes,
      spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
    };
  }

  const concepts =
    semanticContext.knowledgeConcepts.length > 0
      ? semanticContext.knowledgeConcepts.slice(0, 4)
      : [topic, "Model Parameters", "Computed Dynamics"];

  const objectives: M87LearningObjective[] = [
    {
      objectiveId: "obj-gen-1",
      statement: `Understand the foundational mechanism and parameters governing ${topic}.`,
      targetConcepts: concepts.slice(0, 2),
      masteryClaimAllowed: false,
      assessmentHint: `Inspect how changing inputs affects the computed model outputs for ${topic}.`,
    },
    {
      objectiveId: "obj-gen-2",
      statement: `Explore real parameter sensitivity and validate outcomes for ${topic}.`,
      targetConcepts: concepts.slice(1),
      masteryClaimAllowed: false,
      assessmentHint: "Run at least two parameter configurations and compare outputs.",
    },
  ];

  const scenes: PlannedSceneBlueprint[] = [
    {
      sceneKey: "gen_concept_intro",
      title: `1. Core Concepts of ${topic}`,
      purpose: `Introduce ${topic} and bind it to computational model ${modelId}.`,
      objectiveIndex: 0,
      concepts: concepts.slice(0, 2),
      executionPolicy: "fixed_duration",
      durationSec: 6,
      layout: M87_TEMPLATE_REGISTRY[templateId].defaultLayout,
      primaryVisualElement: `Interactive Visualization for ${topic} (${modelId})`,
      narrationScript: `Welcome to the interactive lesson on ${topic}. We connect the core concepts directly to the live ${modelId} computational model so every visual reflects real math.`,
      modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
      interactiveParameterIds: [],
      blocksAutoAdvance: false,
    },
    {
      sceneKey: "gen_interactive_lab",
      title: `2. Live Parameter Exploration (${topic})`,
      purpose: "Allow learners to vary parameters and observe real recomputed results.",
      objectiveIndex: 1,
      concepts: concepts.slice(1),
      executionPolicy: "user_controlled",
      durationSec: 9,
      layout: "simulation_with_parameter_panel",
      primaryVisualElement: `Real-Time Parameter Panel & Live Plot (${modelId})`,
      narrationScript: `Adjust the model parameters now to test hypotheses about ${topic}. Every change validates against the model schema and updates the real computation immediately.`,
      modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
      interactiveParameterIds: [],
      blocksAutoAdvance: true,
    },
    {
      sceneKey: "gen_synthesis_applications",
      title: `3. Key Takeaway & Applications (${topic})`,
      purpose: `Synthesize the core intuition and real-world applications of ${topic}.`,
      objectiveIndex: 1,
      concepts: concepts.slice(0, 2),
      executionPolicy: "fixed_duration",
      durationSec: 6,
      layout: "split_screen_explanation",
      primaryVisualElement: `Concept Summary & Application Diagram (${topic})`,
      narrationScript: `Now connect the underlying mechanism of ${topic} back to real-world systems and verify how changing key assumptions shifts the outcome.`,
      modelBinding: { modelId, engineSource, initialParameters: {}, isExplanatoryIllustrationOnly: false },
      interactiveParameterIds: [],
      blocksAutoAdvance: false,
    },
  ];

  return {
    semanticContext,
    title: `${topic} — Multi-Modal Interactive Experience`,
    description: `Semantically planned interactive experience for ${topic} powered by ${modelId}.`,
    domain: genericDomain || semanticContext.primaryDomain || "science",
    templateId,
    learningObjectives: objectives,
    scenes,
    spatial3DPlan: { mode: m83Plan.recommendedMode, rationale: m83Rationale },
  };
}
