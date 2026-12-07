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
export { executeBubbleSort, getAlgorithmEngine, bubbleSortEngine } from "./algorithms/bubbleSort.js";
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
