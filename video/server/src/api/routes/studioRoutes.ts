/**
 * Legacy sub-router 6 — Virtual Studio / QA / Creative / Strategy /
 * Continuity / Cinematic / Learning.
 *
 * Those modules were deleted in the M8.11 prune (f134a69) and have no
 * surviving implementation to restore from. The domain stays registered
 * so the facade contract (7 sub-routers) is explicit, but it claims no
 * endpoints: unknown studio paths fall through to the facade 404 instead
 * of returning fabricated studio data.
 */
import type { LegacyApiSubRouterModule } from "./types.js";

export const studioSubRouter: LegacyApiSubRouterModule = {
  id: "legacy-studio",
  domain: "virtual_studio_qa_creative_strategy_continuity_cinematic_learning",
  handler: async () => false,
};
