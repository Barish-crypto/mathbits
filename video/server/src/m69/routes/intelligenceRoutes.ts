/**
 * M6.9 Sub-Router 2 — M7.1–M7.10 Intelligence Engines.
 *
 * The M7 engines (research, reasoning, explanations, visual-director,
 * narrative, audio-intelligence, educational-quality,
 * production-intelligence) were deleted in the M8.11 prune (f134a69); no
 * surviving module implements them. This sub-router claims those prefixes
 * only to answer an intentional 503 DEPENDENCY_UNAVAILABLE instead of
 * fabricating engine output or letting the paths fall through as unknown
 * routes. Restore real handlers here if the engines return.
 */
import type { M69SubRouterModule } from "./types.js";

const PRUNED_PREFIXES = [
  "/api/v1/research/",
  "/api/v1/reasoning/",
  "/api/v1/explanations/",
  "/api/v1/visual-director/",
  "/api/v1/narrative/",
  "/api/v1/audio-intelligence/",
  "/api/v1/educational-quality/",
  "/api/v1/production-intelligence/",
];

export const intelligenceSubRouter: M69SubRouterModule = {
  id: "m69.routes.intelligence-m7",
  domain: "intelligence_m7",
  handler: async (ctx) => {
    if (!PRUNED_PREFIXES.some((p) => ctx.path.startsWith(p))) return false;
    ctx.sendErr(
      "DEPENDENCY_UNAVAILABLE",
      "M7 intelligence engines were pruned from this build; endpoint is intentionally unavailable",
      { method: ctx.method, path: ctx.path }
    );
    return true;
  },
};
