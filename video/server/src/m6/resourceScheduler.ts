/**
 * M6 Phase D — Central Resource Scheduler.
 *
 * Uses REAL measured host CPU cores and RAM (`node:os`) to bound concurrency,
 * schedule jobs with priority + fair aging, apply backpressure when queue depth
 * or memory thresholds are exceeded, and release leases cleanly on completion
 * or cancellation. Never claims GPU acceleration when running on CPU.
 */
import crypto from "node:crypto";
import os from "node:os";
import type {
  M6HostResourceSnapshot,
  M6JobPriority,
  M6ResourceBudgetConfig,
  M6ResourceLease,
  M6SchedulerSnapshot,
} from "./types.js";

const PRIORITY_WEIGHT: Record<M6JobPriority, number> = {
  urgent: 4,
  high: 3,
  normal: 2,
  low: 1,
};

interface Waiter {
  jobId: string;
  kind: "job" | "render";
  priority: M6JobPriority;
  enqueuedAtMs: number;
  resolve: (lease: M6ResourceLease) => void;
  reject: (err: Error) => void;
}

export function measureHostResources(): M6HostResourceSnapshot {
  const totalRamMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeRamMb = Math.round(os.freemem() / (1024 * 1024));
  const processRssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
  return {
    capturedAt: new Date().toISOString(),
    cpuCores: Math.max(1, os.cpus().length),
    totalRamMb,
    freeRamMb,
    usedRamMb: Math.max(0, totalRamMb - freeRamMb),
    processRssMb,
    gpuAvailable: false,
    gpuNote: "CPU-only local execution; GPU acceleration UNSUPPORTED",
  };
}

export class M6ResourceScheduler {
  public readonly config: M6ResourceBudgetConfig;
  private activeJobLeases = new Map<string, M6ResourceLease>();
  private activeRenderLeases = new Map<string, M6ResourceLease>();
  private jobQueue: Waiter[] = [];
  private renderQueue: Waiter[] = [];
  private totalCompletedLeases = 0;
  private totalRejectedBackpressure = 0;

  constructor(config?: Partial<M6ResourceBudgetConfig>) {
    const host = measureHostResources();
    // Bounded safe defaults derived from actual host CPU cores & RAM
    const safeDefaultJobs = Math.max(1, Math.min(3, Math.floor(host.cpuCores / 2)));
    const safeDefaultRenders = host.cpuCores >= 8 && host.freeRamMb >= 4096 ? 2 : 1;
    this.config = {
      maxConcurrentJobs: config?.maxConcurrentJobs ?? safeDefaultJobs,
      maxConcurrentRenders: config?.maxConcurrentRenders ?? safeDefaultRenders,
      maxQueueDepth: config?.maxQueueDepth ?? 16,
      minFreeRamMb: config?.minFreeRamMb ?? 256,
    };
  }

  getSnapshot(): M6SchedulerSnapshot {
    return {
      config: { ...this.config },
      host: measureHostResources(),
      activeJobLeases: Array.from(this.activeJobLeases.values()),
      activeRenderLeases: Array.from(this.activeRenderLeases.values()),
      queuedJobCount: this.jobQueue.length,
      queuedRenderCount: this.renderQueue.length,
      totalCompletedLeases: this.totalCompletedLeases,
      totalRejectedBackpressure: this.totalRejectedBackpressure,
    };
  }

  private sortFairPriority(queue: Waiter[]): void {
    const now = Date.now();
    // Priority + starvation-preventing aging (+1 effective priority per 30s waited)
    const effectiveScore = (w: Waiter) => PRIORITY_WEIGHT[w.priority] + (now - w.enqueuedAtMs) / 30000;
    queue.sort((a, b) => effectiveScore(b) - effectiveScore(a));
  }

  async acquire(jobId: string, kind: "job" | "render", priority: M6JobPriority = "normal"): Promise<M6ResourceLease> {
    const activeMap = kind === "job" ? this.activeJobLeases : this.activeRenderLeases;
    const queue = kind === "job" ? this.jobQueue : this.renderQueue;
    const limit = kind === "job" ? this.config.maxConcurrentJobs : this.config.maxConcurrentRenders;

    const host = measureHostResources();
    if (host.freeRamMb < this.config.minFreeRamMb) {
      this.totalRejectedBackpressure++;
      throw new Error(
        `Backpressure: free RAM ${host.freeRamMb}MB below minimum ${this.config.minFreeRamMb}MB for ${kind} lease`
      );
    }

    if (activeMap.size < limit) {
      const lease: M6ResourceLease = {
        leaseId: `lease-${kind}-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        jobId,
        kind,
        priority,
        acquiredAt: new Date().toISOString(),
        waitMs: 0,
      };
      activeMap.set(lease.leaseId, lease);
      return lease;
    }

    if (queue.length >= this.config.maxQueueDepth) {
      this.totalRejectedBackpressure++;
      throw new Error(`Backpressure: ${kind} queue full (${queue.length}/${this.config.maxQueueDepth})`);
    }

    return new Promise<M6ResourceLease>((resolve, reject) => {
      queue.push({ jobId, kind, priority, enqueuedAtMs: Date.now(), resolve, reject });
      this.sortFairPriority(queue);
    });
  }

  release(lease: M6ResourceLease): void {
    const activeMap = lease.kind === "job" ? this.activeJobLeases : this.activeRenderLeases;
    const queue = lease.kind === "job" ? this.jobQueue : this.renderQueue;
    const limit = lease.kind === "job" ? this.config.maxConcurrentJobs : this.config.maxConcurrentRenders;

    if (activeMap.delete(lease.leaseId)) {
      this.totalCompletedLeases++;
    }

    while (activeMap.size < limit && queue.length > 0) {
      this.sortFairPriority(queue);
      const next = queue.shift()!;
      const nextLease: M6ResourceLease = {
        leaseId: `lease-${next.kind}-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
        jobId: next.jobId,
        kind: next.kind,
        priority: next.priority,
        acquiredAt: new Date().toISOString(),
        waitMs: Date.now() - next.enqueuedAtMs,
      };
      activeMap.set(nextLease.leaseId, nextLease);
      next.resolve(nextLease);
    }
  }

  cancelQueuedForJob(jobId: string): number {
    let removed = 0;
    for (const q of [this.jobQueue, this.renderQueue]) {
      for (let i = q.length - 1; i >= 0; i--) {
        if (q[i]!.jobId === jobId) {
          const [w] = q.splice(i, 1);
          w!.reject(new Error(`Cancelled queued ${w!.kind} lease for job ${jobId}`));
          removed++;
        }
      }
    }
    return removed;
  }
}
