/**
 * M7.1 — Universal Topic Understanding Engine Public Exports.
 */
import type { DatabaseSync } from "node:sqlite";
import { UniversalTopicUnderstandingEngine } from "./understandingEngine.js";

export * from "./types.js";
export * from "./domainIntelligence.js";
export * from "./conceptAndPrereq.js";
export * from "./analysisEngines.js";
export * from "./understandingEngine.js";

let sharedM71: UniversalTopicUnderstandingEngine | null = null;

export function getSharedM71Engine(opts?: { db?: DatabaseSync }): UniversalTopicUnderstandingEngine {
  if (opts?.db) {
    return new UniversalTopicUnderstandingEngine({ db: opts.db });
  }
  if (!sharedM71) {
    sharedM71 = new UniversalTopicUnderstandingEngine();
  }
  return sharedM71;
}
