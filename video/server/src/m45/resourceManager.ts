/**
 * M4.5 Phase M — Resource & Cost Intelligence Tracker.
 *
 * Enforces FREE / LOCAL-FIRST budgets by default:
 * - Never allows silent paid providers (`allowPaidProviders: false`, `paidProviderCalls: 0`).
 * - Tracks real CPU wall time, peak Node RSS memory, render durations, asset sizes,
 *   frame counts, cache reuse hits, and refinement iterations.
 * - Never reports estimated GPU usage as actual GPU usage (`gpuUsed: false`, `gpuTimeMs: null`).
 */
import type { M45ResourceBudget, M45ResourceUsage } from "./types.js";

export const DEFAULT_M45_RESOURCE_BUDGET: M45ResourceBudget = {
  freeLocalOnly: true,
  allowPaidProviders: false,
  maxVariants: 3,
  maxRefinementIterations: 2,
  maxTotalRenderMs: 300_000, // 5 minutes ceiling per multi-variant job
  maxMemoryMb: 2048,
};

export class M45ResourceTracker {
  public readonly budget: M45ResourceBudget;
  private readonly startedAtMs: number;
  private totalRenderMs = 0;
  private peakMemMb = 0;
  private totalAssetBytes = 0;
  private renderedFrames = 0;
  private cachedFrames = 0;
  private refinementIterations = 0;
  private variantsRendered = 0;
  private paidProviderCalls = 0;
  private readonly notes: string[] = [];

  constructor(overrides?: Partial<M45ResourceBudget>) {
    this.budget = {
      ...DEFAULT_M45_RESOURCE_BUDGET,
      ...overrides,
      // Safety lock: never silently enable paid providers
      allowPaidProviders: false,
      freeLocalOnly: true,
    };
    this.startedAtMs = Date.now();
    this.sampleMemory();
  }

  sampleMemory(): void {
    const rssMb = Math.round(process.memoryUsage().rss / (1024 * 1024));
    if (rssMb > this.peakMemMb) this.peakMemMb = rssMb;
  }

  remainingRenderMs(): number {
    return Math.max(0, this.budget.maxTotalRenderMs - this.totalRenderMs);
  }

  canRenderAnotherVariant(): boolean {
    if (this.variantsRendered >= this.budget.maxVariants) {
      this.notes.push(`Variant limit reached (${this.variantsRendered}/${this.budget.maxVariants})`);
      return false;
    }
    if (this.remainingRenderMs() <= 0) {
      this.notes.push(`Render time budget exhausted (${this.totalRenderMs}ms >= ${this.budget.maxTotalRenderMs}ms)`);
      return false;
    }
    return true;
  }

  recordRender(opts: {
    durationMs: number;
    renderedFrames: number;
    cachedFrames?: number;
    assetBytes?: number;
    isRefinement?: boolean;
  }): void {
    this.totalRenderMs += Math.max(0, opts.durationMs);
    this.renderedFrames += Math.max(0, opts.renderedFrames);
    this.cachedFrames += Math.max(0, opts.cachedFrames ?? 0);
    this.totalAssetBytes += Math.max(0, opts.assetBytes ?? 0);
    if (opts.isRefinement) this.refinementIterations++;
    else this.variantsRendered++;
    this.sampleMemory();
  }

  addNote(note: string): void {
    this.notes.push(note);
  }

  snapshot(): M45ResourceUsage {
    this.sampleMemory();
    const totalFrames = this.renderedFrames + this.cachedFrames;
    const cacheHitRate = totalFrames > 0 ? Number((this.cachedFrames / totalFrames).toFixed(3)) : 0;
    const budgetExceeded =
      this.totalRenderMs > this.budget.maxTotalRenderMs ||
      this.peakMemMb > this.budget.maxMemoryMb ||
      this.paidProviderCalls > 0;

    return {
      cpuWallTimeMs: Date.now() - this.startedAtMs,
      gpuTimeMs: null, // CPU software rendering — never fabricate GPU metrics
      gpuUsed: false,
      peakMemoryMb: this.peakMemMb,
      totalRenderDurationMs: this.totalRenderMs,
      totalAssetBytes: this.totalAssetBytes,
      renderedFrames: this.renderedFrames,
      cachedFrames: this.cachedFrames,
      cacheHitRate,
      refinementIterations: this.refinementIterations,
      variantsRendered: this.variantsRendered,
      paidProviderCalls: this.paidProviderCalls,
      budgetExceeded,
      budgetNotes: [...this.notes],
    };
  }
}
