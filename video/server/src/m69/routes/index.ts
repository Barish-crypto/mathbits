/**
 * M6.9 Unified API v1 Sub-Router Registry.
 *
 * Ordered domain sub-routers cleanly isolate platform concerns:
 * 1. Platform Meta, Auth & Create Capabilities
 * 2. M7.1–M7.10 Intelligence Engines
 * 3. Unified Jobs, Batches & Workflow Control Plane
 * 4. Artifacts, Knowledge Traceability, Templates, Observability & SSE Events
 * 5. M8.1–M8.6 Interactive Visualization, Simulation & STEM Labs
 * 6. M8.7–M8.11 Experience Composer, Quality Engine, Exporter & Autonomous Creators
 */
import { platformMetaSubRouter } from "./platformMetaRoutes.js";
import { intelligenceSubRouter } from "./intelligenceRoutes.js";
import { jobsBatchesWorkflowsSubRouter } from "./jobsBatchesWorkflowsRoutes.js";
import { artifactsKnowledgeObservabilitySubRouter } from "./artifactsKnowledgeObservabilityRoutes.js";
import { experienceCreatorSubRouter } from "./experienceCreatorRoutes.js";
import { interactiveLabsSubRouter } from "./interactiveLabsRoutes.js";
import type { M69RouteContext, M69SubRouterModule } from "./types.js";

export type {
  M69ApiRequest,
  M69ApiResponse,
  M69RouteContext,
  M69SendErr,
  M69SendOk,
  M69SubRouterHandler,
  M69SubRouterModule,
} from "./types.js";
export {
  deriveVerificationMatrix,
  mapHttpStatusToErrorCode,
  requireMutatorRole,
} from "./types.js";

export const M69_SUB_ROUTERS: readonly M69SubRouterModule[] = [
  platformMetaSubRouter,
  intelligenceSubRouter,
  jobsBatchesWorkflowsSubRouter,
  artifactsKnowledgeObservabilitySubRouter,
  interactiveLabsSubRouter,
  experienceCreatorSubRouter,
];

export async function dispatchM69SubRouters(ctx: M69RouteContext): Promise<boolean> {
  for (const subRouter of M69_SUB_ROUTERS) {
    const handled = await subRouter.handler(ctx);
    if (handled) return true;
  }
  return false;
}
