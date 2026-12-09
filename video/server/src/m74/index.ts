/**
 * M7.4 — Adaptive Explanation Intelligence Engine Barrel Exports & Shared Runtime
 */

import type { DatabaseSync } from "node:sqlite";
import { AdaptiveExplanationIntelligenceEngine } from "./explanationEngine.js";

export * from "./types.js";
export * from "./audienceAndDifficulty.js";
export * from "./examplesAnalogiesMisconceptions.js";
export * from "./mathVisualPacing.js";
export * from "./strategyAndBuilder.js";
export * from "./qualityAndRefinement.js";
export * from "./explanationEngine.js";

const engineCache = new WeakMap<DatabaseSync, AdaptiveExplanationIntelligenceEngine>();

export function getSharedM74Engine(opts: { db: DatabaseSync }): AdaptiveExplanationIntelligenceEngine {
  let eng = engineCache.get(opts.db);
  if (!eng) {
    eng = new AdaptiveExplanationIntelligenceEngine({ db: opts.db });
    engineCache.set(opts.db, eng);
  }
  return eng;
}
