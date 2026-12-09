/**
 * M6.5 — Universal Knowledge Traceability Engine Barrel Exports & Shared Runtime.
 */
import { getSharedM64Registry } from "../m64/index.js";
import {
  UniversalKnowledgeTraceabilityEngine,
  type UniversalKnowledgeTraceabilityOptions,
} from "./traceabilityEngine.js";

export * from "./types.js";
export * from "./dbAdapter.js";
export * from "./analyzers.js";
export * from "./scientificGate.js";
export * from "./traceabilityEngine.js";

let sharedM65Engine: UniversalKnowledgeTraceabilityEngine | null = null;

export function getSharedM65Engine(
  opts?: UniversalKnowledgeTraceabilityOptions
): UniversalKnowledgeTraceabilityEngine {
  if (!sharedM65Engine) {
    sharedM65Engine = new UniversalKnowledgeTraceabilityEngine({
      artifactRegistry: opts?.artifactRegistry ?? getSharedM64Registry({ db: opts?.db }),
      ...opts,
    });
  }
  return sharedM65Engine;
}
