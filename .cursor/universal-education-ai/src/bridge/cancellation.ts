import type { BridgeHostCapabilities, BridgeTaskRecord } from "./bridge-types.js";

export interface CancelOutcome {
  ok: boolean;
  reason: string;
  cancellation_supported: boolean;
  record_updated: boolean;
}

/**
 * Cancel if host supports it; otherwise report limitation without lying.
 */
export async function requestCancellation(opts: {
  record: BridgeTaskRecord;
  caps: BridgeHostCapabilities;
  hostCancel?: (host_run_id: string) => Promise<{ ok: boolean; reason?: string }>;
}): Promise<CancelOutcome> {
  opts.record.cancel_requested = true;

  if (opts.caps.canCancelTask !== true) {
    return {
      ok: false,
      reason:
        opts.caps.canCancelTask === "unknown"
          ? "Cancellation support UNKNOWN for this host"
          : "Cancellation UNSUPPORTED on this host",
      cancellation_supported: false,
      record_updated: true,
    };
  }

  if (!opts.record.host_run_id) {
    opts.record.status = "CANCELLED";
    return {
      ok: true,
      reason: "Cancelled before host_run_id assigned",
      cancellation_supported: true,
      record_updated: true,
    };
  }

  if (!opts.hostCancel) {
    return {
      ok: false,
      reason: "Host reports canCancelTask but no cancel function provided",
      cancellation_supported: true,
      record_updated: true,
    };
  }

  const res = await opts.hostCancel(opts.record.host_run_id);
  if (res.ok) {
    opts.record.status = "CANCELLED";
    opts.record.completed_at = new Date().toISOString();
  }
  return {
    ok: res.ok,
    reason: res.reason || (res.ok ? "Cancelled" : "Host cancel failed"),
    cancellation_supported: true,
    record_updated: res.ok,
  };
}
