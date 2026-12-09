/**
 * M7.3 — Universal Scientific Reasoning Engine Barrel Exports & Shared Runtime
 */

import type { DatabaseSync } from "node:sqlite";
import { UniversalScientificReasoningEngine } from "./reasoningEngine.js";

export * from "./types.js";
export * from "./mathReasoning.js";
export * from "./physicsReasoning.js";
export * from "./chemistryReasoning.js";
export * from "./bioAndStatsReasoning.js";
export * from "./compAndSimReasoning.js";
export * from "./assumptionsAndCounterexamples.js";
export * from "./reasoningEngine.js";

const engineCache = new WeakMap<DatabaseSync, UniversalScientificReasoningEngine>();

export function getSharedM73Engine(opts: { db: DatabaseSync }): UniversalScientificReasoningEngine {
  let eng = engineCache.get(opts.db);
  if (!eng) {
    eng = new UniversalScientificReasoningEngine({ db: opts.db });
    engineCache.set(opts.db, eng);
  }
  return eng;
}
