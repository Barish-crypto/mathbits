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
 *
 * The M8.11 prune (f134a69) deleted the handler modules and left this
 * registry empty, so every legacy /api/* call 404'd and callers bound
 * undefined ids into SQLite. Handlers are restored here on surviving
 * modules only; domains whose engines were pruned (studio, distribution,
 * knowledge-graph/teacher, M4.5/M5, M6.1–M6.8) claim no endpoints and
 * fall through to the facade 404 instead of fabricating data.
 */
import type { LegacyApiRouteContext, LegacyApiSubRouterModule } from "./types.js";
import { coreOpsSubRouter } from "./coreOpsRoutes.js";
import { m43SubRouter } from "./m43Routes.js";
import { m6SubRouter } from "./m6Routes.js";
import { freeProduceSubRouter } from "./freeProduceRoutes.js";
import { knowledgeSubRouter } from "./knowledgeRoutes.js";
import { studioSubRouter } from "./studioRoutes.js";
import { autonomousSubRouter } from "./autonomousRoutes.js";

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
  coreOpsSubRouter,
  m43SubRouter,
  m6SubRouter,
  freeProduceSubRouter,
  knowledgeSubRouter,
  studioSubRouter,
  autonomousSubRouter,
];

export async function dispatchLegacyApiSubRouters(ctx: LegacyApiRouteContext): Promise<boolean> {
  for (const subRouter of LEGACY_API_SUB_ROUTERS) {
    const handled = await subRouter.handler(ctx);
    if (handled) return true;
  }
  return false;
}
