/**
 * M18 recovery hooks for Autonomous Studio — reuse SelfHealingEngine; no competing scheduler.
 */
export interface StudioHealResult {
  ok: boolean;
  action: string;
  mocked: boolean;
  detail: Record<string, unknown>;
}

export async function attemptStudioRecovery(opts: {
  trigger: "stall" | "worker_stale" | "provider" | "mcp" | "ffmpeg" | "qa" | "db" | "manual";
  jobId?: string;
  workflowId?: string;
  reason?: string;
  productionId?: string;
  /** Tests may force record-only path. */
  forceRecordOnly?: boolean;
}): Promise<StudioHealResult> {
  if (opts.forceRecordOnly || !opts.jobId) {
    return {
      ok: true,
      action: "record_only",
      mocked: false,
      detail: {
        reason: opts.reason || "studio_conflict",
        productionId: opts.productionId,
        note: "No jobId — studio recorded conflict without claiming job recovery",
      },
    };
  }

  try {
    const { SelfHealingEngine } = await import("../ops/selfHealingEngine.js");
    const healer = new SelfHealingEngine();
    const result = await healer.heal({
      trigger: opts.trigger,
      jobId: opts.jobId,
      workflowId: opts.workflowId,
      reason: opts.reason || `studio_recovery:${opts.productionId || "unknown"}`,
      idempotencyKey: opts.productionId
        ? `studio:${opts.productionId}:${opts.trigger}`
        : undefined,
    });
    return {
      ok: result.ok,
      action: result.action,
      mocked: result.mocked,
      detail: { ...result.detail, productionId: opts.productionId },
    };
  } catch (err) {
    return {
      ok: false,
      action: "record_only",
      mocked: false,
      detail: {
        error: err instanceof Error ? err.message : String(err),
        productionId: opts.productionId,
      },
    };
  }
}
