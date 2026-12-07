export * from "./types.js";
export { listRelationTypes, getRelationType, assertValidRelationType } from "./relationRegistry.js";
export { ensureKnowledgeGraphSchema, KG_MIGRATION_ID } from "./migrate.js";
export {
  upsertNode,
  getNode,
  listNodes,
  archiveNode,
  upsertEdge,
  getEdge,
  listEdges,
  setEdgeLifecycle,
  graphStats,
  normalizeAlias,
} from "./store.js";
export { getNeighbors, traverse, shortestPath, explainPath, extractSubgraph } from "./query.js";
export { resolveConcept, detectDuplicateNodes } from "./resolve.js";
export { validateGraph } from "./validate.js";
export { proposeRelationship, reviewProposedEdge } from "./propose.js";
export { seedGradientDescentSubgraph } from "./seed/gradientDescent.js";
export { buildTeacherGraphContext } from "./teacherBridge.js";
export { attachResearchEvidenceToMatchingEdges } from "./researchBridge.js";
