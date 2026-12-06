/**
 * Smoke: import seed e2e-job-metrics.csv via performance parser (no TikTok scrape).
 * Run: npx tsx scripts/csv-metrics-import-smoke.ts
 */
import fs from "node:fs";
import {
  DEFAULT_E2E_JOB_METRICS_CSV,
  loadDefaultE2eJobMetrics,
  parsePerformanceCsv,
  realPerformanceScore,
  summarizeProvenance,
} from "../src/analysis/performance.js";

function main() {
  console.log("=== CSV metrics import smoke ===");
  console.log("seed path:", DEFAULT_E2E_JOB_METRICS_CSV);
  console.log("exists:", fs.existsSync(DEFAULT_E2E_JOB_METRICS_CSV));

  if (!fs.existsSync(DEFAULT_E2E_JOB_METRICS_CSV)) {
    console.error("FAIL: seed e2e-job-metrics.csv missing");
    process.exit(1);
  }

  const metrics = loadDefaultE2eJobMetrics();
  const prov = summarizeProvenance(metrics);
  console.log("format:", metrics.format);
  console.log("status:", metrics.status);
  console.log("rows:", metrics.jobMetrics?.length ?? 0);
  console.log("views:", metrics.views ?? "ABSENT");
  console.log("realPerformanceScore:", realPerformanceScore(metrics));
  console.log("REAL_METRIC sample:", prov.REAL_METRIC.slice(0, 5));
  console.log("HEURISTIC sample:", prov.HEURISTIC.slice(0, 5));
  console.log("scrapedTikTok: false");

  const sampleId = "job-free-1796559300429";
  const one = loadDefaultE2eJobMetrics({ jobId: sampleId });
  console.log("filter", sampleId, "→", one.jobMetrics?.[0] || null);

  // Round-trip text parse
  const text = fs.readFileSync(DEFAULT_E2E_JOB_METRICS_CSV, "utf8");
  const parsed = parsePerformanceCsv(text);
  if (parsed.format !== "e2e_job_metrics" || !parsed.metrics?.jobMetrics?.length) {
    console.error("FAIL: parsePerformanceCsv did not yield e2e rows");
    process.exit(1);
  }
  if (parsed.metrics.status !== "NOT_CONNECTED") {
    console.error("FAIL: e2e import must keep platform NOT_CONNECTED");
    process.exit(1);
  }
  if (typeof parsed.metrics.views === "number") {
    console.error("FAIL: must not invent platform views from e2e CSV");
    process.exit(1);
  }

  console.log("SMOKE OK");
}

main();
