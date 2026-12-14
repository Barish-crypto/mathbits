/**
 * Legacy sub-router 7 — Autonomous Studio / Creator / Distribution / BI /
 * Autopilot. Surviving surface: the daily scheduler resume backed by the
 * real QuotaStore daily window. Distribution/autopilot engines were
 * pruned; their paths 404 rather than fabricate state.
 */
import type { LegacyApiSubRouterModule } from "./types.js";
import { bodyRecord, send } from "./shared.js";
import { finiteOr } from "../../utils/finiteNumber.js";
import { QuotaStore } from "../../providers/quotaStore.js";

export const autonomousSubRouter: LegacyApiSubRouterModule = {
  id: "legacy-autonomous",
  domain: "autonomous_studio_creator_distribution_bi_autopilot",
  handler: async (ctx) => {
    const { method, path } = ctx;

    if (method === "POST" && path === "/api/scheduler/daily/resume") {
      const body = bodyRecord(ctx);
      // Garbage extendBy ("nope", NaN) coerces to 0 — resume without
      // silently inflating the daily target.
      const extendedBy = Math.max(0, Math.floor(finiteOr(body.extendBy, 0)));
      const quota = new QuotaStore(process.env.DATABASE_PATH);
      if (extendedBy > 0) {
        quota.extendDailyTarget(extendedBy);
      } else {
        quota.ensureDailyRow();
        quota.setDailyPaused(false);
      }
      const plan = {
        ...quota.getDailyOutput(),
        remaining: quota.getEffectiveRemaining(),
        inFlight: QuotaStore.getInFlightProduces(),
      };
      return send(ctx, 200, { extendedBy, plan });
    }

    return false;
  },
};
