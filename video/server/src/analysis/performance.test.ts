import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  parsePerformanceCsv,
  loadPerformanceFromCsvPath,
  loadDefaultE2eJobMetrics,
  manualPerformanceEntry,
  realPerformanceScore,
  summarizeProvenance,
  notConnected,
  DEFAULT_E2E_JOB_METRICS_CSV,
} from "./performance.js";

const E2E_FIXTURE = `job_id,status,quality_score,tts,requested_duration_sec,voice_duration_sec,ffprobe_duration_sec,subtitle_end_sec,render_timeline_sec,first_divergence_stage
job-free-demo-1,completed,100,edge_tts,60,64.7,60,60,60,voice
job-free-demo-2,empty,,,,,,,,,
job-free-demo-3,has_final,88,sapi_tts,60,55.6,55.7,55.665,55.67,voice
`;

describe("performance CSV import provenance", () => {
  it("platform CSV tags present fields REAL_METRIC and does not invent scrape", () => {
    const { metrics, format } = parsePerformanceCsv(
      "views,likes,comments,shares,completion_rate,demo\n100,10,1,0,0.4,false\n"
    );
    assert.equal(format, "platform");
    assert.ok(metrics);
    assert.equal(metrics!.status, "CONNECTED");
    assert.equal(metrics!.format, "platform");
    assert.equal(metrics!.metricProvenance?.views, "REAL_METRIC");
    assert.equal(metrics!.metricProvenance?.likes, "REAL_METRIC");
    assert.equal(metrics!.metricProvenance?.awtSec, "ABSENT");
    assert.ok(!/scrape/i.test(metrics!.note) || /not scraped/i.test(metrics!.note));
    assert.ok(realPerformanceScore(metrics!) != null);
  });

  it("realPerformanceScore ignores NaN views/likes/completion", () => {
    const score = realPerformanceScore({
      connected: true,
      status: "CONNECTED",
      format: "platform",
      source: "manual_entry",
      note: "test",
      views: Number.NaN,
      likes: Number.NaN,
      completionRate: Number.NaN,
      awtSec: Number.NaN,
    });
    assert.equal(score, null);
  });

  it("manualPerformanceEntry drops non-finite metrics", () => {
    const empty = manualPerformanceEntry({ views: Number.POSITIVE_INFINITY, likes: Number.NaN });
    assert.equal(empty.status, "NOT_CONNECTED");
    const mixed = manualPerformanceEntry({
      views: Number.POSITIVE_INFINITY,
      likes: 12,
      awtSec: Number.NaN,
    });
    assert.equal(mixed.status, "CONNECTED");
    assert.equal(mixed.views, undefined);
    assert.equal(mixed.likes, 12);
    assert.equal(mixed.awtSec, undefined);
    assert.equal(mixed.metricProvenance?.views, "ABSENT");
    assert.equal(mixed.metricProvenance?.likes, "REAL_METRIC");
  });

  it("e2e job-metrics CSV keeps platform NOT_CONNECTED and tags REAL_METRIC vs HEURISTIC", () => {
    const { metrics, format } = parsePerformanceCsv(E2E_FIXTURE);
    assert.equal(format, "e2e_job_metrics");
    assert.ok(metrics);
    assert.equal(metrics!.status, "NOT_CONNECTED");
    assert.equal(metrics!.connected, false);
    assert.equal(metrics!.format, "e2e_job_metrics");
    assert.equal(realPerformanceScore(metrics!), null);
    assert.equal(metrics!.jobMetrics?.length, 3);

    const row = metrics!.jobMetrics!.find((r) => r.jobId === "job-free-demo-1")!;
    assert.equal(row.qualityScore, 100);
    assert.equal(row.fieldProvenance.quality_score, "REAL_METRIC");
    assert.equal(row.fieldProvenance.ffprobe_duration_sec, "REAL_METRIC");
    assert.equal(row.fieldProvenance.voice_duration_sec, "REAL_METRIC");
    assert.equal(row.fieldProvenance.first_divergence_stage, "HEURISTIC");
    assert.equal(row.firstDivergenceStage, "voice");

    const empty = metrics!.jobMetrics!.find((r) => r.jobId === "job-free-demo-2")!;
    assert.equal(empty.fieldProvenance.quality_score, "ABSENT");
    assert.equal(empty.fieldProvenance.first_divergence_stage, "ABSENT");

    const prov = summarizeProvenance(metrics!);
    assert.ok(prov.REAL_METRIC.some((x) => x.includes("ffprobe_duration_sec")));
    assert.ok(prov.HEURISTIC.some((x) => x.includes("first_divergence_stage")));
    assert.ok(metrics!.note.includes("no TikTok scrape") || metrics!.note.includes("NOT_CONNECTED"));
  });

  it("filters e2e rows by jobId", () => {
    const { metrics } = parsePerformanceCsv(E2E_FIXTURE, { jobId: "job-free-demo-3" });
    assert.ok(metrics);
    assert.equal(metrics!.jobMetrics?.length, 1);
    assert.equal(metrics!.jobMetrics![0].jobId, "job-free-demo-3");
    assert.equal(metrics!.jobMetrics![0].tts, "sapi_tts");
  });

  it("rejects unknown CSV without inventing platform metrics", () => {
    const { metrics, error, format } = parsePerformanceCsv("foo,bar\n1,2\n");
    assert.equal(format, "unknown");
    assert.equal(metrics, null);
    assert.ok(error);
  });

  it("seed e2e-job-metrics.csv imports when present on disk", () => {
    if (!fs.existsSync(DEFAULT_E2E_JOB_METRICS_CSV)) {
      assert.ok(true, "skip — seed CSV absent");
      return;
    }
    const metrics = loadDefaultE2eJobMetrics();
    assert.equal(metrics.format, "e2e_job_metrics");
    assert.equal(metrics.status, "NOT_CONNECTED");
    assert.ok((metrics.jobMetrics?.length || 0) >= 1);
    assert.equal(metrics.views, undefined);
    assert.equal(realPerformanceScore(metrics), null);

    const passJob = "job-free-1796559300429";
    const one = loadDefaultE2eJobMetrics({ jobId: passJob });
    if (one.jobMetrics?.length) {
      assert.equal(one.jobMetrics[0].jobId, passJob);
      assert.equal(one.jobMetrics[0].fieldProvenance.ffprobe_duration_sec, "REAL_METRIC");
      if (one.jobMetrics[0].firstDivergenceStage) {
        assert.equal(one.jobMetrics[0].fieldProvenance.first_divergence_stage, "HEURISTIC");
      }
    }
  });

  it("missing path stays NOT_CONNECTED", () => {
    const m = loadPerformanceFromCsvPath("Z:\\does\\not\\exist\\metrics.csv");
    assert.equal(m.status, "NOT_CONNECTED");
    assert.equal(notConnected().status, "NOT_CONNECTED");
  });
});
