/**
 * M6.6 — Multi-Job Autonomous Execution Engine Public Exports.
 */
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { getSharedM64Registry } from "../m64/index.js";
import { getSharedM65Engine } from "../m65/index.js";
import { MultiJobAutonomousEngine, type MultiJobEngineOptions } from "./multiJobEngine.js";

export * from "./types.js";
export * from "./dbAdapter.js";
export * from "./fairScheduler.js";
export * from "./multiJobEngine.js";

let sharedM66: MultiJobAutonomousEngine | null = null;

export function getSharedM66Engine(
  opts?: Partial<MultiJobEngineOptions> & { db?: DatabaseSync }
): MultiJobAutonomousEngine {
  if (opts?.db) {
    const m6Root = path.resolve(process.cwd(), "outputs", "m6");
    return new MultiJobAutonomousEngine({
      db: opts.db,
      controlPlane: opts.controlPlane ?? new M6JobControlPlane(m6Root),
      artifactRegistry: opts.artifactRegistry ?? getSharedM64Registry({ db: opts.db }),
      traceabilityEngine: opts.traceabilityEngine ?? getSharedM65Engine({ db: opts.db }),
      concurrencyLimits: opts.concurrencyLimits,
      defaultPolicy: opts.defaultPolicy,
    });
  }
  if (!sharedM66) {
    const m6Root = path.resolve(process.cwd(), "outputs", "m6");
    sharedM66 = new MultiJobAutonomousEngine({
      controlPlane: new M6JobControlPlane(m6Root),
      artifactRegistry: getSharedM64Registry(),
      traceabilityEngine: getSharedM65Engine(),
    });
  }
  return sharedM66;
}
