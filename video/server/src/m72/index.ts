/**
 * M7.2 — Universal Deep Research Intelligence Engine Barrel Exports & Shared Runtime
 */

import type { DatabaseSync } from "node:sqlite";
import { UniversalDeepResearchEngine } from "./researchEngine.js";

export * from "./types.js";
export * from "./planner.js";
export * from "./providers.js";
export * from "./evidenceAndQuality.js";
export * from "./synthesisAndGaps.js";
export * from "./researchEngine.js";

const engineCache = new WeakMap<DatabaseSync, UniversalDeepResearchEngine>();

export function getSharedM72Engine(opts: { db: DatabaseSync }): UniversalDeepResearchEngine {
  let eng = engineCache.get(opts.db);
  if (!eng) {
    eng = new UniversalDeepResearchEngine({ db: opts.db });
    engineCache.set(opts.db, eng);
  }
  return eng;
}
