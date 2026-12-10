/**
 * Legacy API Router (/api/*) Domain Sub-Router Registry.
 *
 * Ordered domain sub-routers isolate concerns cleanly:
 * 1. Core Ops, Auth, Stats, Jobs, Workflows, Render, Publishing & Providers
 * 2. M4.3, M4.5 & M5 Educational Video Pipelines
 * 3. M6.1–M6.8 Platform Control Plane, Unified Create & Observability
 * 4. Free-Produce Pipeline, Brands, Visual, Audio & Content
 * 5. M30.1–M30.4 Knowledge, Research, Graph, AI Teacher, Prompts & Analysis
 * 6. Virtual Studio, Production QA, Creative, Strategy, Continuity, Cinematic & Learning
 * 7. Autonomous Studio, Creator Studio, Distribution, BI & Autopilot
 */
import { coreOpsJobsSubRouter } from "./coreOpsJobsRoutes.js";
import { creatorGrowthSubRouter } from "./creatorGrowthRoutes.js";
import { freePipelineMediaSubRouter } from "./freePipelineMediaRoutes.js";
import { knowledgeTeacherSubRouter } from "./knowledgeTeacherRoutes.js";
import { m4m5PipelineSubRouter } from "./m4m5PipelineRoutes.js";
import { m6PlatformSubRouter } from "./m6PlatformRoutes.js";
import { studioCreativeSubRouter } from "./studioCreativeRoutes.js";
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";

export type {
  ApiRequest,
  ApiResponse,
  LegacyApiRouteContext,
  LegacyApiSubRouterHandler,
  LegacyApiSubRouterModule,
} from "./types.js";
export {
  VALID_PLATFORMS,
  httpStatusFromError,
  opsActorFromRequest,
} from "./types.js";

export const LEGACY_API_SUB_ROUTERS: readonly LegacyApiSubRouterModule[] = [
  coreOpsJobsSubRouter,
  m4m5PipelineSubRouter,
  m6PlatformSubRouter,
  freePipelineMediaSubRouter,
  knowledgeTeacherSubRouter,
  studioCreativeSubRouter,
  creatorGrowthSubRouter,
];

export async function dispatchLegacyApiSubRouters(ctx: LegacyApiRouteContext): Promise<boolean> {
  for (const subRouter of LEGACY_API_SUB_ROUTERS) {
    const handled = await subRouter.handler(ctx);
    if (handled) return true;
  }
  return false;
}
