/**
 * Pure publish dry-run policy — free_only / explicit flags never hit TikTok/platforms.
 */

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
  if (cost === "free_only" || cost === "") {
    return { dryRun: true, reason: "COST_MODE=free_only — no TikTok/social publish" };
  }
  return { dryRun: false, reason: "" };
}
