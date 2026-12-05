/**
 * Hard $0 cost enforcement.
 * Paid / card-required providers are rejected unless COST_MODE explicitly allows them.
 */

export type CostTier = "free" | "free_local" | "free_anonymous" | "trial_credit" | "paid" | "unknown";

export type CostMode = "free_only" | "allow_trial" | "allow_paid";

export class PaidServiceRejectedError extends Error {
  readonly code = "PAID_SERVICE_REJECTED";
  constructor(public readonly providerId: string, message?: string) {
    super(
      message ||
        `Provider "${providerId}" is paid/unknown-cost and COST_MODE forbids it (budget $0).`
    );
    this.name = "PaidServiceRejectedError";
  }
}

export function resolveCostMode(env: NodeJS.ProcessEnv = process.env): CostMode {
  const raw = (env.COST_MODE || "free_only").trim().toLowerCase();
  if (raw === "allow_paid") return "allow_paid";
  if (raw === "allow_trial") return "allow_trial";
  return "free_only";
}

export function isCostTierAllowed(tier: CostTier, mode: CostMode = resolveCostMode()): boolean {
  switch (tier) {
    case "free":
    case "free_local":
    case "free_anonymous":
      return true;
    case "trial_credit":
      return mode === "allow_trial" || mode === "allow_paid";
    case "paid":
    case "unknown":
      return mode === "allow_paid";
    default:
      return false;
  }
}

export function assertCostAllowed(providerId: string, tier: CostTier, mode?: CostMode): void {
  const m = mode ?? resolveCostMode();
  if (!isCostTierAllowed(tier, m)) {
    throw new PaidServiceRejectedError(providerId);
  }
}
