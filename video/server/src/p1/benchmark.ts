/**
 * P1 — Regression benchmark for topic understanding + creative direction.
 *
 * Scoring is structured (domain/subdomain, concept IDs, dependency graph, mechanisms,
 * equations, scene directions, validators) rather than a keyword-overlap score.
 */
import { buildP1CreativeDirection } from "./creativeDirector.js";
import { buildP1SemanticUnderstanding } from "./semanticUnderstanding.js";
import type {
  P1BenchmarkCase,
  P1BenchmarkResult,
  P1CreativeDirection,
  P1SemanticUnderstanding,
} from "./types.js";
import { validateP1CreativeDirection, validateP1SemanticUnderstanding } from "./validation.js";

export const P1_BENCHMARK_CASES: P1BenchmarkCase[] = [
  {
    topic: "Bitcoin Algorithm",
    expectedDomain: "cryptography",
    expectedSubdomain: "proof_of_work_hashing",
    requiredConceptIds: ["sha256", "block_header", "nonce", "difficulty_target", "proof_of_work", "blockchain", "block_validation"],
    forbiddenConceptIds: ["artificial_neural_network", "neural_network", "genetic_algorithm", "sorting_algorithms"],
    requiredVisualMediums: ["abstract_conceptual", "algorithm_animation", "scientific_simulation"],
  },
  {
    topic: "Neural Network Forward Propagation",
    expectedDomain: "ai",
    expectedSubdomain: "feedforward_neural_networks",
    requiredConceptIds: ["input_layer", "weights_biases", "weighted_sum", "activation_function", "forward_propagation", "loss_function"],
    forbiddenConceptIds: ["bitcoin", "blockchain", "sha256", "genetic_algorithm", "sorting_algorithms"],
    requiredVisualMediums: ["abstract_conceptual", "mathematical_visualization", "algorithm_animation"],
  },
  {
    topic: "Neutron Star Pulsar Spin",
    expectedDomain: "astronomy",
    expectedSubdomain: "pulsar_spin_and_magnetic_beams",
    requiredConceptIds: ["neutron_star", "pulsar", "magnetic_axis", "rotation_axis", "lighthouse_beam", "spin_down", "magnetic_dipole_radiation", "timing_pulsar"],
    forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "genetic_algorithm", "sorting_algorithms"],
    requiredVisualMediums: ["scientific_simulation", "cinematic_explainer"],
  },
  {
    topic: "Recursive Algorithms",
    expectedDomain: "computer_science",
    expectedSubdomain: "algorithms_recursion",
    requiredConceptIds: ["recursion", "base_case", "recursive_case", "call_stack", "factorial", "fibonacci", "stack_overflow"],
    forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement", "genetic_algorithm", "sorting_algorithms"],
    requiredVisualMediums: ["abstract_conceptual", "algorithm_animation"],
  },
  {
    topic: "Quantum Entanglement",
    expectedDomain: "physics",
    expectedSubdomain: "quantum_information_entanglement",
    requiredConceptIds: ["superposition", "entangled_pair", "bell_state", "measurement", "correlation", "no_communication", "decoherence"],
    forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "genetic_algorithm", "sorting_algorithms"],
    requiredVisualMediums: ["abstract_conceptual", "scientific_simulation", "cinematic_explainer"],
  },
  {
    topic: "Genetic Algorithms",
    expectedDomain: "computer_science",
    expectedSubdomain: "algorithms_genetic",
    requiredConceptIds: ["population", "fitness", "selection", "crossover", "mutation", "next_generation"],
    forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement", "sorting_algorithms"],
    requiredVisualMediums: ["scientific_simulation", "algorithm_animation"],
  },
  {
    topic: "Sorting Algorithms",
    expectedDomain: "computer_science",
    expectedSubdomain: "algorithms_sorting",
    requiredConceptIds: ["array", "comparison_sort", "partition", "merge", "divide_and_conquer", "complexity", "stability", "in_place"],
    forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement", "genetic_algorithm"],
    requiredVisualMediums: ["algorithm_animation", "scientific_simulation"],
  },
];

function hasAll(semantic: P1SemanticUnderstanding, ids: string[]): boolean {
  const set = new Set(semantic.coreConcepts.map((c) => c.id));
  return ids.every((id) => set.has(id));
}

function dependenciesValid(semantic: P1SemanticUnderstanding): boolean {
  const ids = new Set(semantic.coreConcepts.map((c) => c.id));
  return (
    semantic.conceptDependencies.length >= 2 &&
    semantic.conceptDependencies.every((d) => ids.has(d.from) && ids.has(d.to))
  );
}

function sceneRelevance(creative: P1CreativeDirection | null, semantic: P1SemanticUnderstanding | null): boolean {
  if (!creative || !semantic) return false;
  if (creative.sceneDirections.length !== 3) return false;
  const conceptNames = semantic.coreConcepts.map((c) => c.name.toLocaleLowerCase());
  return creative.sceneDirections.every((s) => {
    const text = `${s.objective} ${s.visualMetaphor} ${s.rationale}`.toLocaleLowerCase();
    return conceptNames.some((n) => text.includes(n));
  });
}

function crossDomainClean(
  semantic: P1SemanticUnderstanding,
  creative: P1CreativeDirection,
  forbidden: string[]
): boolean {
  const ids = new Set(semantic.coreConcepts.map((c) => c.id));
  if (forbidden.some((id) => ids.has(id))) return false;
  const blob = [
    ...creative.visualMetaphors,
    ...creative.sceneDirections.flatMap((s) => [s.visualMetaphor, s.rationale]),
  ]
    .join(" ")
    .toLocaleLowerCase();
  // Forbidden concept IDs are authoritative; the text check catches obvious cross-domain
  // metaphor leakage only when a forbidden ID/name is actually present.
  return !forbidden.some((id) => blob.includes(id.toLocaleLowerCase()));
}

export function runP1Benchmark(): P1BenchmarkResult[] {
  return P1_BENCHMARK_CASES.map((testCase) => {
    const semantic = buildP1SemanticUnderstanding(testCase.topic);
    const creative = semantic ? buildP1CreativeDirection(semantic) : null;
    const semanticValidation = validateP1SemanticUnderstanding(semantic);
    const creativeValidation = validateP1CreativeDirection(creative, semantic);

    const failures: string[] = [];
    if (!semantic) failures.push("Semantic understanding is null (unsupported topic).");
    if (!creative) failures.push("Creative direction is null.");
    if (!semanticValidation.valid) failures.push(...semanticValidation.errors);
    if (!creativeValidation.valid) failures.push(...creativeValidation.errors);

    const domainOk =
      Boolean(semantic) &&
      semantic!.domain === testCase.expectedDomain &&
      semantic!.subdomain === testCase.expectedSubdomain;
    if (!domainOk) failures.push("Domain/subdomain mismatch.");

    const requiredConceptsOk = Boolean(semantic) && hasAll(semantic!, testCase.requiredConceptIds);
    if (!requiredConceptsOk) failures.push("Required concept IDs are missing.");

    const dependenciesOk = Boolean(semantic) && dependenciesValid(semantic!);
    if (!dependenciesOk) failures.push("Concept dependency graph is missing or references unknown concepts.");

    const sceneRelevanceOk = sceneRelevance(creative, semantic);
    if (!sceneRelevanceOk) failures.push("Creative scenes are not tied to core concepts / are not 3 scenes.");

    const requiredVisualMediumsOk = Boolean(creative) && testCase.requiredVisualMediums.every((m) =>
      creative!.sceneDirections.some((s) => s.visualMedium === m)
    );
    if (!requiredVisualMediumsOk) failures.push("Required visual mediums are missing.");

    const crossDomainOk = Boolean(semantic && creative) && crossDomainClean(semantic!, creative!, testCase.forbiddenConceptIds);
    if (!crossDomainOk) failures.push("Cross-domain contamination detected.");

    return {
      topic: testCase.topic,
      semantic: semantic ?? null,
      creative: creative ?? null,
      semanticValidation,
      creativeValidation,
      domainOk,
      requiredConceptsOk,
      dependenciesOk,
      sceneRelevanceOk,
      crossDomainClean: crossDomainOk,
      failures,
      pass: failures.length === 0,
    };
  });
}

export interface P1NegativeTest {
  topic: string;
  forbiddenConceptIds: string[];
  pass: boolean;
  failures: string[];
}

export function runP1NegativeTests(): P1NegativeTest[] {
  const cases: Array<{ topic: string; forbiddenConceptIds: string[] }> = [
    { topic: "Thuật toán Bitcoin", forbiddenConceptIds: ["artificial_neural_network", "neural_network", "genetic_algorithm", "sorting_algorithms"] },
    { topic: "Neural Network Forward Propagation", forbiddenConceptIds: ["bitcoin", "blockchain", "sha256", "genetic_algorithm", "sorting_algorithms"] },
    { topic: "Neutron Star Pulsar Spin", forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "genetic_algorithm", "sorting_algorithms"] },
    { topic: "Recursive Algorithms", forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement"] },
    { topic: "Quantum Entanglement", forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "genetic_algorithm", "sorting_algorithms"] },
    { topic: "Genetic Algorithms", forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement", "sorting_algorithms"] },
    { topic: "Sorting Algorithms", forbiddenConceptIds: ["bitcoin", "sha256", "neural_network", "quantum_entanglement", "genetic_algorithm"] },
  ];

  return cases.map(({ topic, forbiddenConceptIds }) => {
    const semantic = buildP1SemanticUnderstanding(topic);
    const failures: string[] = [];
    if (!semantic) {
      failures.push("Semantic understanding is null.");
    } else {
      const ids = new Set(semantic.coreConcepts.map((c) => c.id));
      const hit = forbiddenConceptIds.find((id) => ids.has(id));
      if (hit) failures.push(`Cross-domain concept leaked: ${hit}`);
      if (semantic.needsClarification) failures.push("Semantic result incorrectly needs clarification.");
    }
    return { topic, forbiddenConceptIds, pass: failures.length === 0, failures };
  });
}