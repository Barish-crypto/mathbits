/**
 * M6.4 — Universal Artifact Registry Barrel Exports & Shared Runtime Singleton.
 */
import path from "node:path";
import { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { UniversalArtifactRegistry, type UniversalArtifactRegistryOptions } from "./registry.js";

export * from "./types.js";
export * from "./integrityAndMedia.js";
export * from "./storageAdapters.js";
export * from "./dbAdapter.js";
export * from "./dependencyGraph.js";
export * from "./registry.js";

let sharedRegistry: UniversalArtifactRegistry | null = null;

export function getSharedM64Registry(opts?: UniversalArtifactRegistryOptions): UniversalArtifactRegistry {
  if (!sharedRegistry) {
    sharedRegistry = new UniversalArtifactRegistry({
      storageRootDir: opts?.storageRootDir ?? path.resolve(process.cwd(), "outputs", "m64_artifacts"),
      allowedProjectRootDir: opts?.allowedProjectRootDir ?? path.resolve(process.cwd(), "outputs"),
      scheduler: opts?.scheduler ?? new M6ResourceScheduler(),
      ...opts,
    });
  }
  return sharedRegistry;
}
