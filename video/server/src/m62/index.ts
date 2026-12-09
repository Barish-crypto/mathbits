/**
 * M6.2 — Universal Workflow Engine Public Exports & Default Runtime Builder.
 *
 * Reuses M6.1 `M6JobControlPlane`, `M6ArtifactRegistry`, and `M6ResourceScheduler`
 * directly without duplicating any Job Control Plane logic.
 */
import path from "node:path";
import { M6ArtifactRegistry } from "../m6/artifactRegistry.js";
import { M6JobControlPlane } from "../m6/jobControlPlane.js";
import { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import { registerRealProductionHandlers } from "./handlers.js";
import { M62_WORKFLOW_TEMPLATES, REUSABLE_SUBWORKFLOWS } from "./templates.js";
import { UniversalWorkflowEngine } from "./workflowEngine.js";

export * from "./types.js";
export * from "./conditionEvaluator.js";
export * from "./dagValidator.js";
export * from "./executionStore.js";
export * from "./workflowEngine.js";
export * from "./templates.js";
export * from "./handlers.js";

const DEFAULT_M6_ROOT = path.resolve(process.cwd(), "outputs", "m6");

let sharedRuntime: {
  controlPlane: M6JobControlPlane;
  artifacts: M6ArtifactRegistry;
  scheduler: M6ResourceScheduler;
  engine: UniversalWorkflowEngine;
} | null = null;

export function createM62WorkflowRuntime(opts?: {
  m6RootDir?: string;
  controlPlane?: M6JobControlPlane;
  artifacts?: M6ArtifactRegistry;
  scheduler?: M6ResourceScheduler;
}) {
  const rootDir = opts?.m6RootDir ?? DEFAULT_M6_ROOT;
  const controlPlane = opts?.controlPlane ?? new M6JobControlPlane(rootDir);
  const artifacts = opts?.artifacts ?? new M6ArtifactRegistry(rootDir);
  const scheduler = opts?.scheduler ?? new M6ResourceScheduler();
  const engine = new UniversalWorkflowEngine({
    m6RootDir: rootDir,
    controlPlane,
    artifacts,
    scheduler,
  });

  for (const sub of REUSABLE_SUBWORKFLOWS) {
    engine.registerDefinition(sub);
  }
  for (const tpl of M62_WORKFLOW_TEMPLATES) {
    engine.registerDefinition(tpl.definition);
  }
  registerRealProductionHandlers(engine);

  return { controlPlane, artifacts, scheduler, engine };
}

export function getSharedM62WorkflowRuntime() {
  if (!sharedRuntime) {
    sharedRuntime = createM62WorkflowRuntime();
  }
  return sharedRuntime;
}
