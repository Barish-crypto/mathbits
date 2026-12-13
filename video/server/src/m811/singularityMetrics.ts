/**
 * M8.11 — Singularity metrics ledger and rollback threshold.
 *
 * Runtime ledger (not committed): one JSON object per tick. The loop appends a
 * metric after acceptance/recovery/allowlist, then asks this module whether the
 * recent window warrants a rollback. A rollback restores the pre-tick snapshot
 * and stops; it never commits or pushes.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

export type TickStatus =
  | "TICK"
  | "IDLE"
  | "RECOVERED"
  | "ALLOWLIST_DENIED"
  | "ACCEPTANCE_FAILED"
  | "ROLLBACK";

export interface TickMetric {
  ts: string;
  status: TickStatus;
  planScore: number | null;
  filesChanged: number;
  tscOk: boolean;
  testsOk: boolean;
  durationMs: number;
  recovered: boolean;
  allowlistOk: boolean;
  snapshot?: string;
  head?: string;
  denied?: string[];
}

export interface RollbackPolicy {
  window: number;
  maxScoreDrop: number;
  maxConsecutiveFailures: number;
}

export const DEFAULT_ROLLBACK_POLICY: RollbackPolicy = {
  window: 20,
  maxScoreDrop: 10,
  maxConsecutiveFailures: 2,
};

export interface RollbackEvaluation {
  rollback: boolean;
  reason: string;
  bestScore: number | null;
  scoreDrop: number | null;
  consecutiveFailures: number;
}

export function evaluateMetrics(
  metrics: TickMetric[],
  policy: RollbackPolicy = DEFAULT_ROLLBACK_POLICY,
): RollbackEvaluation {
  const recent = metrics.slice(-Math.max(1, policy.window));
  const scored = recent.filter((m) => typeof m.planScore === "number");
  const bestScore = scored.length > 0 ? Math.max(...scored.map((m) => m.planScore as number)) : null;
  const current = metrics[metrics.length - 1];

  let scoreDrop: number | null = null;
  if (current && typeof current.planScore === "number" && bestScore !== null) {
    scoreDrop = bestScore - current.planScore;
  }

  let consecutiveFailures = 0;
  for (let i = metrics.length - 1; i >= 0; i -= 1) {
    const status = metrics[i].status;
    if (status === "ACCEPTANCE_FAILED" || status === "ROLLBACK") consecutiveFailures += 1;
    else break;
  }

  const reasons: string[] = [];
  if (scoreDrop !== null && scoreDrop > policy.maxScoreDrop) {
    reasons.push(`score drop ${scoreDrop} > ${policy.maxScoreDrop}`);
  }
  if (consecutiveFailures >= policy.maxConsecutiveFailures) {
    reasons.push(`${consecutiveFailures} consecutive failures >= ${policy.maxConsecutiveFailures}`);
  }

  return {
    rollback: reasons.length > 0,
    reason: reasons.join("; "),
    bestScore,
    scoreDrop,
    consecutiveFailures,
  };
}

export function loadMetrics(metricsPath: string): TickMetric[] {
  if (!fs.existsSync(metricsPath)) return [];
  return fs
    .readFileSync(metricsPath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line) as TickMetric);
}

export function appendMetric(metricsPath: string, metric: TickMetric): void {
  fs.mkdirSync(path.dirname(metricsPath), { recursive: true });
  fs.appendFileSync(metricsPath, `${JSON.stringify(metric)}\n`, "utf8");
}

export function evaluateMetricsFile(
  metricsPath: string,
  policy: RollbackPolicy = DEFAULT_ROLLBACK_POLICY,
): RollbackEvaluation {
  return evaluateMetrics(loadMetrics(metricsPath), policy);
}

function main(): void {
  const command = (process.argv[2] ?? "rollback").toLowerCase();
  const defaultMetrics = path.resolve(".evolution/singularity/metrics.jsonl");
  if (command === "rollback") {
    const metricsPath = path.resolve(process.argv[3] ?? defaultMetrics);
    const result = evaluateMetricsFile(metricsPath);
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.rollback ? 1 : 0);
  }
  if (command === "append") {
    const metricPath = path.resolve(process.argv[3]);
    const target = process.argv[4] ? path.resolve(process.argv[4]) : defaultMetrics;
    appendMetric(target, JSON.parse(fs.readFileSync(metricPath, "utf8")) as TickMetric);
    process.exit(0);
  }
  console.error("usage: singularityMetrics.ts rollback [metrics.jsonl] | append <metric.json> [metrics.jsonl]");
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}