/**
 * M5 Phase H — Evidence-Based Strategy Optimization Engine.
 *
 * Separates `production` vs `experimental` strategy lanes, runs controlled
 * baseline-vs-candidate comparisons, enforces minimum sample sufficiency
 * (NEVER auto-promotes after 1 lucky run!), detects regressions, and supports
 * versioned promotion and instant rollback.
 */
import crypto from "node:crypto";
import type { M5ControlledExperiment, M5StrategyVersion } from "./types.js";

export class M5StrategyRegistry {
  private productionHistory: M5StrategyVersion[];
  private experimentalStrategies: M5StrategyVersion[];
  private experiments: M5ControlledExperiment[] = [];

  constructor() {
    const initial: M5StrategyVersion = {
      strategyId: "strat-prod-v1",
      version: 1,
      lane: "production",
      name: "M5 Baseline Production Strategy (FREE/LOCAL-FIRST)",
      config: {
        defaultVariants: ["scientific", "cinematic"],
        targetDurationSec: 52,
        cameraIntensity: 0.9,
        motionBoost: 1.0,
        maxRefinementIterations: 1,
      },
      createdAt: new Date().toISOString(),
    };
    this.productionHistory = [initial];
    this.experimentalStrategies = [];
  }

  getActiveProductionStrategy(): M5StrategyVersion {
    return this.productionHistory[this.productionHistory.length - 1]!;
  }

  listProductionHistory(): M5StrategyVersion[] {
    return [...this.productionHistory];
  }

  listExperimentalStrategies(): M5StrategyVersion[] {
    return [...this.experimentalStrategies];
  }

  listExperiments(): M5ControlledExperiment[] {
    return [...this.experiments];
  }

  proposeExperimentalStrategy(
    name: string,
    configPatch: Partial<M5StrategyVersion["config"]>
  ): M5StrategyVersion {
    const active = this.getActiveProductionStrategy();
    const strat: M5StrategyVersion = {
      strategyId: `strat-exp-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      version: active.version + 1,
      lane: "experimental",
      name,
      config: { ...active.config, ...configPatch },
      createdAt: new Date().toISOString(),
    };
    this.experimentalStrategies.push(strat);
    return strat;
  }

  /**
   * Run a controlled comparison between active production strategy and an
   * experimental candidate using paired numeric metric observations.
   * Requires `minRequiredSamples` (default 3) and zero regression before PROMOTE.
   */
  evaluateControlledExperiment(opts: {
    candidateStrategyId: string;
    evaluationMetric: string;
    baselineSamples: number[];
    candidateSamples: number[];
    minRequiredSamples?: number;
    minImprovementDelta?: number;
    regressionDetected?: boolean;
  }): M5ControlledExperiment {
    const baseline = this.getActiveProductionStrategy();
    const minReq = Math.max(3, opts.minRequiredSamples ?? 3);
    const minDelta = opts.minImprovementDelta ?? 1.5;
    const n = Math.min(opts.baselineSamples.length, opts.candidateSamples.length);

    const mean = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const baseMean = Number(mean(opts.baselineSamples).toFixed(3));
    const candMean = Number(mean(opts.candidateSamples).toFixed(3));
    const delta = Number((candMean - baseMean).toFixed(3));

    // Paired 95% confidence interval (normal approximation only when n >= 3)
    let ci95: [number, number] | null = null;
    if (n >= 3) {
      const diffs = Array.from({ length: n }, (_, i) => opts.candidateSamples[i]! - opts.baselineSamples[i]!);
      const dMean = mean(diffs);
      const variance = diffs.reduce((acc, d) => acc + (d - dMean) ** 2, 0) / (n - 1);
      const se = Math.sqrt(variance / n);
      const margin = 1.96 * se;
      ci95 = [Number((dMean - margin).toFixed(3)), Number((dMean + margin).toFixed(3))];
    }

    const regression = Boolean(opts.regressionDetected) || delta < 0;
    let promotionDecision: M5ControlledExperiment["promotionDecision"];
    let uncertaintyNote: string;

    if (regression) {
      promotionDecision = "REJECT_REGRESSION";
      uncertaintyNote = `Candidate regressed (${delta} on ${opts.evaluationMetric}) or triggered regression flag; blocked from promotion.`;
    } else if (n < minReq) {
      promotionDecision = "HOLD_INSUFFICIENT_EVIDENCE";
      uncertaintyNote = `Only ${n} paired sample(s) available (requires >= ${minReq}); single-experiment auto-promotion is strictly prohibited.`;
    } else if (delta < minDelta) {
      promotionDecision = "REJECT_NO_GAIN";
      uncertaintyNote = `Delta +${delta} below minimum meaningful gain threshold (+${minDelta}).`;
    } else {
      promotionDecision = "PROMOTE";
      uncertaintyNote = `Paired n=${n} >= ${minReq}, zero regressions, +${delta} gain on ${opts.evaluationMetric}. Human pedagogy remains NOT_VERIFIED.`;
    }

    const exp: M5ControlledExperiment = {
      experimentId: `m5-opt-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`,
      baselineStrategyId: baseline.strategyId,
      candidateStrategyId: opts.candidateStrategyId,
      datasetSampleCount: n,
      minRequiredSamples: minReq,
      evaluationMetric: opts.evaluationMetric,
      baselineMetricValue: baseMean,
      candidateMetricValue: candMean,
      delta,
      confidenceInterval95: ci95,
      regressionDetected: regression,
      promotionDecision,
      uncertaintyNote,
      createdAt: new Date().toISOString(),
    };
    this.experiments.push(exp);
    return exp;
  }

  promoteCandidate(candidateStrategyId: string, experiment: M5ControlledExperiment): { ok: boolean; error?: string; active?: M5StrategyVersion } {
    if (experiment.promotionDecision !== "PROMOTE" || experiment.candidateStrategyId !== candidateStrategyId) {
      return { ok: false, error: `Cannot promote ${candidateStrategyId}: experiment verdict is ${experiment.promotionDecision}` };
    }
    const cand = this.experimentalStrategies.find((s) => s.strategyId === candidateStrategyId);
    if (!cand) return { ok: false, error: `Experimental strategy not found: ${candidateStrategyId}` };
    const promoted: M5StrategyVersion = {
      ...cand,
      lane: "production",
      version: this.getActiveProductionStrategy().version + 1,
      createdAt: new Date().toISOString(),
    };
    this.productionHistory.push(promoted);
    return { ok: true, active: promoted };
  }

  rollbackProductionStrategy(): { ok: boolean; active: M5StrategyVersion; rolledBackFrom?: string } {
    if (this.productionHistory.length <= 1) {
      return { ok: false, active: this.getActiveProductionStrategy() };
    }
    const removed = this.productionHistory.pop()!;
    return { ok: true, active: this.getActiveProductionStrategy(), rolledBackFrom: removed.strategyId };
  }
}
