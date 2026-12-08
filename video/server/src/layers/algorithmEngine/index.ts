/** Layer 1 — Algorithm Engine: run real algorithms, emit step events. */
export {
  BUBBLE_SORT_ALGORITHM_ID,
  BUBBLE_SORT_ENGINE_ID,
  executeBubbleSort,
  bubbleSortEngine,
} from "../../knowledge/algorithms/bubbleSort.js";
export {
  BINARY_SEARCH_ALGORITHM_ID,
  BINARY_SEARCH_ENGINE_ID,
  BINARY_SEARCH_DEMO_ARRAY,
  BINARY_SEARCH_DEMO_TARGET,
  executeBinarySearch,
  binarySearchEngine,
} from "../../knowledge/algorithms/binarySearch.js";
export {
  getAlgorithmEngine,
  listAlgorithmEngines,
  resolveAlgorithmIdFromTopic,
} from "../../knowledge/algorithms/registry.js";
export type {
  AlgorithmExecutionEngine,
  AlgorithmExecutionResult,
  AlgorithmStepEvent,
} from "../../knowledge/types.js";
