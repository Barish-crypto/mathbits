/**
 * M30.1 Knowledge Architecture — public surface.
 */
export * from "./types.js";
export { loadTaxonomy, listDomains, getDomain, findTopicsByQuery, taxonomyPath } from "./taxonomy.js";
export { LEGACY_INVENTORY, inventorySummary } from "./inventory.js";
export {
  listKnowledgeObjects,
  getKnowledgeObject,
  searchKnowledgeObjects,
  getSimulationSpec,
  getVisualizationSpec,
  getAssessmentPlan,
} from "./seed/catalog.js";
export {
  executeBubbleSort,
  bubbleSortEngine,
  BUBBLE_SORT_ALGORITHM_ID,
  BUBBLE_SORT_ENGINE_ID,
} from "./algorithms/bubbleSort.js";
export {
  executeBinarySearch,
  binarySearchEngine,
  BINARY_SEARCH_ALGORITHM_ID,
  BINARY_SEARCH_ENGINE_ID,
  BINARY_SEARCH_DEMO_ARRAY,
  BINARY_SEARCH_DEMO_TARGET,
} from "./algorithms/binarySearch.js";
export {
  executeMergeSort,
  mergeSortEngine,
  MERGE_SORT_ALGORITHM_ID,
  MERGE_SORT_ENGINE_ID,
  MERGE_SORT_DEMO_ARRAY,
} from "./algorithms/mergeSort.js";
export {
  getAlgorithmEngine,
  listAlgorithmEngines,
  resolveAlgorithmIdFromTopic,
} from "./algorithms/registry.js";
export { buildTeachingPlan, buildLessonContract } from "./teacher.js";
export { surveyPromptsChatCapabilities, DESIGNED_MCP_CAPABILITIES } from "./mcpCapabilities.js";
export { runEducationalKnowledgeWorkflow } from "./workflow.js";
export {
  saveKnowledgePackage,
  loadKnowledgePackage,
  listKnowledgePackageIndex,
  KNOWLEDGE_DATA_ROOT,
} from "./store.js";
export { buildVideoCompat } from "./videoCompat.js";
