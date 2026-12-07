/**
 * M18 recovery bridge — reuse studio recoveryHooks / SelfHealingEngine.
 */
import { attemptStudioRecovery } from "../studio/recoveryHooks.js";

export async function attemptAutopilotRecovery(opts: {
  trigger?: "stall" | "worker_stale" | "provider" | "mcp" | "ffmpeg" | "qa" | "db" | "manual";
  jobId?: string;
  workflowId?: string;
  reason?: string;
  tickId?: string;
  forceRecordOnly?: boolean;
}): Promise<{ ok: boolean; action: string; detail: Record<string, unknown> }> {
  const result = await attemptStudioRecovery({
    trigger: opts.trigger || "manual",
    jobId: opts.jobId,
    workflowId: opts.workflowId,
    reason: opts.reason || `autopilot_recovery:${opts.tickId || "unknown"}`,
    productionId: opts.tickId,
    forceRecordOnly: opts.forceRecordOnly ?? !opts.jobId,
  });
  return {
    ok: result.ok,
    action: result.action,
    detail: { ...result.detail, mocked: result.mocked, bridge: "m18" },
  };
}
