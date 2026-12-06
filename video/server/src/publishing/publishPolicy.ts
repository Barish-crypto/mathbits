/**
 * Pure publish dry-run policy — free_only / explicit flags never hit TikTok/platforms.
 * Fail-closed: unknown cost modes dry-run; only explicit allowlist may go live.
 */

/** Cost modes that may attempt a real publish (still blocked by dryRun / PUBLISH_DRY_RUN). */
export const LIVE_PUBLISH_COST_MODES = new Set(["allow_paid", "paid"]);

export function shouldDryRunPublish(opts: {
  dryRun?: boolean;
  costMode?: string;
  publishDryRunEnv?: string;
}): { dryRun: boolean; reason: string } {
  if (opts.dryRun === true) {
    return { dryRun: true, reason: "dryRun=true — no TikTok/social publish" };
  }
  const flag = (opts.publishDryRunEnv || "").trim().toLowerCase();
  if (flag === "true" || flag === "1" || flag === "yes") {
    return { dryRun: true, reason: "PUBLISH_DRY_RUN — no TikTok/social publish" };
  }
  const cost = (opts.costMode || "free_only").trim().toLowerCase();
  if (LIVE_PUBLISH_COST_MODES.has(cost)) {
    return { dryRun: false, reason: "" };
  }
  // free_only, empty, typos, unknown → never TikTok
  return {
    dryRun: true,
    reason: `COST_MODE=${cost || "free_only"} — no TikTok/social publish`,
  };
}
