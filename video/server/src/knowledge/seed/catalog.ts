/**
 * Seeded knowledge objects for M30.1 — verified textbook-level content only.
 * Citations are well-known texts; no fabricated papers.
 */
import type {
  AlgorithmKnowledge,
  AssessmentPlan,
  ConceptKnowledge,
  MathematicalModelKnowledge,
  SimulationSpec,
  VisualizationSpec,
} from "../types.js";
import { BUBBLE_SORT_ALGORITHM_ID } from "../algorithms/bubbleSort.js";
import {
  BINARY_SEARCH_ALGORITHM_ID,
  BINARY_SEARCH_DEMO_ARRAY,
  BINARY_SEARCH_DEMO_TARGET,
} from "../algorithms/binarySearch.js";
import {
  MERGE_SORT_ALGORITHM_ID,
  MERGE_SORT_DEMO_ARRAY,
} from "../algorithms/mergeSort.js";

export const GRADIENT_DESCENT_MODEL_ID = "model-gradient-descent";

const NOW = "2026-12-08T00:00:00.000Z";

export const conceptComparisonSort: ConceptKnowledge = {
  id: "concept-comparison-sort",
  title: "Comparison-based sorting",
  domainId: "cs-algorithms",
  subdomainId: "cs-sorting",
  kind: "concept",
  definition:
    "A sorting method that orders elements using pairwise comparisons (typically ≤ or ≥), without inspecting the numeric value structure beyond the comparison outcome.",
  explanation:
    "Comparison sorts include bubble sort, insertion sort, merge sort, and heapsort. Information-theoretic lower bounds imply Ω(n log n) comparisons in the worst case for sorting n distinct keys in the comparison model.",
  prerequisites: [],
  learningObjectives: [
    {
      id: "lo-cmp-1",
      text: "Explain what makes a sort comparison-based",
      bloomLevel: "understand",
    },
  ],
  assumptions: ["Elements admit a total order via a comparison operator"],
  constraints: ["Does not cover radix/counting sorts that inspect digits"],
  scientificLimitations: [
    "Lower bounds apply to the comparison model, not to all sorting methods",
  ],
  evidence: [
    {
      id: "src-clrs-sort",
      title: "Introduction to Algorithms (CLRS)",
      authorsOrOrg: "Cormen, Leiserson, Rivest, Stein",
      publicationDate: "2009",
      urlOrIdentifier: "ISBN:978-0-262-03384-8",
      retrievedAt: NOW,
      claimSupported: "Comparison model and sorting fundamentals",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Textbook reference; page-level passage not ingested here",
      isAiGenerated: false,
    },
  ],
  relations: [{ targetId: BUBBLE_SORT_ALGORITHM_ID, relation: "related" }],
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["sorting", "comparison-model"],
  createdAt: NOW,
  updatedAt: NOW,
};

export const conceptInPlace: ConceptKnowledge = {
  id: "concept-in-place",
  title: "In-place algorithm",
  domainId: "cs-algorithms",
  subdomainId: "cs-sorting",
  kind: "concept",
  definition:
    "An algorithm that transforms input using only a small, constant (or logarithmic) amount of extra memory beyond the input representation.",
  explanation:
    "Bubble sort can be implemented in-place by swapping adjacent elements inside the input array. Exact extra-space definitions vary by author; teaching models often treat O(1) auxiliaries as in-place.",
  prerequisites: [],
  learningObjectives: [
    { id: "lo-inplace-1", text: "Contrast in-place vs out-of-place sorts", bloomLevel: "understand" },
  ],
  assumptions: ["Input is stored in a mutable random-access array"],
  constraints: [],
  scientificLimitations: ["Definitions of 'in-place' are not fully standardized"],
  evidence: [
    {
      id: "src-clrs-inplace",
      title: "Introduction to Algorithms (CLRS)",
      authorsOrOrg: "Cormen, Leiserson, Rivest, Stein",
      publicationDate: "2009",
      urlOrIdentifier: "ISBN:978-0-262-03384-8",
      retrievedAt: NOW,
      claimSupported: "In-place sorting discussion in elementary sorts",
      verificationStatus: "established_textbook",
      confidence: "medium",
      limitations: "Terminology varies across texts",
      isAiGenerated: false,
    },
  ],
  relations: [{ targetId: BUBBLE_SORT_ALGORITHM_ID, relation: "related" }],
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["memory", "in-place"],
  createdAt: NOW,
  updatedAt: NOW,
};

export const bubbleSortKnowledge: AlgorithmKnowledge = {
  id: BUBBLE_SORT_ALGORITHM_ID,
  title: "Bubble Sort",
  domainId: "cs-algorithms",
  subdomainId: "cs-sorting",
  kind: "algorithm",
  definition:
    "A comparison-based sorting algorithm that repeatedly passes through a list, swapping adjacent elements that are out of order, until no swaps remain.",
  explanation:
    "On each pass i, bubble sort compares adjacent pairs and swaps when a[j] > a[j+1], pushing larger values toward the end. An optimized form stops early when a pass performs no swaps. It is easy to teach and visualize, but generally inefficient for large n.",
  prerequisites: ["concept-comparison-sort"],
  learningObjectives: [
    {
      id: "lo-bubble-1",
      text: "Trace bubble sort on a small array and list each swap",
      bloomLevel: "apply",
    },
    {
      id: "lo-bubble-2",
      text: "State typical time complexity and when early exit helps",
      bloomLevel: "understand",
    },
  ],
  assumptions: [
    "Elements are totally ordered",
    "Array is finite and fits in memory",
    "Comparisons and swaps are the unit operations of interest",
  ],
  constraints: [
    "Educational demo engine accepts at most 64 finite numbers",
    "Stable only if equal elements are not reordered incorrectly — this implementation does not swap equals",
  ],
  scientificLimitations: [
    "Not suitable as a high-performance general-purpose sort",
    "Average and worst-case Θ(n²) comparisons/swaps dominate merge/heap/quick variants for large n",
  ],
  evidence: [
    {
      id: "src-clrs-bubble",
      title: "Introduction to Algorithms (CLRS)",
      authorsOrOrg: "Cormen, Leiserson, Rivest, Stein",
      publicationDate: "2009",
      urlOrIdentifier: "ISBN:978-0-262-03384-8",
      retrievedAt: NOW,
      relevantPassage: "Elementary sorting methods / adjacent transposition family",
      claimSupported: "Bubble sort is a classical adjacent-swap comparison sort",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "CLRS emphasizes other elementary sorts; bubble sort is widely documented in introductory CS texts",
      isAiGenerated: false,
    },
    {
      id: "src-knuth-vol3",
      title: "The Art of Computer Programming, Volume 3: Sorting and Searching",
      authorsOrOrg: "Donald E. Knuth",
      publicationDate: "1998",
      urlOrIdentifier: "ISBN:978-0-201-89685-5",
      retrievedAt: NOW,
      claimSupported: "Adjacent transposition / bubbling techniques in classical sorting literature",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Historical analysis; not a runtime citation fetch",
      isAiGenerated: false,
    },
  ],
  relations: [
    { targetId: "concept-comparison-sort", relation: "prerequisite" },
    { targetId: "concept-in-place", relation: "related" },
  ],
  visualizationSpecId: "viz-bubble-sort-array",
  simulationSpecId: "sim-bubble-sort",
  teachingPlanId: "teach-bubble-sort",
  assessmentPlanId: "assess-bubble-sort",
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["sorting", "o-n2", "stable-adjacent", "teaching"],
  createdAt: NOW,
  updatedAt: NOW,
  pseudocode: [
    "procedure bubbleSort(A[0..n-1]):",
    "  for i ← 0 to n-1:",
    "    swapped ← false",
    "    for j ← 0 to n-2-i:",
    "      if A[j] > A[j+1]:",
    "        swap A[j], A[j+1]",
    "        swapped ← true",
    "    if not swapped: return",
  ].join("\n"),
  inputSchema: [
    { name: "array", type: "array", description: "Numbers to sort ascending", required: true },
  ],
  outputSchema: [
    { name: "array", type: "array", description: "Non-decreasing permutation of the input" },
  ],
  preconditions: ["array length ≥ 0", "every element is a finite number"],
  postconditions: ["output is sorted ascending", "output is a permutation of input"],
  invariants: [
    "After pass i, the last i elements are in final sorted position (when early exit is not taken mid-pass)",
  ],
  complexity: {
    time: "Θ(n²) worst/average; Θ(n) best with early exit on already-sorted input",
    space: "Θ(1) auxiliary for the in-place adjacent-swap form",
    notes: "Teaching complexity; ignore language runtime constants",
  },
  testFixtures: [
    { id: "fix-empty", input: { array: [] }, expectedOutput: { array: [] } },
    { id: "fix-sorted", input: { array: [1, 2, 3] }, expectedOutput: { array: [1, 2, 3] } },
    { id: "fix-reverse", input: { array: [3, 2, 1] }, expectedOutput: { array: [1, 2, 3] } },
    { id: "fix-dup", input: { array: [2, 1, 2] }, expectedOutput: { array: [1, 2, 2] } },
  ],
};

export const bubbleSortSimulationSpec: SimulationSpec = {
  id: "sim-bubble-sort",
  knowledgeObjectId: BUBBLE_SORT_ALGORITHM_ID,
  systemClass: ["deterministic", "discrete"],
  variables: [
    { name: "array", meaning: "Current permutation of values", unit: "dimensionless" },
    { name: "i", meaning: "Outer pass index", domain: "integer ≥ 0" },
    { name: "j", meaning: "Inner adjacent index", domain: "integer ≥ 0" },
  ],
  parameters: [],
  equations: [],
  initialConditions: { array: "user-provided" },
  validityDomain: "Finite arrays of comparable total-ordered keys; demo engine: ≤64 finite numbers",
  limitations: [
    "Not a physical simulation",
    "Does not model cache/branch costs",
    "scientificallyValidated remains false for physical claims — this is a CS algorithm trace",
  ],
  scientificallyValidated: false,
};

export const bubbleSortVisualizationSpec: VisualizationSpec = {
  id: "viz-bubble-sort-array",
  knowledgeObjectId: BUBBLE_SORT_ALGORITHM_ID,
  kind: "state_diagram",
  bindsToStateKeys: ["array", "i", "j", "swapped"],
  rendererHint: "array_bars_with_adjacent_highlight",
  decorativeOnly: false,
};

export const bubbleSortAssessment: AssessmentPlan = {
  id: "assess-bubble-sort",
  knowledgeObjectId: BUBBLE_SORT_ALGORITHM_ID,
  items: [
    {
      id: "q1",
      prompt: "Trace bubble sort on [4, 2, 3] and list the array after each swap.",
      kind: "trace_algorithm",
      expectedNotes: "Swaps yield [2,4,3] then [2,3,4]",
    },
    {
      id: "q2",
      prompt: "Why can an optimized bubble sort finish in linear time on a sorted array?",
      kind: "explain",
      expectedNotes: "A pass with zero swaps proves the array is sorted → early exit",
    },
  ],
};

export const mergeSortKnowledge: AlgorithmKnowledge = {
  id: MERGE_SORT_ALGORITHM_ID,
  title: "Merge Sort",
  domainId: "cs-algorithms",
  subdomainId: "cs-sorting",
  kind: "algorithm",
  definition:
    "A stable, comparison-based divide-and-conquer sorting algorithm that recursively splits an array into halves, sorts each half, then merges the sorted halves into one ordered sequence.",
  explanation:
    "Merge sort divides the input until subarrays of length ≤ 1 (already sorted), then merges adjacent sorted runs with a two-pointer scan that always takes the smaller head. The merge uses Θ(n) comparisons in the worst case for n elements; across the recursion tree the total work is Θ(n log n). Unlike adjacent-swap sorts, correctness comes from the merge invariant, not from bubbling values to the end.",
  prerequisites: ["concept-comparison-sort"],
  learningObjectives: [
    {
      id: "lo-merge-1",
      text: "Trace divide and merge on a small array and list each merged run",
      bloomLevel: "apply",
    },
    {
      id: "lo-merge-2",
      text: "State Θ(n log n) time and why the algorithm is stable under ≤ merges",
      bloomLevel: "understand",
    },
  ],
  assumptions: [
    "Elements are totally ordered",
    "Array is finite and fits in memory",
    "Merge compares with ≤ so equal keys keep left-before-right order",
  ],
  constraints: [
    "Educational demo engine accepts at most 64 finite numbers",
    "Classic top-down form uses Θ(n) auxiliary space for merges",
  ],
  scientificLimitations: [
    "Not an in-place adjacent-swap sort; auxiliary arrays dominate teaching demos",
    "Constant factors and cache behavior differ from heapsort/quicksort in practice",
  ],
  evidence: [
    {
      id: "src-clrs-merge",
      title: "Introduction to Algorithms (CLRS)",
      authorsOrOrg: "Cormen, Leiserson, Rivest, Stein",
      publicationDate: "2009",
      urlOrIdentifier: "ISBN:978-0-262-03384-8",
      retrievedAt: NOW,
      relevantPassage: "Chapter on divide-and-conquer / merge sort",
      claimSupported: "Merge sort is a classical Θ(n log n) comparison sort via divide-and-merge",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Textbook citation metadata; proofs not inlined here",
      isAiGenerated: false,
    },
    {
      id: "src-knuth-merge",
      title: "The Art of Computer Programming, Volume 3: Sorting and Searching",
      authorsOrOrg: "Donald E. Knuth",
      publicationDate: "1998",
      urlOrIdentifier: "ISBN:978-0-201-89685-5",
      retrievedAt: NOW,
      claimSupported: "Merging sorted runs is a classical sorting building block",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Historical analysis; not a runtime citation fetch",
      isAiGenerated: false,
    },
  ],
  relations: [
    { targetId: "concept-comparison-sort", relation: "prerequisite" },
    { targetId: BUBBLE_SORT_ALGORITHM_ID, relation: "related" },
  ],
  visualizationSpecId: "viz-merge-sort-array",
  simulationSpecId: "sim-merge-sort",
  teachingPlanId: "teach-merge-sort",
  assessmentPlanId: "assess-merge-sort",
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["sorting", "o-nlogn", "stable", "divide-conquer", "teaching", "merge sort"],
  createdAt: NOW,
  updatedAt: NOW,
  pseudocode: [
    "procedure mergeSort(A[lo..hi]):",
    "  if lo ≥ hi: return",
    "  mid ← ⌊(lo+hi)/2⌋",
    "  mergeSort(A[lo..mid])",
    "  mergeSort(A[mid+1..hi])",
    "  merge(A, lo, mid, hi)  // stable two-pointer merge",
  ].join("\n"),
  inputSchema: [
    { name: "array", type: "array", description: "Numbers to sort ascending", required: true },
  ],
  outputSchema: [
    { name: "array", type: "array", description: "Non-decreasing permutation of the input" },
  ],
  preconditions: ["array length ≥ 0", "every element is a finite number"],
  postconditions: ["output is sorted ascending", "output is a permutation of input", "equal keys keep relative order"],
  invariants: [
    "After merging a range, that contiguous subarray is sorted",
    "Recursive calls sort left and right halves before the merge",
  ],
  complexity: {
    time: "Θ(n log n) comparisons in the worst, average, and best case for distinct keys",
    space: "Θ(n) auxiliary for classic top-down merge buffers",
    notes: "Teaching complexity; ignore language runtime constants",
  },
  testFixtures: [
    { id: "fix-empty", input: { array: [] }, expectedOutput: { array: [] } },
    { id: "fix-sorted", input: { array: [1, 2, 3] }, expectedOutput: { array: [1, 2, 3] } },
    { id: "fix-reverse", input: { array: [3, 2, 1] }, expectedOutput: { array: [1, 2, 3] } },
    {
      id: "fix-demo",
      input: { array: [...MERGE_SORT_DEMO_ARRAY] },
      expectedOutput: { array: [...MERGE_SORT_DEMO_ARRAY].sort((a, b) => a - b) },
    },
  ],
};

export const mergeSortSimulationSpec: SimulationSpec = {
  id: "sim-merge-sort",
  knowledgeObjectId: MERGE_SORT_ALGORITHM_ID,
  systemClass: ["deterministic", "discrete"],
  variables: [
    { name: "array", meaning: "Current permutation / board display values", unit: "dimensionless" },
    { name: "lo", meaning: "Left index of active range", domain: "integer ≥ 0" },
    { name: "hi", meaning: "Right index of active range", domain: "integer ≥ -1" },
    { name: "mid", meaning: "Split index before merge", domain: "integer or null" },
    { name: "phase", meaning: "divide | merge | done" },
  ],
  parameters: [],
  equations: [],
  initialConditions: { array: "user-provided" },
  validityDomain: "Finite arrays of comparable total-ordered keys; demo engine: ≤64 finite numbers",
  limitations: [
    "Not a physical simulation",
    "Does not model cache/branch costs",
    "scientificallyValidated remains false for physical claims — this is a CS algorithm trace",
  ],
  scientificallyValidated: false,
};

export const mergeSortVisualizationSpec: VisualizationSpec = {
  id: "viz-merge-sort-array",
  knowledgeObjectId: MERGE_SORT_ALGORITHM_ID,
  kind: "state_diagram",
  bindsToStateKeys: ["array", "lo", "mid", "hi", "phase", "displayDuringMerge"],
  rendererHint: "array_bars_divide_merge_highlight",
  decorativeOnly: false,
};

export const mergeSortAssessment: AssessmentPlan = {
  id: "assess-merge-sort",
  knowledgeObjectId: MERGE_SORT_ALGORITHM_ID,
  items: [
    {
      id: "q1",
      prompt: "Trace merge sort on [38, 27, 43, 3] and list the array after each merge.",
      kind: "trace_algorithm",
      expectedNotes: "Halves merge to sorted runs; final [3, 27, 38, 43]",
    },
    {
      id: "q2",
      prompt: "Why is merge sort Θ(n log n) even on already-sorted input?",
      kind: "explain",
      expectedNotes: "Every level still merges n elements across log n levels",
    },
  ],
};

export const binarySearchKnowledge: AlgorithmKnowledge = {
  id: BINARY_SEARCH_ALGORITHM_ID,
  title: "Binary Search",
  domainId: "cs-algorithms",
  subdomainId: "cs-searching",
  kind: "algorithm",
  definition:
    "A search algorithm that finds a target in a sorted array by repeatedly comparing the middle element and discarding half of the remaining search range.",
  explanation:
    "Maintain indices lo and hi over a sorted array. While lo ≤ hi, compute mid = ⌊(lo+hi)/2⌋. If A[mid] equals the target, return mid; if A[mid] is less than the target, search the right half (lo = mid+1); otherwise search the left half (hi = mid−1). Each comparison halves the search window, giving O(log n) comparisons on a sorted array of length n.",
  prerequisites: [],
  learningObjectives: [
    {
      id: "lo-bs-1",
      text: "Trace lo, mid, hi on a small sorted array until the target is found",
      bloomLevel: "apply",
    },
    {
      id: "lo-bs-2",
      text: "State why the array must be sorted and the O(log n) bound",
      bloomLevel: "understand",
    },
  ],
  assumptions: [
    "Array is sorted in non-decreasing order",
    "Elements are totally ordered and comparable to the target",
  ],
  constraints: [
    "Educational demo engine accepts at most 64 finite numbers",
    "Input array must already be sorted",
  ],
  scientificLimitations: [
    "Does not apply to unsorted collections without a preprocessing sort",
    "Integer mid overflow is avoided in languages with bigints; teaching form uses (lo+hi)//2",
  ],
  evidence: [
    {
      id: "src-clrs-binary",
      title: "Introduction to Algorithms (CLRS)",
      authorsOrOrg: "Cormen, Leiserson, Rivest, Stein",
      publicationDate: "2009",
      urlOrIdentifier: "ISBN:978-0-262-03384-8",
      retrievedAt: NOW,
      claimSupported: "Binary search on sorted arrays / divide-and-conquer search",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Textbook reference; page-level passage not ingested here",
      isAiGenerated: false,
    },
  ],
  relations: [{ targetId: BUBBLE_SORT_ALGORITHM_ID, relation: "related" }],
  visualizationSpecId: "viz-binary-search-cells",
  simulationSpecId: "sim-binary-search",
  teachingPlanId: "teach-binary-search",
  assessmentPlanId: "assess-binary-search",
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["searching", "o-log-n", "divide-and-conquer", "teaching"],
  createdAt: NOW,
  updatedAt: NOW,
  pseudocode: [
    "procedure binarySearch(A[0..n-1], target):",
    "  lo ← 0; hi ← n-1",
    "  while lo ≤ hi:",
    "    mid ← ⌊(lo+hi)/2⌋",
    "    if A[mid] = target: return mid",
    "    if A[mid] < target: lo ← mid+1",
    "    else: hi ← mid-1",
    "  return not found",
  ].join("\n"),
  inputSchema: [
    { name: "array", type: "array", description: "Sorted numbers", required: true },
    { name: "target", type: "number", description: "Value to find", required: true },
  ],
  outputSchema: [
    { name: "index", type: "number", description: "Index of target, or null if absent" },
  ],
  preconditions: ["array is sorted ascending", "every element is a finite number"],
  postconditions: [
    "If target is present, output.index is a valid index with A[index]=target",
    "If target is absent, output.index is null",
  ],
  invariants: ["Search window [lo, hi] always contains the target if it exists in A"],
  complexity: {
    time: "Θ(log n) comparisons on a sorted array of length n",
    space: "Θ(1) auxiliary for the iterative form",
    notes: "Requires sorted input; sorting first is a separate cost",
  },
  testFixtures: [
    {
      id: "fix-demo-24",
      input: { array: [...BINARY_SEARCH_DEMO_ARRAY], target: BINARY_SEARCH_DEMO_TARGET },
      expectedOutput: { index: 2 },
    },
    {
      id: "fix-first",
      input: { array: [1, 2, 3, 4], target: 1 },
      expectedOutput: { index: 0 },
    },
    {
      id: "fix-missing",
      input: { array: [1, 2, 3, 4], target: 5 },
      expectedOutput: { index: null },
    },
  ],
};

export const binarySearchSimulationSpec: SimulationSpec = {
  id: "sim-binary-search",
  knowledgeObjectId: BINARY_SEARCH_ALGORITHM_ID,
  systemClass: ["deterministic", "discrete"],
  variables: [
    { name: "array", meaning: "Sorted values (unchanged)", unit: "dimensionless" },
    { name: "lo", meaning: "Left bound of search window", domain: "integer ≥ 0" },
    { name: "hi", meaning: "Right bound of search window", domain: "integer ≥ -1" },
    { name: "mid", meaning: "Probe index", domain: "integer or null" },
    { name: "target", meaning: "Value being sought" },
  ],
  parameters: [],
  equations: [],
  initialConditions: { array: "user-provided sorted", target: "user-provided" },
  validityDomain: "Finite sorted arrays; demo engine: ≤64 finite numbers",
  limitations: ["Not a physical simulation", "Requires sorted input"],
  scientificallyValidated: false,
};

export const binarySearchVisualizationSpec: VisualizationSpec = {
  id: "viz-binary-search-cells",
  knowledgeObjectId: BINARY_SEARCH_ALGORITHM_ID,
  kind: "state_diagram",
  bindsToStateKeys: ["array", "lo", "mid", "hi", "target"],
  rendererHint: "equal_cells_lo_mid_hi_code_panel",
  decorativeOnly: false,
};

export const binarySearchAssessment: AssessmentPlan = {
  id: "assess-binary-search",
  knowledgeObjectId: BINARY_SEARCH_ALGORITHM_ID,
  items: [
    {
      id: "q1",
      prompt: "Trace binary search for target 24 in [11,18,24,37,45,58,63,79]. List lo, mid, hi each step.",
      kind: "trace_algorithm",
      expectedNotes: "Ends with found at index 2",
    },
    {
      id: "q2",
      prompt: "Why must the array be sorted before binary search?",
      kind: "explain",
      expectedNotes: "Discarding a half is only safe when order guarantees the target cannot lie in the discarded side",
    },
  ],
};

export const gradientDescentModel: MathematicalModelKnowledge = {
  id: GRADIENT_DESCENT_MODEL_ID,
  title: "Gradient Descent",
  domainId: "mathematics",
  subdomainId: "math-optimization",
  kind: "mathematical_model",
  definition:
    "An iterative first-order optimization method that updates parameters by subtracting a step size times the gradient of an objective function.",
  explanation:
    "Given a differentiable objective J(θ), the basic update is θ_{t+1} = θ_t − η ∇J(θ_t). The learning rate η controls step length. Under suitable assumptions (e.g., smoothness / convexity), descent methods have convergence guarantees; in nonconvex settings, iterates may approach stationary points that are not global minima. Batch, mini-batch, and stochastic variants differ in how the gradient is estimated from data.",
  prerequisites: [],
  learningObjectives: [
    {
      id: "lo-gd-1",
      text: "Write the basic gradient descent update and explain η",
      bloomLevel: "understand",
    },
    {
      id: "lo-gd-2",
      text: "Contrast batch, mini-batch, and SGD gradient estimates",
      bloomLevel: "analyze",
    },
  ],
  assumptions: [
    "Objective is differentiable (or a subgradient method is used — out of basic scope)",
    "Step size is positive and chosen with care",
  ],
  constraints: ["Educational model object — numerical simulator not implemented in M30.2"],
  scientificLimitations: [
    "Global optimality not guaranteed for general nonconvex objectives",
    "Saddle points and poor conditioning can slow or mislead progress",
  ],
  evidence: [
    {
      id: "src-boyd-gd",
      title: "Convex Optimization",
      authorsOrOrg: "Boyd, Vandenberghe",
      publicationDate: "2004",
      urlOrIdentifier: "ISBN:978-0-521-83378-3",
      retrievedAt: NOW,
      claimSupported: "Gradient / descent methods under convex optimization assumptions",
      verificationStatus: "established_textbook",
      confidence: "high",
      limitations: "Textbook citation metadata; proofs not inlined here",
      isAiGenerated: false,
    },
  ],
  relations: [],
  version: "1.0.0",
  verificationStatus: "established_textbook",
  tags: ["optimization", "gradient", "learning-rate", "sgd"],
  createdAt: NOW,
  updatedAt: NOW,
  mathematicalFormulation: "θ_{t+1} = θ_t − η ∇J(θ_t)",
  variables: [
    { name: "θ", meaning: "Parameter / decision vector" },
    { name: "t", meaning: "Iteration index", domain: "integer ≥ 0" },
  ],
  parameters: [
    { name: "η", meaning: "Learning rate / step size", domain: "η > 0" },
  ],
  validityDomain:
    "Differentiable objectives; rate statements typically need additional assumptions (Lipschitz gradient, strong convexity, etc.)",
  approximationNotes: "Discrete iterative method; continuous-time gradient flow is a related but distinct model",
};

const CATALOG = [
  conceptComparisonSort,
  conceptInPlace,
  bubbleSortKnowledge,
  mergeSortKnowledge,
  binarySearchKnowledge,
  gradientDescentModel,
] as const;

export function listKnowledgeObjects() {
  return CATALOG.slice();
}

export function getKnowledgeObject(id: string) {
  return CATALOG.find((o) => o.id === id) ?? null;
}

export function searchKnowledgeObjects(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return listKnowledgeObjects();
  return CATALOG.filter((o) => {
    const hay = `${o.id} ${o.title} ${o.definition} ${o.tags.join(" ")} ${o.kind}`.toLowerCase();
    return (
      hay.includes(q) ||
      (q.includes("bubble") && o.id === BUBBLE_SORT_ALGORITHM_ID) ||
      ((q.includes("merge") || q.includes("trộn") || q.includes("tron")) &&
        o.id === MERGE_SORT_ALGORITHM_ID) ||
      ((q.includes("binary") || q.includes("nhị phân") || q.includes("nhi phan")) &&
        o.id === BINARY_SEARCH_ALGORITHM_ID) ||
      (q.includes("gradient") && o.id === GRADIENT_DESCENT_MODEL_ID)
    );
  });
}

export function getSimulationSpec(id: string): SimulationSpec | null {
  if (id === bubbleSortSimulationSpec.id) return bubbleSortSimulationSpec;
  if (id === mergeSortSimulationSpec.id) return mergeSortSimulationSpec;
  if (id === binarySearchSimulationSpec.id) return binarySearchSimulationSpec;
  return null;
}

export function getVisualizationSpec(id: string): VisualizationSpec | null {
  if (id === bubbleSortVisualizationSpec.id) return bubbleSortVisualizationSpec;
  if (id === mergeSortVisualizationSpec.id) return mergeSortVisualizationSpec;
  if (id === binarySearchVisualizationSpec.id) return binarySearchVisualizationSpec;
  return null;
}

export function getAssessmentPlan(id: string): AssessmentPlan | null {
  if (id === bubbleSortAssessment.id) return bubbleSortAssessment;
  if (id === mergeSortAssessment.id) return mergeSortAssessment;
  if (id === binarySearchAssessment.id) return binarySearchAssessment;
  return null;
}
