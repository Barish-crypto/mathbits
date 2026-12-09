/**
 * M6.8 Phase L — Resource Pressure Protection Engine.
 *
 * Integrates directly with M6.3 `M6ResourceScheduler` using configurable
 * thresholds + hysteresis + cooldown to prevent rapid pause/resume oscillation.
 *
 * Actions supported:
 * - Stop admitting new jobs temporarily (admission control)
 * - Reduce parallel rendering concurrency
 * - Delay GPU-heavy operations & prefer verified CPU fallback
 * - Pause low-priority jobs at safe checkpoints
 * - Release expired M6.3 allocations
 * - Alert on critical storage pressure
 */
import type { M6ResourceScheduler } from "../m6/resourceScheduler.js";
import type {
  ResourcePressureDecision,
  ResourcePressureLevel,
  ResourcePressureThresholds,
  SystemResourceSnapshot,
} from "./types.js";

export const DEFAULT_PRESSURE_THRESHOLDS: ResourcePressureThresholds = {
  cpu_high_pct: 88,
  cpu_recover_pct: 72,
  ram_high_pct: 88,
  ram_recover_pct: 74,
  disk_high_pct: 92,
  disk_recover_pct: 84,
  min_free_ram_mb: 384,
  min_free_disk_gb: 2,
  max_render_queue: 6,
  max_inference_queue: 6,
  lease_expiry_ms: 20 * 60 * 1000,
  cooldown_ms: 5000,
};

export class M68ResourceProtector {
  public thresholds: ResourcePressureThresholds;
  private currentLevel: ResourcePressureLevel = "NORMAL";
  private lastEscalationAtMs = 0;
  private lastDecision: ResourcePressureDecision | null = null;
  private syntheticOverride: {
    cpu_pct?: number;
    ram_used_pct?: number;
    free_ram_mb?: number;
    disk_used_pct?: number;
    disk_free_gb?: number;
  } | null = null;

  constructor(
    private readonly scheduler: M6ResourceScheduler,
    overrides?: Partial<ResourcePressureThresholds>
  ) {
    this.thresholds = { ...DEFAULT_PRESSURE_THRESHOLDS, ...(overrides ?? {}) };
  }

  /** Bounded non-destructive synthetic pressure hook strictly for Phase O Experiment D & unit tests. */
  setSyntheticPressure(
    override: {
      cpu_pct?: number;
      ram_used_pct?: number;
      free_ram_mb?: number;
      disk_used_pct?: number;
      disk_free_gb?: number;
    } | null
  ): void {
    this.syntheticOverride = override;
  }

  evaluate(
    snapshot: SystemResourceSnapshot,
    opts?: { nowMs?: number }
  ): ResourcePressureDecision {
    const nowMs = opts?.nowMs ?? Date.now();
    const s = snapshot.summary;
    const sched = this.scheduler.getSnapshot();

    const cpuPct = this.syntheticOverride?.cpu_pct ?? s.cpu_utilization_pct;
    const ramPct = this.syntheticOverride?.ram_used_pct ?? s.ram_used_pct;
    const freeRamMb = this.syntheticOverride?.free_ram_mb ?? s.ram_available_mb;
    const diskPct = this.syntheticOverride?.disk_used_pct ?? s.disk_used_pct;
    const freeDiskGb = this.syntheticOverride?.disk_free_gb ?? s.disk_free_gb;

    const reasons: string[] = [];
    const actions: string[] = [];

    // Reap genuinely expired leases on M6.3 scheduler if any exist
    let expiredReleased = 0;
    for (const lease of [...sched.activeJobLeases, ...sched.activeRenderLeases]) {
      const ageMs = nowMs - Date.parse(lease.acquiredAt);
      if (Number.isFinite(ageMs) && ageMs > this.thresholds.lease_expiry_ms) {
        this.scheduler.release(lease);
        expiredReleased += 1;
      }
    }
    if (expiredReleased > 0) {
      actions.push(`RELEASED_${expiredReleased}_EXPIRED_LEASES`);
      reasons.push(`Released ${expiredReleased} expired M6.3 resource lease(s)`);
    }

    // Raw pressure evaluation
    let rawLevel: ResourcePressureLevel = "NORMAL";
    const raiseTo = (lvl: ResourcePressureLevel) => {
      const rank: Record<ResourcePressureLevel, number> = {
        NORMAL: 0,
        ELEVATED: 1,
        HIGH: 2,
        CRITICAL: 3,
      };
      if (rank[lvl] > rank[rawLevel]) rawLevel = lvl;
    };

    if (cpuPct != null && cpuPct >= this.thresholds.cpu_high_pct) {
      raiseTo(cpuPct >= 95 ? "CRITICAL" : "HIGH");
      reasons.push(`CPU utilization ${cpuPct}% >= ${this.thresholds.cpu_high_pct}%`);
    }
    if (ramPct >= this.thresholds.ram_high_pct || freeRamMb < this.thresholds.min_free_ram_mb) {
      raiseTo(freeRamMb < this.thresholds.min_free_ram_mb / 2 || ramPct >= 95 ? "CRITICAL" : "HIGH");
      reasons.push(`RAM used ${ramPct}% (free ${freeRamMb}MB < ${this.thresholds.min_free_ram_mb}MB)`);
    }
    if (
      (diskPct != null && diskPct >= this.thresholds.disk_high_pct) ||
      (freeDiskGb != null && freeDiskGb < this.thresholds.min_free_disk_gb)
    ) {
      raiseTo("CRITICAL");
      reasons.push(`Disk pressure critical (used=${diskPct ?? "?"}%, free=${freeDiskGb ?? "?"}GB)`);
    }
    if (sched.queuedRenderCount >= this.thresholds.max_render_queue) {
      raiseTo("ELEVATED");
      reasons.push(`Render queue depth ${sched.queuedRenderCount} >= ${this.thresholds.max_render_queue}`);
    }

    // Hysteresis + cooldown: do not drop immediately from HIGH/CRITICAL to NORMAL until
    // cooldown elapses AND metrics fall below the lower recovery thresholds!
    const rank: Record<ResourcePressureLevel, number> = {
      NORMAL: 0,
      ELEVATED: 1,
      HIGH: 2,
      CRITICAL: 3,
    };

    let cooldownUntil: string | null = null;
    if (rank[rawLevel] >= rank[this.currentLevel]) {
      if (rank[rawLevel] > 0) this.lastEscalationAtMs = nowMs;
      this.currentLevel = rawLevel;
    } else {
      const elapsed = nowMs - this.lastEscalationAtMs;
      const cpuRecovered = cpuPct == null || cpuPct <= this.thresholds.cpu_recover_pct;
      const ramRecovered =
        ramPct <= this.thresholds.ram_recover_pct && freeRamMb >= this.thresholds.min_free_ram_mb;
      const diskRecovered =
        (diskPct == null || diskPct <= this.thresholds.disk_recover_pct) &&
        (freeDiskGb == null || freeDiskGb >= this.thresholds.min_free_disk_gb);

      if (elapsed < this.thresholds.cooldown_ms) {
        cooldownUntil = new Date(this.lastEscalationAtMs + this.thresholds.cooldown_ms).toISOString();
        reasons.push(`Hysteresis cooldown active (${Math.ceil((this.thresholds.cooldown_ms - elapsed) / 1000)}s remaining)`);
      } else if (!cpuRecovered || !ramRecovered || !diskRecovered) {
        reasons.push("Hysteresis hold: metrics have not yet dropped below recovery thresholds");
      } else {
        this.currentLevel = rawLevel;
      }
    }

    const admitNewJobs = this.currentLevel !== "CRITICAL" && this.currentLevel !== "HIGH";
    const effectiveRenders =
      this.currentLevel === "NORMAL" ? sched.config.maxConcurrentRenders : 1;
    const pauseLowPriority = this.currentLevel === "HIGH" || this.currentLevel === "CRITICAL";
    const useCpuFallback = !s.gpu_available;
    const delayGpu = !s.gpu_available || this.currentLevel !== "NORMAL";

    if (!admitNewJobs) actions.push("ADMISSION_CONTROL_HOLD_NEW_JOBS");
    if (this.currentLevel !== "NORMAL") actions.push(`CAP_CONCURRENT_RENDERS_${effectiveRenders}`);
    if (pauseLowPriority) actions.push("PAUSE_LOW_PRIORITY_AT_CHECKPOINT");
    if (useCpuFallback) actions.push("CPU_FALLBACK_VERIFIED");
    if (diskPct != null && diskPct >= this.thresholds.disk_high_pct) {
      actions.push("ALERT_CRITICAL_STORAGE_PRESSURE");
    }

    const decision: ResourcePressureDecision = {
      evaluated_at: new Date(nowMs).toISOString(),
      level: this.currentLevel,
      admit_new_jobs: admitNewJobs,
      effective_max_concurrent_renders: effectiveRenders,
      delay_gpu_operations: delayGpu,
      use_cpu_fallback: useCpuFallback,
      pause_low_priority_jobs: pauseLowPriority,
      expired_leases_released: expiredReleased,
      active_actions: actions,
      reasons,
      cooldown_active_until: cooldownUntil,
    };
    this.lastDecision = decision;
    return decision;
  }

  getLastDecision(): ResourcePressureDecision | null {
    return this.lastDecision;
  }
}
