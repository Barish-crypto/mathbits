/**
 * M8.10 — Semantic Truth Extractor & Intelligent 17-Skill / M8 Engine Router
 *
 * - Consumes canonical M7.9/M7.10/M8.1 semantic understanding as the single source of truth.
 * - Normalizes both Vietnamese and English topics (including critical "Thuật toán Bitcoin" anti-neural guard).
 * - Inspects ALL 17 canonical Skills directly on disk (zero duplicate Skills, honest LOCAL_NODE_SPEC_ONLY status).
 * - Selects ONLY relevant Skills and M8 engines per topic with traceable rationale & parallel dependency groups.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildCanonicalSemanticContext } from "../m81/index.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import { planM83RenderMode } from "../m83/index.js";
import {
  classifyNonScienceTopicDomain,
  detectScienceExperimentForTopic,
  isAstronomyOrbitalTopic,
  isChemistryOrbitalTopic,
} from "../m85/index.js";
import type { M810RoutingStep, M810SemanticTruth } from "./types.js";

export const CANONICAL_17_SKILLS: ReadonlyArray<{ num: number; skillId: string; specialty: string }> = [
  { num: 1, skillId: "algorithm-video-creator", specialty: "Video production workflow orchestration" },
  { num: 2, skillId: "algorithm-researcher", specialty: "Algorithm & scientific knowledge research" },
  { num: 3, skillId: "algorithm-animator", specialty: "Algorithm state visualization & animation" },
  { num: 4, skillId: "mathematics-visualizer", specialty: "Mathematical visualization & equations" },
  { num: 5, skillId: "physics-simulator", specialty: "Physical modeling & numerical simulation" },
  { num: 6, skillId: "ai-visualization-engineer", specialty: "AI/ML & neural network visualization" },
  { num: 7, skillId: "3d-motion-designer", specialty: "3D spatial modeling & camera motion" },
  { num: 8, skillId: "educational-scriptwriter", specialty: "Educational script & narration structure" },
  { num: 9, skillId: "storyboard-architect", specialty: "Scene planning & visual storytelling" },
  { num: 10, skillId: "video-rendering-engineer", specialty: "FFmpeg rendering & media encoding" },
  { num: 11, skillId: "audio-narration-engineer", specialty: "TTS narration, mixing & subtitle sync" },
  { num: 12, skillId: "scientific-accuracy-fact-checker", specialty: "Scientific & mathematical verification" },
  { num: 13, skillId: "interactive-learning-experience-designer", specialty: "Interactive experiments, controls & assessments" },
  { num: 14, skillId: "educational-platform-architect", specialty: "Experience schemas, packaging & platform architecture" },
  { num: 15, skillId: "supreme-ai-orchestrator", specialty: "Overall multi-skill orchestration & quality gating" },
  { num: 16, skillId: "universal-debugger", specialty: "Evidence-based root-cause analysis & safe repair" },
  { num: 17, skillId: "universal-qa-engineer", specialty: "Independent QA validation & acceptance gating" },
];

function resolveSkillsDir(): string {
  // Module-relative first (server/src/m810 -> video/.cursor/skills) so the
  // result does not depend on the process working directory; env override
  // for hosts that keep skills elsewhere.
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    ...(process.env.VIDEO_SKILLS_DIR ? [path.resolve(process.env.VIDEO_SKILLS_DIR)] : []),
    path.resolve(moduleDir, "..", "..", "..", ".cursor", "skills"),
    path.resolve(process.cwd(), "..", ".cursor", "skills"),
    path.resolve(process.cwd(), ".cursor", "skills"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0]!;
}

export function inspectCanonical17SkillsOnDisk(): Array<{
  num: number;
  skillId: string;
  specialty: string;
  skillFileExists: boolean;
  executionMode: "LOCAL_NODE_SPEC_ONLY";
}> {
  const dir = resolveSkillsDir();
  return CANONICAL_17_SKILLS.map((s) => ({
    ...s,
    skillFileExists: fs.existsSync(path.join(dir, s.skillId, "SKILL.md")),
    executionMode: "LOCAL_NODE_SPEC_ONLY" as const,
  }));
}

function foldTopic(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

/**
 * Produces the single canonical M8.10 Semantic Truth object used by every downstream stage.
 * Prevents downstream modules from independently guessing the topic.
 */
export function buildM810SemanticTruth(rawTopic: string, language?: string): M810SemanticTruth {
  const originalTopic = String(rawTopic || "").trim();
  const f = foldTopic(originalTopic);
  const detectedLang =
    language ||
    (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(originalTopic) ? "vi" : "en");

  // 0. Curated Wave 48-49 STEM Registry topics — ground semantic truth directly to their
  // authentic concepts & domain BEFORE running general M8.1/M8.3 context planning so curated
  // topics skip wasted work and broad legacy patterns can never hijack them.
  const curatedSpec = findCuratedStemSpec(originalTopic);
  if (curatedSpec) {
    const concepts = curatedSpec.scenes.map((sc) => sc.purpose);
    return {
      originalTopic,
      normalizedTopic: originalTopic,
      language: detectedLang,
      domain: curatedSpec.domain,
      subdomain: curatedSpec.id,
      coreConcepts: [
        curatedSpec.keyFormula.replace(/^KEY:\s*/i, "").trim(),
        ...concepts,
      ],
      relatedConcepts: curatedSpec.statPills.map(([k, v]) => `${k}: ${v}`),
      conceptDependencies: [
        { from: concepts[0]!, to: concepts[1]! },
        { from: concepts[1]!, to: concepts[2]! },
      ],
      learningObjectives: curatedSpec.scenes.map((sc) => `${sc.title}: ${sc.purpose}`),
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: [`30fps Animated STEM Diagram (${curatedSpec.id}) & 3-Step Mechanism Stage`],
      excludedConcepts: curatedSpec.domain === "cryptography" ? ["neural networks", "dna helix"] : ["bitcoin", "projectile motion"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: `M7.9/M7.10 + M8.7 curated STEM registry (${curatedSpec.id})`,
    };
  }

  const m81Ctx = buildCanonicalSemanticContext(originalTopic);
  const m83Plan = planM83RenderMode(m81Ctx);

  // 1b. RSA Public Key Encryption (asymmetric cryptography — distinct from SHA-256 PoW)
  if (/\brsa\b|public\s*key|asymmetric\s*encrypt|ma\s*hoa\s*khoa\s*cong\s*khai|ma\s*hoa\s*rsa/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "RSA Public Key Encryption",
      language: detectedLang,
      domain: "cryptography",
      subdomain: "asymmetric_public_key_cryptography",
      coreConcepts: [
        "Prime Factorization & Modulus n = p·q",
        "Euler's Totient φ(n) = (p-1)(q-1)",
        "Public Key (e, n) & Private Key (d, n) where e·d ≡ 1 (mod φ(n))",
        "Modular Exponentiation c = m^e mod n & m = c^d mod n",
      ],
      relatedConcepts: ["Trapdoor One-Way Function", "HTTPS / TLS Security", "Digital Signatures", "2048-bit RSA"],
      conceptDependencies: [
        { from: "Prime Factorization & Modulus n = p·q", to: "Euler's Totient φ(n) = (p-1)(q-1)" },
        { from: "Euler's Totient φ(n) = (p-1)(q-1)", to: "Public Key (e, n) & Private Key (d, n) where e·d ≡ 1 (mod φ(n))" },
        { from: "Public Key (e, n) & Private Key (d, n) where e·d ≡ 1 (mod φ(n))", to: "Modular Exponentiation c = m^e mod n & m = c^d mod n" },
      ],
      learningObjectives: [
        "Explain why multiplying two large primes p·q = n is effortless while factoring n classically is intractable.",
        "Trace RSA key generation, public-key encryption c = m^e mod n, and private-key decryption m = c^d mod n.",
      ],
      relevantAlgorithms: ["sim_bitcoin_pow", "crypto_sha256"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Prime Factorization Trapdoor & Public/Private Modular Exponentiation Pipeline"],
      excludedConcepts: ["neural networks", "neurons", "gradient descent", "dna helix"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.1 canonical semantic context + RSA asymmetric cryptography ontology",
    };
  }

  // 1. Bitcoin / Proof of Work / SHA-256 (Vietnamese "Thuật toán Bitcoin" & English)
  if (/bitcoin|proof of work|sha-?256|dao bitcoin|thuat toan bitcoin/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Bitcoin Proof of Work",
      language: detectedLang,
      domain: "cryptography",
      subdomain: "proof_of_work_hashing",
      coreConcepts: ["SHA-256 Hash Function", "Block Header", "Nonce", "Difficulty Target", "Proof of Work Consensus"],
      relatedConcepts: ["Avalanche Effect", "Merkle Root", "Hash Verification", "Mining"],
      conceptDependencies: [
        { from: "Block Header", to: "SHA-256 Hash Function" },
        { from: "Nonce", to: "SHA-256 Hash Function" },
        { from: "SHA-256 Hash Function", to: "Difficulty Target" },
        { from: "Difficulty Target", to: "Proof of Work Consensus" },
      ],
      learningObjectives: [
        "Explain how SHA-256 maps block header + nonce deterministically into a 256-bit digest (one-way hashing, not encryption).",
        "Demonstrate how miners iterate the nonce until the double-SHA-256 hash falls below the difficulty target.",
        "Verify why finding a valid Proof of Work is computationally hard while verification is instantaneous.",
      ],
      relevantAlgorithms: ["sim_bitcoin_pow", "crypto_sha256"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Block Header -> Nonce -> SHA-256 Digest Pipeline", "Difficulty Target Comparison Bar"],
      excludedConcepts: ["neural networks", "neurons", "gradient descent", "backpropagation", "AI model training", "encryption/decryption"],
      recommendedMode: "2D_WITH_OPTIONAL_3D",
      confidence: 0.98,
      evidenceSource: "M7.9/M7.10 + M8.1 canonical semantic context + cryptographic ontology",
    };
  }

  // 2a. Neural Attention Transformer (before generic Neural Network so "Neural Attention Transformer" routes here)
  if (/transformer|self-?attention|scaled\s*dot-?product|attention\s*mechanism|co\s*che\s*chu\s*y/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Neural Attention Transformer",
      language: detectedLang,
      domain: "ai",
      subdomain: "transformer_self_attention",
      coreConcepts: [
        "Query, Key, Value (Q, K, V) Projections",
        "Scaled Dot-Product Attention softmax(QK^T / √d_k) V",
        "Multi-Head Self-Attention & Parallel Context",
        "Positional Encoding & Residual LayerNorm",
      ],
      relatedConcepts: ["Token Embeddings", "Causal Masking", "O(n^2) Context Mixing"],
      conceptDependencies: [
        { from: "Query, Key, Value (Q, K, V) Projections", to: "Scaled Dot-Product Attention softmax(QK^T / √d_k) V" },
        { from: "Scaled Dot-Product Attention softmax(QK^T / √d_k) V", to: "Multi-Head Self-Attention & Parallel Context" },
        { from: "Multi-Head Self-Attention & Parallel Context", to: "Positional Encoding & Residual LayerNorm" },
      ],
      learningObjectives: [
        "Explain how Query, Key, and Value projections compute token-to-token attention weights via softmax(QK^T / √d_k) V.",
        "Describe why √d_k scaling stabilizes gradients and how Multi-Head Attention captures parallel contextual relationships.",
      ],
      relevantAlgorithms: ["sim_neural_network_ff"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Token Q/K/V Attention Heatmap & Multi-Head Context Graph"],
      excludedConcepts: ["bitcoin", "sha-256", "blockchain mining", "dna helix"],
      recommendedMode: "3D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.1 canonical semantic context + Transformer attention ontology",
    };
  }

  // 2. Neural Networks / Forward Propagation
  if (/neural|backprop|perceptron|deep learning|mang no-?ron/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Neural Network Forward Propagation",
      language: detectedLang,
      domain: "ai",
      subdomain: "feedforward_neural_networks",
      coreConcepts: ["Input Layer", "Weights & Biases", "Weighted Sum", "Activation Function", "Forward Propagation", "Loss Function"],
      relatedConcepts: ["Sigmoid / ReLU", "Mean Squared Error", "Gradient Update"],
      conceptDependencies: [
        { from: "Input Layer", to: "Weighted Sum" },
        { from: "Weights & Biases", to: "Weighted Sum" },
        { from: "Weighted Sum", to: "Activation Function" },
        { from: "Activation Function", to: "Loss Function" },
      ],
      learningObjectives: [
        "Compute weighted sums z = w·x + b across connected neural layers.",
        "Observe how non-linear activation functions transform pre-activations into output predictions and MSE loss.",
      ],
      relevantAlgorithms: ["sim_neural_network_ff"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Layered Neural Computational Graph", "Weight/Activation Heatmap"],
      excludedConcepts: ["bitcoin", "sha-256", "blockchain mining", "dna helix"],
      recommendedMode: "3D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.1 canonical semantic context",
    };
  }

  // 3. Genetic Algorithm
  if (/genetic algorithm|thuat toan di truyen|evolutionary/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Genetic Algorithm",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "evolutionary_optimization",
      coreConcepts: ["Population", "Chromosome Encoding", "Fitness Function", "Selection", "Crossover", "Mutation"],
      relatedConcepts: ["Elitism", "Deterministic PRNG Seed", "Generational Convergence"],
      conceptDependencies: [
        { from: "Population", to: "Fitness Function" },
        { from: "Fitness Function", to: "Selection" },
        { from: "Selection", to: "Crossover" },
        { from: "Crossover", to: "Mutation" },
      ],
      learningObjectives: [
        "Understand how candidate chromosomes are scored by a fitness function under a deterministic seed.",
        "Explore how selection, crossover, and mutation evolve higher-fitness solutions across generations.",
      ],
      relevantAlgorithms: ["sim_genetic_algorithm", "opt_genetic_algorithm"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Chromosome Population Table", "Generational Fitness Progression Chart"],
      excludedConcepts: ["bitcoin", "sha-256", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.2 sim_genetic_algorithm ontology",
    };
  }

  // 4. A* Pathfinding
  if (/a\*|astar|pathfinding|duong di ngan nhat/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "A* Pathfinding",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "heuristic_graph_search",
      coreConcepts: ["Grid Graph", "Nodes & Edges", "Cost g(n)", "Heuristic h(n)", "Priority f(n)=g(n)+h(n)", "Open & Closed Sets"],
      relatedConcepts: ["Admissible Heuristic", "Obstacle Detour", "Optimal Path Reconstruction"],
      conceptDependencies: [
        { from: "Grid Graph", to: "Cost g(n)" },
        { from: "Cost g(n)", to: "Priority f(n)=g(n)+h(n)" },
        { from: "Heuristic h(n)", to: "Priority f(n)=g(n)+h(n)" },
        { from: "Priority f(n)=g(n)+h(n)", to: "Open & Closed Sets" },
      ],
      learningObjectives: [
        "Explain how f(n) = g(n) + h(n) guides A* expansion toward the goal efficiently.",
        "Observe how obstacle configurations alter explored nodes and the optimal reconstructed path.",
      ],
      relevantAlgorithms: ["sim_astar_pathfinding", "a_star"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["2D Grid Graph with Open/Closed Sets & Optimal Path"],
      excludedConcepts: ["bitcoin", "neural network", "dna"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.2/M8.4 A* ontology",
    };
  }

  // 4b. Merge Sort & Comparison Sorting Algorithms
  if (/merge sort|sap xep tron|quicksort|quick sort|bubble sort|sorting algorithm|sap xep/.test(f)) {
    const isQuick = /quick/.test(f);
    const isBubble = /bubble|noi bot/.test(f);
    const normTitle = isQuick ? "Quick Sort" : isBubble ? "Bubble Sort" : "Merge Sort";
    const algId = isQuick ? "quick_sort" : isBubble ? "bubble_sort" : "merge_sort";
    return {
      originalTopic,
      normalizedTopic: normTitle,
      language: detectedLang,
      domain: "algorithms",
      subdomain: "divide_and_conquer_sorting",
      coreConcepts: [
        "Divide and Conquer",
        "Subarray Partitioning",
        "Linear Merge Step",
        "Time Complexity O(n log n)",
        "Loop Invariant & Stability",
      ],
      relatedConcepts: ["Recursion Tree", "Auxiliary Space O(n)", "Comparison Count"],
      conceptDependencies: [
        { from: "Divide and Conquer", to: "Subarray Partitioning" },
        { from: "Subarray Partitioning", to: "Linear Merge Step" },
        { from: "Linear Merge Step", to: "Time Complexity O(n log n)" },
      ],
      learningObjectives: [
        `Trace how ${normTitle} divides an unsorted array into subproblems and merges them into sorted order.`,
        "Verify comparison counts, multiset preservation, and guaranteed O(n log n) scaling.",
      ],
      relevantAlgorithms: [algId],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Animated Array Bars with Divide Midpoint & Active Merge Range"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 sorting algorithm ontology",
    };
  }

  // 4c. Binary Search
  if (/binary search|tim kiem nhi phan|chia doi tim kiem/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Binary Search",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "logarithmic_sorted_search",
      coreConcepts: [
        "Sorted Array Precondition",
        "Low, Mid, and High Pointers",
        "Half-Interval Elimination",
        "Logarithmic Time Complexity O(log n)",
      ],
      relatedConcepts: ["Divide and Conquer", "Midpoint Formula", "Constant Space O(1)"],
      conceptDependencies: [
        { from: "Sorted Array Precondition", to: "Low, Mid, and High Pointers" },
        { from: "Low, Mid, and High Pointers", to: "Half-Interval Elimination" },
        { from: "Half-Interval Elimination", to: "Logarithmic Time Complexity O(log n)" },
      ],
      learningObjectives: [
        "Verify why Binary Search requires a sorted array to safely discard half the search space each step.",
        "Trace low, mid, and high pointer updates and confirm O(log n) worst-case comparisons.",
      ],
      relevantAlgorithms: ["binary_search"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Sorted Array Cells with Low/Mid/High Pointers & Eliminated Halves"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "projectile gravity", "chemistry"],
      recommendedMode: "2D",
      confidence: 0.98,
      evidenceSource: "M7.9/M7.10 + M8.4 binary search algorithm ontology",
    };
  }

  // 4d. Dijkstra Shortest Path
  if (/dijkstra/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Dijkstra Shortest Path",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "weighted_graph_shortest_path",
      coreConcepts: [
        "Weighted Graph & Non-Negative Edges (w >= 0)",
        "Min-Heap Priority Queue",
        "Greedy Vertex Finalization",
        "Edge Relaxation dist[v] = min(dist[v], dist[u] + w(u,v))",
        "Time Complexity O((V + E) log V)",
      ],
      relatedConcepts: ["Shortest Path Tree", "Bellman-Ford for Negative Weights", "A* Heuristic Generalization"],
      conceptDependencies: [
        { from: "Weighted Graph & Non-Negative Edges (w >= 0)", to: "Edge Relaxation dist[v] = min(dist[v], dist[u] + w(u,v))" },
        { from: "Min-Heap Priority Queue", to: "Time Complexity O((V + E) log V)" },
      ],
      learningObjectives: [
        "Trace Dijkstra's greedy relaxation using a min-heap priority queue on a weighted graph.",
        "Explain why non-negative edge weights are required for greedy optimality.",
      ],
      relevantAlgorithms: ["dijkstra"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Weighted Graph Nodes with Active Min-Heap Frontier & Shortest Path Tree"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 dijkstra graph algorithm ontology",
    };
  }

  // 4e. PageRank Algorithm
  if (/pagerank|page\s*rank|google\s*rank|xep hang trang/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "PageRank Algorithm",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "graph_eigenvector_centrality",
      coreConcepts: [
        "Directed Web Graph & Hyperlink Votes",
        "Random Surfer Markov Chain",
        "Damping Factor d = 0.85 & Teleportation",
        "Power Iteration Convergence PR(u) = (1-d)/N + d·Sum(PR(v)/L(v))",
      ],
      relatedConcepts: ["Stationary Distribution", "Stochastic Transition Matrix", "Perron-Frobenius Eigenvector"],
      conceptDependencies: [
        { from: "Directed Web Graph & Hyperlink Votes", to: "Random Surfer Markov Chain" },
        { from: "Damping Factor d = 0.85 & Teleportation", to: "Power Iteration Convergence PR(u) = (1-d)/N + d·Sum(PR(v)/L(v))" },
      ],
      learningObjectives: [
        "Explain how PageRank weights incoming links by the authority and out-degree L(v) of the linking page.",
        "Trace how damping factor d = 0.85 prevents spider traps and guarantees Markov chain convergence.",
      ],
      relevantAlgorithms: ["pagerank"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Directed Web Graph with Weighted Authority Nodes & Power Iteration Rank Bars"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 graph centrality PageRank ontology",
    };
  }

  // 4f. Database Indexing & B-Tree / B+ Tree
  if (/database\s*index|b\+?\s*-?\s*tree|chi\s*muc\s*co\s*so\s*du\s*lieu/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Database Indexing",
      language: detectedLang,
      domain: "algorithms",
      subdomain: "database_indexing_btree",
      coreConcepts: [
        "B-Tree / B+ Tree Balanced Search",
        "O(log N) Lookup vs O(N) Full Table Scan",
        "Index Key & Pointer Structure",
        "Write Overhead Trade-Off",
      ],
      relatedConcepts: ["Balanced Tree Height", "Leaf-Level Range Scan", "Primary & Secondary Indexes"],
      conceptDependencies: [
        { from: "Index Key & Pointer Structure", to: "B-Tree / B+ Tree Balanced Search" },
        { from: "B-Tree / B+ Tree Balanced Search", to: "O(log N) Lookup vs O(N) Full Table Scan" },
        { from: "B-Tree / B+ Tree Balanced Search", to: "Write Overhead Trade-Off" },
      ],
      learningObjectives: [
        "Explain how B-Tree and B+ Tree indexes organize sorted keys and pointers to reduce lookups from O(N) full table scans to O(log N).",
        "Evaluate the read-acceleration versus write-overhead trade-off when maintaining database indexes on inserts and updates.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Balanced B+ Tree Index Lookup vs Full Table Scan Comparison"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 database indexing & B-Tree ontology",
    };
  }

  // 5a. CRISPR Gene Editing (before DNA Replication so "CRISPR DNA" routes here)
  if (/crispr|cas9|gene\s*edit|chinh\s*sua\s*gen/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "CRISPR Gene Editing",
      language: detectedLang,
      domain: "biology",
      subdomain: "genome_editing_molecular_biology",
      coreConcepts: [
        "Guide RNA (20-nt gRNA) Target Recognition",
        "Cas9 Endonuclease & 5'-NGG-3' PAM Site",
        "Double-Strand Break (DSB)",
        "NHEJ Knockout vs HDR Precision Repair",
      ],
      relatedConcepts: ["Bacterial Adaptive Immunity", "Off-Target Specificity", "Donor DNA Template"],
      conceptDependencies: [
        { from: "Guide RNA (20-nt gRNA) Target Recognition", to: "Cas9 Endonuclease & 5'-NGG-3' PAM Site" },
        { from: "Cas9 Endonuclease & 5'-NGG-3' PAM Site", to: "Double-Strand Break (DSB)" },
        { from: "Double-Strand Break (DSB)", to: "NHEJ Knockout vs HDR Precision Repair" },
      ],
      learningObjectives: [
        "Explain how a 20-nucleotide guide RNA directs SpCas9 to a complementary DNA target adjacent to a 5'-NGG-3' PAM.",
        "Contrast Non-Homologous End Joining (NHEJ) gene knockout against Homology-Directed Repair (HDR) precision editing.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["bio_dna_replication"],
      expectedVisualRepresentations: ["3D DNA Double Helix with Guide RNA, PAM 5'-NGG-3' & Cas9 Cleavage Site"],
      excludedConcepts: ["bitcoin", "neural network", "sha-256"],
      recommendedMode: "3D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.5 molecular genetics CRISPR-Cas9 ontology",
    };
  }

  // 5. DNA Replication
  if (/\bdna\b|adn|double helix|chuoi xoan kep/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "DNA Replication",
      language: detectedLang,
      domain: "biology",
      subdomain: "molecular_genetics",
      coreConcepts: ["DNA Double Helix", "Watson-Crick Base Pairing (A-T, C-G)", "Antiparallel Strands", "Strand Separation", "Semi-Conservative Replication"],
      relatedConcepts: ["Helicase", "DNA Polymerase", "mRNA Transcription"],
      conceptDependencies: [
        { from: "DNA Double Helix", to: "Strand Separation" },
        { from: "Strand Separation", to: "Watson-Crick Base Pairing (A-T, C-G)" },
        { from: "Watson-Crick Base Pairing (A-T, C-G)", to: "Semi-Conservative Replication" },
      ],
      learningObjectives: [
        "Verify complementary base pairing (A-T, C-G) along antiparallel DNA strands.",
        "Trace strand separation and complementary synthesis producing two daughter helices.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["bio_dna_replication"],
      expectedVisualRepresentations: ["3D DNA Double Helix & Base-Pair Inspector"],
      excludedConcepts: ["bitcoin", "neural network", "sha-256"],
      recommendedMode: "3D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.5 bio_dna_replication ontology",
    };
  }

  // 6. Photosynthesis
  if (/photosynthesis|quang hop/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Photosynthesis",
      language: detectedLang,
      domain: "biology",
      subdomain: "plant_biochemistry",
      coreConcepts: ["Light-Dependent Reactions", "Calvin Cycle", "Chloroplast", "CO2 Concentration", "PAR Light Intensity", "Limiting Factors"],
      relatedConcepts: ["ATP & NADPH", "Glucose Synthesis", "Oxygen Release"],
      conceptDependencies: [
        { from: "PAR Light Intensity", to: "Light-Dependent Reactions" },
        { from: "CO2 Concentration", to: "Calvin Cycle" },
        { from: "Light-Dependent Reactions", to: "Calvin Cycle" },
      ],
      learningObjectives: [
        "Explain how light intensity, CO2 concentration, and temperature act as limiting factors in photosynthesis.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["bio_photosynthesis"],
      expectedVisualRepresentations: ["Photosynthetic Rate vs. PAR Light & CO2 Curve"],
      excludedConcepts: ["bitcoin", "neural network"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + M8.5 bio_photosynthesis ontology",
    };
  }

  // 7. Projectile Motion
  if (/projectile|nem xien|parabolic motion|ballistic/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Physics Projectile Motion",
      language: detectedLang,
      domain: "physics",
      subdomain: "classical_kinematics",
      coreConcepts: ["Launch Velocity v0", "Launch Angle θ", "Gravitational Acceleration g", "Parabolic Trajectory", "Horizontal Range", "Air Drag"],
      relatedConcepts: ["RK4 Numerical Integration", "Kinetic & Potential Energy"],
      conceptDependencies: [
        { from: "Launch Velocity v0", to: "Parabolic Trajectory" },
        { from: "Launch Angle θ", to: "Parabolic Trajectory" },
        { from: "Gravitational Acceleration g", to: "Horizontal Range" },
      ],
      learningObjectives: [
        "Decompose launch velocity into horizontal and vertical components under gravity.",
        "Verify vacuum range R = v0²·sin(2θ)/g and inspect RK4 trajectory sensitivity to gravity and drag.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["phys_projectile_motion"],
      expectedVisualRepresentations: ["2D Parabolic Trajectory Plot & Velocity Vectors"],
      excludedConcepts: ["bitcoin", "neural network", "dna"],
      recommendedMode: "2D",
      confidence: 0.98,
      evidenceSource: "M7.9/M7.10 + M8.5 phys_projectile_motion ontology",
    };
  }

  // 8. Newtonian Mechanics / Calculus / Quantum Physics / General Science
  const sci = detectScienceExperimentForTopic(originalTopic);
  if (!isAstronomyOrbitalTopic(f) && /newton|f=ma|force|mechanics|co hoc/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Newtonian Mechanics",
      language: detectedLang,
      domain: "physics",
      subdomain: "newtonian_dynamics",
      coreConcepts: ["Force (N)", "Mass (kg)", "Acceleration (m/s²)", "Newton's Second Law (F = ma)", "Inertia"],
      relatedConcepts: ["Momentum", "Friction", "Work & Energy"],
      conceptDependencies: [
        { from: "Force (N)", to: "Acceleration (m/s²)" },
        { from: "Mass (kg)", to: "Acceleration (m/s²)" },
      ],
      learningObjectives: ["Relate net force, mass, and acceleration quantitatively using F = ma."],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_newton_second_law"],
      expectedVisualRepresentations: ["Force Vector & Acceleration Plot"],
      excludedConcepts: ["bitcoin", "neural network"],
      recommendedMode: "2D",
      confidence: 0.95,
      evidenceSource: "M7.9/M7.10 + M8.5 Newtonian ontology",
    };
  }

  if (/game\s*theory|prisoner'?s?\s*dilemma|nash\s*equilibrium|ly\s*thuyet\s*tro\s*choi|the\s*tien\s*thoai\s*luong\s*nan/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Game Theory Prisoner Dilemma",
      language: detectedLang,
      domain: "mathematics",
      subdomain: "game_theory_and_nash_equilibrium",
      coreConcepts: [
        "Payoff Matrix (Cooperate vs Defect)",
        "Dominant Strategy (Defect Dominates Cooperate)",
        "Nash Equilibrium (Mutual Defection)",
        "Pareto Optimality vs Self-Interest & Tit-for-Tat",
      ],
      relatedConcepts: ["Iterated Prisoner's Dilemma", "Zero-Sum vs Non-Zero-Sum Games", "Axelrod's Tournament"],
      conceptDependencies: [
        { from: "Payoff Matrix (Cooperate vs Defect)", to: "Dominant Strategy (Defect Dominates Cooperate)" },
        { from: "Dominant Strategy (Defect Dominates Cooperate)", to: "Nash Equilibrium (Mutual Defection)" },
        { from: "Nash Equilibrium (Mutual Defection)", to: "Pareto Optimality vs Self-Interest & Tit-for-Tat" },
      ],
      learningObjectives: [
        "Analyze a 2x2 Prisoner's Dilemma payoff matrix to identify why Defect is strictly dominant in a one-shot game.",
        "Contrast the Mutual Defection Nash Equilibrium against Pareto-optimal Mutual Cooperation and iterated Tit-for-Tat.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["2x2 Prisoner's Dilemma Payoff Matrix & Iterated Tit-for-Tat Score Chart"],
      excludedConcepts: ["bitcoin", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 game theory & Nash equilibrium ontology",
    };
  }

  if (/fibonacci|golden\s*ratio|ty\s*le\s*vang/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Fibonacci and Golden Ratio",
      language: detectedLang,
      domain: "mathematics",
      subdomain: "recurrence_and_golden_ratio",
      coreConcepts: [
        "Fibonacci Recurrence F(n) = F(n-1) + F(n-2)",
        "Golden Ratio φ = (1 + √5)/2 ≈ 1.618034",
        "Ratio Convergence F(n+1)/F(n) -> φ",
        "Golden Angle 137.5° Phyllotaxis",
      ],
      relatedConcepts: ["Binet's Formula", "Golden Spiral", "Characteristic Equation φ² = φ + 1"],
      conceptDependencies: [
        { from: "Fibonacci Recurrence F(n) = F(n-1) + F(n-2)", to: "Ratio Convergence F(n+1)/F(n) -> φ" },
        { from: "Golden Ratio φ = (1 + √5)/2 ≈ 1.618034", to: "Golden Angle 137.5° Phyllotaxis" },
      ],
      learningObjectives: [
        "Generate terms of the Fibonacci recurrence and show that consecutive ratios converge to φ = (1 + √5)/2.",
        "Explain how the golden angle (~137.5°) optimizes seed packing in botanical phyllotaxis.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Fibonacci Tiled Squares, Golden Spiral & Ratio Convergence Plot"],
      excludedConcepts: ["bitcoin", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 number theory & Fibonacci golden-ratio ontology",
    };
  }

  if (/bayes|bayesian|conditional probability|xac suat co dieu kien|dinh ly bayes/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Bayes Theorem",
      language: detectedLang,
      domain: "mathematics",
      subdomain: "probability_and_bayesian_inference",
      coreConcepts: [
        "Conditional Probability P(A|B) = P(B|A)·P(A) / P(B)",
        "Prior Probability P(A) & Base Rate",
        "Likelihood P(B|A) & Marginal Evidence P(B)",
        "Posterior Probability Update",
      ],
      relatedConcepts: ["Base Rate Fallacy", "Medical Test False Positives", "Bayesian Spam Filtering"],
      conceptDependencies: [
        { from: "Prior Probability P(A) & Base Rate", to: "Posterior Probability Update" },
        { from: "Likelihood P(B|A) & Marginal Evidence P(B)", to: "Posterior Probability Update" },
      ],
      learningObjectives: [
        "Compute posterior probability P(A|B) from prior P(A), likelihood P(B|A), and total evidence P(B).",
        "Explain why ignoring low base rates causes the base rate fallacy in rare-disease screening.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Prior vs Posterior Probability Area Diagram & Medical Test Tree"],
      excludedConcepts: ["bitcoin", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + M8.4 probability & Bayesian inference ontology",
    };
  }

  if (/fourier/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Fourier Transform",
      language: detectedLang,
      domain: "mathematics",
      subdomain: "harmonic_and_spectral_analysis",
      coreConcepts: [
        "Time-Domain to Frequency-Domain Decomposition",
        "Complex Sinusoidal Basis e^{-iωt}",
        "Fast Fourier Transform (FFT) O(N log N)",
        "Nyquist-Shannon Sampling Theorem (f_s >= 2 f_max)",
      ],
      relatedConcepts: ["Frequency Spectrum", "Inverse Fourier Transform", "Gibbs Phenomenon"],
      conceptDependencies: [
        { from: "Time-Domain to Frequency-Domain Decomposition", to: "Complex Sinusoidal Basis e^{-iωt}" },
        { from: "Complex Sinusoidal Basis e^{-iωt}", to: "Fast Fourier Transform (FFT) O(N log N)" },
      ],
      learningObjectives: [
        "Interpret how the Fourier Transform decomposes composite time-domain waves into discrete frequency peaks.",
        "Explain why FFT O(N log N) and Nyquist sampling enable modern digital signal processing.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Time-Domain Composite Wave & Frequency-Domain Magnitude Spectrum"],
      excludedConcepts: ["bitcoin", "dna", "projectile gravity"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + M7.3/M8.4 Fourier analysis ontology",
    };
  }

  if (/ideal\s*gas|pv\s*=\s*nrt|khi ly tuong/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Ideal Gas Law",
      language: detectedLang,
      domain: "chemistry",
      subdomain: "gas_laws_and_thermodynamics",
      coreConcepts: [
        "Ideal Gas Equation of State (PV = nRT)",
        "Universal Gas Constant R = 8.314462618 J/(mol·K)",
        "Boyle's Law (P1V1 = P2V2 at constant T)",
        "Charles's Law (V1/T1 = V2/T2 at constant P)",
      ],
      relatedConcepts: ["Absolute Temperature (Kelvin)", "Molar Volume 22.414 L at STP", "Van der Waals Real Gas Deviation"],
      conceptDependencies: [
        { from: "Ideal Gas Equation of State (PV = nRT)", to: "Boyle's Law (P1V1 = P2V2 at constant T)" },
        { from: "Ideal Gas Equation of State (PV = nRT)", to: "Charles's Law (V1/T1 = V2/T2 at constant P)" },
      ],
      learningObjectives: [
        "Relate pressure, volume, moles, and Kelvin temperature quantitatively via PV = nRT in SI units.",
        "Explain when real gases deviate from ideal behavior at high pressure or low temperature.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["phys_ideal_gas"],
      expectedVisualRepresentations: ["Piston Gas Chamber with Pressure/Volume/Temperature Readouts"],
      excludedConcepts: ["bitcoin", "neural network", "sorting"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + M8.5 phys_ideal_gas chemistry ontology",
    };
  }

  if (/pendulum|con lac/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Simple Pendulum",
      language: detectedLang,
      domain: "physics",
      subdomain: "harmonic_oscillation",
      coreConcepts: [
        "Small-Angle Period T = 2π√(L/g)",
        "Mass Independence of Oscillation Period",
        "Mechanical Energy Conservation (K + U = const)",
        "Nonlinear Restoring Torque θ'' + (g/L)sin(θ) = 0",
      ],
      relatedConcepts: ["Simple Harmonic Motion", "Small-Angle Approximation sin(θ) ≈ θ", "RK4 Numerical Integration"],
      conceptDependencies: [
        { from: "Nonlinear Restoring Torque θ'' + (g/L)sin(θ) = 0", to: "Small-Angle Period T = 2π√(L/g)" },
        { from: "Small-Angle Period T = 2π√(L/g)", to: "Mechanical Energy Conservation (K + U = const)" },
      ],
      learningObjectives: [
        "Explain why a simple pendulum's small-angle period depends on length L and gravity g but not bob mass m.",
        "Track continuous exchange between kinetic energy and gravitational potential energy across each swing.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: ["phys_pendulum"],
      expectedVisualRepresentations: ["Swinging Pendulum Arc with Kinetic/Potential Energy Bars & Phase Plot"],
      excludedConcepts: ["bitcoin", "neural network", "dna"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + M8.5 phys_pendulum ontology",
    };
  }

  if (/calculus|derivative|integral|giai tich|dao ham/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Calculus & Derivatives",
      language: detectedLang,
      domain: "mathematics",
      subdomain: "differential_calculus",
      coreConcepts: ["Function f(x)", "Derivative f'(x)", "Tangent Slope", "Rate of Change", "Optimization"],
      relatedConcepts: ["Limits", "Critical Points", "Gradient Descent"],
      conceptDependencies: [
        { from: "Function f(x)", to: "Derivative f'(x)" },
        { from: "Derivative f'(x)", to: "Optimization" },
      ],
      learningObjectives: ["Interpret the derivative as instantaneous rate of change and tangent slope."],
      relevantAlgorithms: ["alg_gradient_descent"],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["2D Coordinate Curve with Tangent Line & Slope"],
      excludedConcepts: ["bitcoin", "dna"],
      recommendedMode: "2D",
      confidence: 0.94,
      evidenceSource: "M7.9/M7.10 + M8.4 mathematics ontology",
    };
  }

  if (/atomic\s*structure|bohr|\bph\s*scale\b|acid.*base|thang\s*do\s*ph|cau\s*tao\s*nguyen\s*tu/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Atomic Structure and pH Scale",
      language: detectedLang,
      domain: "chemistry",
      subdomain: "atomic_and_acid_base_chemistry",
      coreConcepts: [
        "Bohr Atomic Shells (K=2e-, L=4e- for Carbon Z=6)",
        "Logarithmic pH Scale (pH = -log10[H+])",
        "Acidic (<7), Neutral (=7), Basic (>7) Solutions",
        "Conservation of Mass in Balanced Reactions (2H2 + O2 -> 2H2O)",
      ],
      relatedConcepts: ["Valence Electrons", "Hydrogen Ion Concentration", "Stoichiometry"],
      conceptDependencies: [
        { from: "Bohr Atomic Shells (K=2e-, L=4e- for Carbon Z=6)", to: "Conservation of Mass in Balanced Reactions (2H2 + O2 -> 2H2O)" },
        { from: "Logarithmic pH Scale (pH = -log10[H+])", to: "Acidic (<7), Neutral (=7), Basic (>7) Solutions" },
      ],
      learningObjectives: [
        "Visualize K/L electron shells in a Carbon atom and explain how 4 valence electrons form chemical bonds.",
        "Explain why each 1-unit change on the pH scale corresponds to a 10x change in [H+] concentration.",
        "Verify atom conservation in the balanced synthesis reaction 2H2 + O2 -> 2H2O.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "chem_reaction_kinetics"],
      expectedVisualRepresentations: [
        "30fps Bohr Atomic Orbital Animation",
        "Interactive pH 0..14 Logarithmic Indicator Bar",
        "Balanced 2H2 + O2 -> 2H2O Molecular Collision Stage",
      ],
      excludedConcepts: ["bitcoin", "neural network", "sorting"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + chemistry ontology (Bohr / pH / stoichiometry)",
    };
  }

  if (isChemistryOrbitalTopic(f) || /chemical\s*bond|hybridization|lien\s*ket\s*hoa\s*hoc|lai\s*hoa/.test(f)) {
    const isBonding = /chemical\s*bond|lien\s*ket\s*hoa\s*hoc/.test(f) && !isChemistryOrbitalTopic(f);
    return {
      originalTopic,
      normalizedTopic: isBonding ? "Chemical Bonding" : "Molecular Orbitals",
      language: detectedLang,
      domain: "chemistry",
      subdomain: "molecular_orbitals_and_chemical_bonding",
      coreConcepts: [
        "Atomic Orbital Overlap (s, p, d Subshells)",
        "Bonding (σ, π) vs Antibonding (σ*, π*) Molecular Orbitals",
        "Orbital Hybridization (sp, sp², sp³)",
        "Bond Order & Electron Density Distribution",
      ],
      relatedConcepts: ["Covalent & Ionic Bonding", "HOMO / LUMO Energy Gap", "LCAO Wavefunction Combination"],
      conceptDependencies: [
        { from: "Atomic Orbital Overlap (s, p, d Subshells)", to: "Bonding (σ, π) vs Antibonding (σ*, π*) Molecular Orbitals" },
        { from: "Atomic Orbital Overlap (s, p, d Subshells)", to: "Orbital Hybridization (sp, sp², sp³)" },
        { from: "Bonding (σ, π) vs Antibonding (σ*, π*) Molecular Orbitals", to: "Bond Order & Electron Density Distribution" },
      ],
      learningObjectives: [
        "Explain how constructive and destructive overlap of atomic orbitals forms lower-energy bonding (σ, π) and higher-energy antibonding (σ*, π*) molecular orbitals.",
        "Relate orbital hybridization (sp, sp², sp³) and bond order to molecular geometry and chemical bond stability.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "chem_reaction_kinetics"],
      expectedVisualRepresentations: ["Molecular Orbital Lobes (σ/π Bonding & Antibonding) & MO Energy Level Diagram"],
      excludedConcepts: ["planetary orbit", "kepler", "solar system", "bitcoin", "neural network"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + chemistry ontology (molecular orbitals & chemical bonding)",
    };
  }

  if (/general\s*relativity|\brelativity\b|thuyet\s*tuong\s*doi/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "General Relativity",
      language: detectedLang,
      domain: "physics",
      subdomain: "general_relativity_and_spacetime",
      coreConcepts: [
        "Spacetime Curvature",
        "Einstein Field Equations (G_μν + Λg_μν = 8πG/c⁴ T_μν)",
        "Geodesic Motion",
        "Gravitational Time Dilation",
        "Schwarzschild Radius (r_s = 2GM/c²)",
      ],
      relatedConcepts: ["Equivalence Principle", "Gravitational Lensing", "Gravitational Waves"],
      conceptDependencies: [
        { from: "Spacetime Curvature", to: "Einstein Field Equations (G_μν + Λg_μν = 8πG/c⁴ T_μν)" },
        { from: "Spacetime Curvature", to: "Geodesic Motion" },
        { from: "Einstein Field Equations (G_μν + Λg_μν = 8πG/c⁴ T_μν)", to: "Gravitational Time Dilation" },
        { from: "Einstein Field Equations (G_μν + Λg_μν = 8πG/c⁴ T_μν)", to: "Schwarzschild Radius (r_s = 2GM/c²)" },
      ],
      learningObjectives: [
        "Explain how mass-energy curves spacetime via Einstein's field equations and how free-falling objects follow geodesics.",
        "Relate gravitational potential wells to gravitational time dilation and the Schwarzschild radius r_s = 2GM/c².",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_orbital_kepler"],
      expectedVisualRepresentations: ["Curved Spacetime Grid with Geodesic Trajectory & Gravitational Time Dilation Clocks"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "sorting"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + physics general-relativity ontology (Einstein field equations & spacetime curvature)",
    };
  }

  if (/black\s*hole|event\s*horizon|schwarzschild|ho den|chan troi su kien/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Black Hole Event Horizon",
      language: detectedLang,
      domain: "astronomy",
      subdomain: "relativistic_astrophysics",
      coreConcepts: [
        "Schwarzschild Radius r_s = 2GM / c^2",
        "Event Horizon (Escape Velocity = c)",
        "Gravitational Time Dilation near r_s",
        "Spaghettification (Tidal Gravity Gradient)",
      ],
      relatedConcepts: ["General Relativity", "Photon Sphere (1.5 r_s)", "Hawking Radiation"],
      conceptDependencies: [
        { from: "Schwarzschild Radius r_s = 2GM / c^2", to: "Event Horizon (Escape Velocity = c)" },
        { from: "Event Horizon (Escape Velocity = c)", to: "Gravitational Time Dilation near r_s" },
      ],
      learningObjectives: [
        "Derive the Schwarzschild radius r_s = 2GM/c^2 where escape velocity reaches the speed of light c.",
        "Explain gravitational time dilation and tidal stretching near a black hole's event horizon.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_orbital_kepler"],
      expectedVisualRepresentations: ["Schwarzschild Event Horizon Spacetime Funnel & Gravitational Lensing Ring"],
      excludedConcepts: ["bitcoin", "neural network", "sorting"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + astronomy general-relativity ontology (Schwarzschild / Event Horizon)",
    };
  }

  if (isAstronomyOrbitalTopic(f)) {
    return {
      originalTopic,
      normalizedTopic: "Solar System Orbits and Kepler Laws",
      language: detectedLang,
      domain: "astronomy",
      subdomain: "orbital_mechanics_and_planetary_science",
      coreConcepts: [
        "Orbital Velocity v = sqrt(GM/r) (Inner Planets Orbit Faster)",
        "Kepler's Second Law (Equal Areas Swept in Equal Times)",
        "Perihelion Speedup vs Aphelion Slowdown",
        "Planetary Escape Velocity v_esc = sqrt(2GM/R)",
      ],
      relatedConcepts: ["Gravitational Constant G", "Elliptical Orbits", "Earth 11.2 km/s vs Jupiter 59.5 km/s"],
      conceptDependencies: [
        { from: "Orbital Velocity v = sqrt(GM/r) (Inner Planets Orbit Faster)", to: "Kepler's Second Law (Equal Areas Swept in Equal Times)" },
        { from: "Kepler's Second Law (Equal Areas Swept in Equal Times)", to: "Planetary Escape Velocity v_esc = sqrt(2GM/R)" },
      ],
      learningObjectives: [
        "Explain why inner planets like Mercury orbit faster than outer planets like Mars.",
        "Visualize Kepler's Second Law showing faster orbital motion near perihelion than aphelion.",
        "Compare escape velocities across Moon (2.4 km/s), Mars (5.0 km/s), Earth (11.2 km/s), and Jupiter (59.5 km/s).",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_orbital_kepler"],
      expectedVisualRepresentations: [
        "30fps Inner Solar System Orbital Animation",
        "Kepler II Elliptical Orbit Speedup Visualization",
        "Planetary Escape Velocity Comparison Chart",
      ],
      excludedConcepts: ["bitcoin", "neural network", "sorting"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + astronomy ontology (Kepler / Newtonian gravitation)",
    };
  }

  if (/chaos\s*theory|butterfly\s*effect|lorenz\s*attractor|ly\s*thuyet\s*hon\s*loan|hieu\s*ung\s*canh\s*buom/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Chaos Theory Butterfly Effect",
      language: detectedLang,
      domain: "physics",
      subdomain: "nonlinear_dynamics_and_chaos",
      coreConcepts: [
        "Deterministic Chaos (Nonlinear ODEs Without Randomness)",
        "Sensitive Dependence on Initial Conditions (Butterfly Effect)",
        "Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)",
        "Positive Lyapunov Exponent λ > 0 & Predictability Horizon",
      ],
      relatedConcepts: ["Phase Space Trajectory", "Double Pendulum", "Weather Forecast Horizon"],
      conceptDependencies: [
        { from: "Deterministic Chaos (Nonlinear ODEs Without Randomness)", to: "Sensitive Dependence on Initial Conditions (Butterfly Effect)" },
        { from: "Sensitive Dependence on Initial Conditions (Butterfly Effect)", to: "Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)" },
        { from: "Lorenz Strange Attractor (σ=10, ρ=28, β=8/3)", to: "Positive Lyapunov Exponent λ > 0 & Predictability Horizon" },
      ],
      learningObjectives: [
        "Distinguish deterministic chaos from randomness by showing how tiny initial differences diverge exponentially via e^(λt).",
        "Interpret the Lorenz strange attractor (σ=10, ρ=28, β=8/3) and why positive Lyapunov exponents limit weather forecasting.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_pendulum"],
      expectedVisualRepresentations: ["Lorenz Strange Attractor & Dual Diverging Trajectories with Lyapunov Growth"],
      excludedConcepts: ["bitcoin", "neural network", "dna", "pure randomness"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + nonlinear dynamics & Lorenz chaos ontology",
    };
  }

  if (/double\s*slit|two\s*slit|khe\s*kep|thi\s*nghiem\s*young|young'?s?\s*slit/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Double Slit Experiment",
      language: detectedLang,
      domain: "physics",
      subdomain: "quantum_wave_particle_duality",
      coreConcepts: [
        "Wave-Particle Duality (Single Photons & Electrons)",
        "Quantum Interference Fringes (d·sin(θ) = m·λ)",
        "Probability Amplitude Superposition |ψ1 + ψ2|²",
        "Which-Path Measurement & Decoherence Collapse",
      ],
      relatedConcepts: ["Young's Double-Slit", "Constructive vs Destructive Interference", "Quantum Decoherence"],
      conceptDependencies: [
        { from: "Wave-Particle Duality (Single Photons & Electrons)", to: "Probability Amplitude Superposition |ψ1 + ψ2|²" },
        { from: "Probability Amplitude Superposition |ψ1 + ψ2|²", to: "Quantum Interference Fringes (d·sin(θ) = m·λ)" },
        { from: "Quantum Interference Fringes (d·sin(θ) = m·λ)", to: "Which-Path Measurement & Decoherence Collapse" },
      ],
      learningObjectives: [
        "Explain why single electrons or photons fired one at a time still build up an interference pattern following d·sin(θ) = m·λ.",
        "Describe how which-path detection causes decoherence that eliminates interference fringes into two classical bands.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_pendulum"],
      expectedVisualRepresentations: ["Double-Slit Wavefront Interference Pattern & Which-Path Detector Toggle"],
      excludedConcepts: ["bitcoin", "neural network", "dna"],
      recommendedMode: "2D",
      confidence: 0.97,
      evidenceSource: "M7.9/M7.10 + quantum optics ontology (Young / Feynman Double-Slit)",
    };
  }

  if (/entanglement|vuong\s*viu\s*luong\s*tu|bell'?s?\s*inequality|epr\s*paradox/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Quantum Entanglement",
      language: detectedLang,
      domain: "physics",
      subdomain: "quantum_information_and_entanglement",
      coreConcepts: [
        "Entangled Bell State |Φ+⟩ = (|00⟩ + |11⟩)/√2",
        "Non-Local Measurement Correlation",
        "Bell / CHSH Inequality Violation (2√2 > 2)",
        "No-Communication Theorem (No FTL Signaling)",
      ],
      relatedConcepts: ["EPR Paradox", "2022 Nobel Prize Bell Tests", "Quantum Cryptography & QKD"],
      conceptDependencies: [
        { from: "Entangled Bell State |Φ+⟩ = (|00⟩ + |11⟩)/√2", to: "Non-Local Measurement Correlation" },
        { from: "Non-Local Measurement Correlation", to: "Bell / CHSH Inequality Violation (2√2 > 2)" },
        { from: "Non-Local Measurement Correlation", to: "No-Communication Theorem (No FTL Signaling)" },
      ],
      learningObjectives: [
        "Explain why an entangled Bell state cannot be factored into independent single-particle states.",
        "Summarize how Bell test violations rule out local hidden variables while preserving relativistic causality via the No-Communication Theorem.",
      ],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_pendulum"],
      expectedVisualRepresentations: ["Entangled Bell Pair Spin Correlation & CHSH Bound Comparator"],
      excludedConcepts: ["bitcoin", "neural network", "faster-than-light messaging"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + quantum information ontology (Bell / CHSH / No-Communication)",
    };
  }

  if (/quantum\s*comput|qubit|quantum\s*gate|quantum\s*circuit|may\s*tinh\s*luong\s*tu/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Quantum Computing",
      language: detectedLang,
      domain: "computer_science",
      subdomain: "quantum_computing",
      coreConcepts: [
        "Qubit Superposition |ψ⟩ = α|0⟩ + β|1⟩",
        "Quantum Logic Gates (Hadamard, Pauli-X, CNOT)",
        "Quantum Interference & Measurement Collapse",
        "Shor's & Grover's Quantum Algorithms",
      ],
      relatedConcepts: ["Bloch Sphere", "Quantum Decoherence & Error Correction"],
      conceptDependencies: [
        { from: "Qubit Superposition |ψ⟩ = α|0⟩ + β|1⟩", to: "Quantum Logic Gates (Hadamard, Pauli-X, CNOT)" },
        { from: "Quantum Logic Gates (Hadamard, Pauli-X, CNOT)", to: "Quantum Interference & Measurement Collapse" },
      ],
      learningObjectives: ["Explain how qubits, superposition, and quantum logic gates enable quantum computation."],
      relevantAlgorithms: [],
      relevantScientificModels: [],
      expectedVisualRepresentations: ["Qubit Superposition Bloch Sphere & Quantum Circuit Gate Diagram"],
      excludedConcepts: ["wave-particle duality double-slit", "faster-than-light messaging", "bitcoin"],
      recommendedMode: "2D",
      confidence: 0.96,
      evidenceSource: "M7.9/M7.10 + quantum computing ontology (Qubits / Hadamard / CNOT / Interference)",
    };
  }

  if (/quantum|luong tu|wavefunction|schrodinger|uncertainty/.test(f)) {
    return {
      originalTopic,
      normalizedTopic: "Quantum Physics",
      language: detectedLang,
      domain: "physics",
      subdomain: "quantum_mechanics",
      coreConcepts: ["Wave-Particle Duality", "Probability Density |ψ|²", "Quantized Energy Levels", "Superposition"],
      relatedConcepts: ["Planck Constant h", "Heisenberg Uncertainty Principle"],
      conceptDependencies: [
        { from: "Wave-Particle Duality", to: "Probability Density |ψ|²" },
        { from: "Probability Density |ψ|²", to: "Quantized Energy Levels" },
      ],
      learningObjectives: ["Explain quantized energy states and probabilistic wave descriptions (schematic educational model)."],
      relevantAlgorithms: [],
      relevantScientificModels: [sci.matched ? sci.modelId : "phys_pendulum"],
      expectedVisualRepresentations: ["Schematic Energy Level & Probability Wave Plot (Approximation Labeled)"],
      excludedConcepts: ["bitcoin", "neural network"],
      recommendedMode: "2D",
      confidence: 0.9,
      evidenceSource: "M7.9/M7.10 + physics ontology (schematic approximation labeled)",
    };
  }

  // Wave 48-49 topics are classified by the shared helper so they never fall back to physics/projectile KPIs
  const wave48Domain = classifyNonScienceTopicDomain(f);
  const academicDomainFallback =
    /eigenvalue|eigenvector|linear\s*algebra|matrix\s*decomposition|singular\s*value|differential\s*equation|laplace\s*transform|taylor\s*series|euler\s*'?s?\s*identity|complex\s*analysis|number\s*theory|topology/.test(f)
      ? "mathematics"
      : /maxwell|electromagnet|thermodynamic|relativity|navier\s*stokes|fluid\s*dynamics|optics|superconduct/.test(f)
        ? "physics"
        : /turing\s*machine|halting\s*problem|computability|automata|np-?complete|compiler|operating\s*system/.test(f)
          ? "computer_science"
          : /plate\s*tectonic|subduction|earthquake|volcano|geology|geophysics|climate|atmosphere/.test(f)
            ? "science"
            : null;

  const mode = m83Plan.recommendedMode === "3d" ? "3D" : m83Plan.recommendedMode === "hybrid_2d_3d" ? "2D_WITH_OPTIONAL_3D" : "2D";
  return {
    originalTopic,
    normalizedTopic: originalTopic,
    language: detectedLang,
    domain: wave48Domain || academicDomainFallback || (sci.matched ? sci.domain : null) || m81Ctx.primaryDomain || "science",
    subdomain: "general_interactive_topic",
    coreConcepts: m81Ctx.knowledgeConcepts.length > 0 ? m81Ctx.knowledgeConcepts.slice(0, 5) : [originalTopic, "Core Mechanism", "Parameters"],
    relatedConcepts: ["Interactive Exploration", "Verification"],
    conceptDependencies: [],
    learningObjectives: [`Understand the core principles and parameter behavior of ${originalTopic}.`],
    relevantAlgorithms: [],
    relevantScientificModels: sci.matched ? [sci.modelId] : [],
    expectedVisualRepresentations: [`Interactive ${mode} Visualization for ${originalTopic}`],
    excludedConcepts: [],
    recommendedMode: mode,
    confidence: 0.85,
    evidenceSource: "M7.9/M7.10 + M8.1/M8.5 dynamic semantic resolution",
  };
}

/**
 * Builds a topic-adapted, dependency-aware Skill & Engine routing plan reusing ONLY the relevant subset
 * of the 17 canonical Skills (never a fixed one-size-fits-all chain).
 */
export function buildTraceableRoutingPlan(
  truth: M810SemanticTruth,
  outputFormat: string = "none"
): M810RoutingStep[] {
  const skillsOnDisk = new Map(inspectCanonical17SkillsOnDisk().map((s) => [s.skillId, s.skillFileExists]));
  const steps: M810RoutingStep[] = [];
  const add = (
    stepId: string,
    concept: string,
    requiredCapability: string,
    selectedSkillId: string,
    selectedEngine: string,
    dependencies: string[],
    parallelGroup: number,
    rationale: string
  ) => {
    steps.push({
      stepId,
      concept,
      requiredCapability,
      selectedSkillId,
      skillFileExists: Boolean(skillsOnDisk.get(selectedSkillId)),
      skillExecutionMode: "LOCAL_NODE_SPEC_ONLY",
      selectedEngine,
      dependencies,
      parallelGroup,
      rationale,
    });
  };

  // Group 0: Command & Semantic Research
  add(
    "route_orchestrate",
    truth.normalizedTopic,
    "Unified pipeline orchestration & dependency scheduling",
    "supreme-ai-orchestrator",
    "M8.10 Orchestrator + M7.9/M7.10 Semantic Layer",
    [],
    0,
    "Coordinates semantic truth, skill selection, quality gating, and export without duplicating engines."
  );
  add(
    "route_research",
    truth.coreConcepts[0] ?? truth.normalizedTopic,
    "Domain concept decomposition & canonical verification",
    "algorithm-researcher",
    "M7.9/M7.10 Semantic Context",
    ["route_orchestrate"],
    1,
    `Extracts verified domain concepts for ${truth.domain}/${truth.subdomain}.`
  );

  // Group 2: Domain-Specific Specialist Skill + Computational Engine (DYNAMIC per domain!)
  if (truth.domain === "ai") {
    add(
      "route_domain_engine",
      "Neural Network Forward Propagation",
      "AI computational graph & forward-pass simulation",
      "ai-visualization-engineer",
      "M8.1 + M8.2 sim_neural_network_ff + M8.6 Controller",
      ["route_research"],
      2,
      "Selected AI Visualization Engineer because topic domain is 'ai' requiring layered neuron/weight propagation."
    );
  } else if (
    truth.domain === "physics" ||
    truth.domain === "biology" ||
    truth.domain === "chemistry" ||
    truth.domain === "astronomy"
  ) {
    add(
      "route_domain_engine",
      truth.relevantScientificModels[0] ?? truth.normalizedTopic,
      "Scientific law computation & dimensional verification",
      "physics-simulator",
      `M8.5 Science Lab (${truth.relevantScientificModels[0] ?? "dynamic"}) + M8.6 Controller`,
      ["route_research"],
      2,
      `Selected Physics/Science Simulator for real numerical equations in domain '${truth.domain}'.`
    );
  } else if (truth.domain === "mathematics") {
    add(
      "route_domain_engine",
      truth.normalizedTopic,
      "Mathematical curve & derivative visualization",
      "mathematics-visualizer",
      "M8.4 Algorithm & Math Lab + M8.6 Controller",
      ["route_research"],
      2,
      "Selected Mathematics Visualizer because topic domain is 'mathematics'."
    );
  } else {
    add(
      "route_domain_engine",
      truth.relevantAlgorithms[0] ?? truth.normalizedTopic,
      "Deterministic step-by-step algorithm execution & animation",
      "algorithm-animator",
      `M8.2/M8.4 (${truth.relevantAlgorithms[0] ?? "algorithm"}) + M8.6 Controller`,
      ["route_research"],
      2,
      `Selected Algorithm Animator for real algorithmic state execution in domain '${truth.domain}'.`
    );
  }

  // Conditional 3D Motion Designer ONLY when M8.3 recommends 3D / optional 3D (avoid unnecessary 3D!)
  if (truth.recommendedMode === "3D" || truth.recommendedMode === "2D_WITH_OPTIONAL_3D") {
    add(
      "route_spatial",
      truth.expectedVisualRepresentations[0] ?? "Spatial Scene",
      "3D spatial geometry & camera presets with 2D fallback",
      "3d-motion-designer",
      "M8.3 Universal 2D/3D Experience Engine",
      ["route_research"],
      2,
      `Included 3D Motion Designer because M8.3 planned mode '${truth.recommendedMode}' adds pedagogical spatial clarity.`
    );
  }

  // Group 2 (Parallel): Script, Storyboard & Interactive Learning Design
  add(
    "route_script_storyboard",
    "Pedagogical Narrative & Scene Plan",
    "Scene planning, explanations & synchronized narration script",
    "educational-scriptwriter",
    "M8.7 Experience Composer + Storyboard",
    ["route_research"],
    2,
    "Structures concept-ordered scenes directly mapped to learning objectives."
  );
  add(
    "route_storyboard",
    "Visual Composition & Transitions",
    "Scene layouts & visual-semantic bindings",
    "storyboard-architect",
    "M8.7 Multi-Modal Scene Planner",
    ["route_research"],
    2,
    "Ensures every scene serves an explicit learning objective with clean visual layout."
  );
  add(
    "route_interactive_design",
    "Parameter Controls & Guided Exploration",
    "Interactive controls, presets & parameter sensitivity",
    "interactive-learning-experience-designer",
    "M8.6 Real-Time Parameter & Experiment Controller",
    ["route_domain_engine"],
    3,
    "Binds real model parameters to interactive sliders, step/reset controls, and presets."
  );

  // Group 3: Audio & Subtitles
  add(
    "route_audio_subtitles",
    "Narration & Synchronized Captions",
    "Audio track configuration & duration-bounded SRT captions",
    "audio-narration-engineer",
    "M8.7 Audio/Subtitle Engine + M14 Subtitle Timing",
    ["route_script_storyboard"],
    3,
    "Synchronizes spoken narration scripts and non-overlapping subtitle cues with scene timeline."
  );

  // Group 4: Scientific Verification & Quality Gate (Skill 12, Skill 17, Skill 16)
  add(
    "route_fact_check",
    "Scientific & Algorithmic Accuracy",
    "Independent mathematical, physical & semantic verification",
    "scientific-accuracy-fact-checker",
    "M8.8 Quality Engine (Semantic + Scientific + Algorithm Validators)",
    ["route_interactive_design", "route_audio_subtitles"],
    4,
    "Verifies equations, SI units, NIST SHA-256 outputs, and semantic domain isolation."
  );
  add(
    "route_qa_gate",
    "End-to-End Release Gate",
    "15-validator modular quality scoring & release gating",
    "universal-qa-engineer",
    "M8.8 Interactive Experience Quality Engine",
    ["route_fact_check"],
    5,
    "Enforces evidence-separated scoring and non-overridable critical release gates."
  );
  add(
    "route_safe_repair",
    "Bounded Defect Repair",
    "Controlled low-risk automatic repair & revalidation",
    "universal-debugger",
    "M8.8 Controlled Repair Loop",
    ["route_qa_gate"],
    6,
    "Applies safe deterministic fixes only when permitted and independently revalidates."
  );

  // Group 7: Platform Packaging & Video Rendering (ONLY when video/export requested)
  add(
    "route_platform_packaging",
    "Versioning & Multi-Format Delivery",
    "Immutable experience versioning & portable packaging",
    "educational-platform-architect",
    "M8.9 Universal Exporter + M8.10 Version Store",
    ["route_safe_repair"],
    7,
    "Preserves version provenance, reproducibility seeds, and prepares multi-format exports."
  );

  if (outputFormat === "video_mp4") {
    add(
      "route_video_render",
      "Rendered MP4 Export",
      "FFmpeg H.264/AAC encoding & FFprobe stream verification",
      "video-rendering-engineer",
      "M8.9 Video Exporter (M13–M15 FFmpeg 9.1)",
      ["route_platform_packaging"],
      8,
      "Invoked specifically because user requested video_mp4 output."
    );
    add(
      "route_video_workflow",
      "Video Production Pipeline",
      "End-to-end rendered reel packaging",
      "algorithm-video-creator",
      "M8.9 MP4 + SRT Pipeline",
      ["route_video_render"],
      9,
      "Finalizes synchronized video artifact with companion SRT captions."
    );
  }

  return steps;
}
