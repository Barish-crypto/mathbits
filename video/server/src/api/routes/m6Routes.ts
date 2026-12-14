/**
 * Legacy sub-router 3 — M6 control plane / create / observability.
 * The M6.1–M6.8 engines were pruned; what remains honest here is the
 * backward-compat surface backed by surviving registries + health probe.
 * Versioned platform API lives under /api/v1 (M6.9 router).
 */
import type { LegacyApiSubRouterModule } from "./types.js";
import { send } from "./shared.js";
import { listM43DomainCapabilities } from "../../m43/domainAdapter.js";
import { listBrandSummaries } from "../../content/brands/registry.js";
import { resolveCostMode } from "../../providers/costPolicy.js";
import { checkHealth } from "../../security/healthCheck.js";

export const m6SubRouter: LegacyApiSubRouterModule = {
  id: "legacy-m6-control-plane",
  domain: "m6_control_plane_create_observability",
  handler: async (ctx) => {
    const { method, path } = ctx;

    if (method === "GET" && path === "/api/create/capabilities") {
      return send(ctx, 200, {
        domains: listM43DomainCapabilities(),
        brands: listBrandSummaries(),
        costMode: resolveCostMode(),
        createPath: "/api/v1/autonomous-creator/create",
      });
    }

    if (method === "GET" && path === "/api/m6/observability/health") {
      const health = checkHealth();
      return send(ctx, 200, { overall_status: health.status, ...health });
    }

    return false;
  },
};
