/**
 * M30.2 Research Intelligence — public surface.
 */
export * from "./types.js";
export { planResearch } from "./planner.js";
export { runResearchJob } from "./workflow.js";
export {
  discoverSources,
  registerManualSource,
  searchLocalCorpus,
} from "./adapters/registry.js";
export { searchOpenAlex, mapOpenAlexFixture, OPENALEX_ADAPTER_ID } from "./adapters/openAlex.js";
export { searchCrossref, mapCrossrefFixture, CROSSREF_ADAPTER_ID } from "./adapters/crossref.js";
export {
  saveResearchJob,
  loadResearchJob,
  listResearchJobs,
  jobCacheAgeMs,
  RESEARCH_DATA_ROOT,
} from "./store.js";
export { buildTeacherResearchContext, sourcesToProvenance } from "./teacherBridge.js";
export { sanitizeUntrustedText, contentHash, isSafeHttpUrl } from "./security.js";
