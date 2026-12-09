/**
 * M6.7 — Universal Production Template & Workflow Intelligence Engine Exports.
 */
import type { DatabaseSync } from "node:sqlite";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { getSharedM66Engine } from "../m66/index.js";
import { UniversalTemplateEngine, type UniversalTemplateEngineOptions } from "./templateEngine.js";

export * from "./types.js";
export * from "./dbAdapter.js";
export * from "./components.js";
export * from "./validationEngine.js";
export * from "./templateLibrary.js";
export * from "./templateEngine.js";

let sharedM67: UniversalTemplateEngine | null = null;

export function getSharedM67Engine(
  opts?: Partial<UniversalTemplateEngineOptions> & { db?: DatabaseSync }
): UniversalTemplateEngine {
  if (opts?.db) {
    return new UniversalTemplateEngine({
      db: opts.db,
      artifactRegistry: opts.artifactRegistry ?? getSharedM64Registry({ db: opts.db }),
      traceabilityEngine: opts.traceabilityEngine ?? getSharedM65Engine({ db: opts.db }),
      multiJobEngine: opts.multiJobEngine ?? getSharedM66Engine({ db: opts.db }),
      seedLibrary: opts.seedLibrary,
    });
  }
  if (!sharedM67) {
    sharedM67 = new UniversalTemplateEngine({
      artifactRegistry: getSharedM64Registry(),
      traceabilityEngine: getSharedM65Engine(),
      multiJobEngine: getSharedM66Engine(),
    });
  }
  return sharedM67;
}
