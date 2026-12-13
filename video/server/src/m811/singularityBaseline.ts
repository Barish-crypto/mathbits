/**
 * M8.11 — Singularity metrics baseline (last N ticks).
 *
 * Runtime ledger only. The baseline is a rolling summary for review/logs;
 * rollback decisions remain in singularityMetrics.ts (score drop / failures).
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadMetrics, type TickMetric } from "./singularityMetrics.js";

export interface SingularityBaseline {
  schemaVersion: "m811.singularity-baseline.v1";
  window: number;
  ticks: number;
  bestScore: number | null;
  avgScore: number | null;
  failureRate: number;
  avgDurationMs: number;
  generatedAt: string;
}

export function computeBaseline(
  metrics: TickMetric[],
  window = 20,
): SingularityBaseline {
  const recent = metrics.slice(-Math.max(1, window));
  const scored = recent.filter((m) => typeof m.planScore === "number");
  const failures = recent.filter((m) => m.status === "ACCEPTANCE_FAILED" || m.status === "ROLLBACK");
  const scores = scored.map((m) => m.planScore as number);
  return {
    schemaVersion: "m811.singularity-baseline.v1",
    window,
    ticks: recent.length,
    bestScore: scores.length > 0 ? Math.max(...scores) : null,
    avgScore:
      scores.length > 0
        ? Math.round((scores.reduce((s, n) => s + n, 0) / scores.length) * 10) / 10
        : null,
    failureRate: recent.length > 0 ? failures.length / recent.length : 0,
    avgDurationMs:
      recent.length > 0
        ? Math.round(recent.reduce((s, m) => s + m.durationMs, 0) / recent.length)
        : 0,
    generatedAt: new Date().toISOString(),
  };
}

export function updateBaseline(
  metricsPath: string,
  baselinePath: string,
  window = 20,
): SingularityBaseline {
  const baseline = computeBaseline(loadMetrics(metricsPath), window);
  fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
  fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2), "utf8");
  return baseline;
}

function main(): void {
  const command = (process.argv[2] ?? "update").toLowerCase();
  const defaultMetrics = path.resolve(".evolution/singularity/metrics.jsonl");
  const defaultBaseline = path.resolve(".evolution/singularity/baseline.json");
  if (command === "update") {
    const metricsPath = path.resolve(process.argv[3] ?? defaultMetrics);
    const baselinePath = path.resolve(process.argv[4] ?? defaultBaseline);
    const baseline = updateBaseline(metricsPath, baselinePath);
    console.log(JSON.stringify(baseline, null, 2));
    process.exit(0);
  }
  console.error("usage: singularityBaseline.ts update [metrics.jsonl] [baseline.json]");
  process.exit(2);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}