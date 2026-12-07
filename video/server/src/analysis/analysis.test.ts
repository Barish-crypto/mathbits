import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { AnalysisIntelligenceEngine } from "./analysisEngine.js";
import { createExperiment, listExperiments } from "./experiments.js";
import { parsePerformanceCsv, notConnected, realPerformanceScore } from "./performance.js";
import { modulesForMode, resolveModuleTimeoutMs } from "./orchestrator.js";
import { buildRecommendations, buildSeparateScores } from "./feedback.js";
import { loadJob, listJobs } from "./analysisStore.js";
import { SCORE_DISCLAIMER } from "./types.js";

const FREE_ROOT = path.resolve(process.cwd(), "outputs", "free");

function pickRealJobs(n: number): string[] {
  if (!fs.existsSync(FREE_ROOT)) return [];
  return fs
    .readdirSync(FREE_ROOT)
    .filter((d) => {
      const mp4 = path.join(FREE_ROOT, d, "final.mp4");
      return fs.existsSync(mp4) && fs.statSync(mp4).size > 100_000;
    })
    .sort()
    .reverse()
    .slice(0, n);
}

describe("Analysis Intelligence M15.3", () => {
  before(() => {
    // ensure cwd is server for outputs paths
    assert.ok(fs.existsSync(path.resolve(process.cwd(), "src")), "tests expect cwd=server");
  });

  it("mode maps include required modules", () => {
    assert.ok(modulesForMode("full").includes("mp4"));
    assert.ok(modulesForMode("full").includes("performance"));
    assert.ok(modulesForMode("script").includes("hook"));
    assert.ok(!modulesForMode("visual").includes("fact"));
  });

  it("resolveModuleTimeoutMs rejects NaN/Infinity", () => {
    assert.equal(resolveModuleTimeoutMs(45_000), 45_000);
    assert.equal(resolveModuleTimeoutMs(Number.NaN), 60_000);
    assert.equal(resolveModuleTimeoutMs(Number.POSITIVE_INFINITY), 60_000);
    assert.equal(resolveModuleTimeoutMs(0), 60_000);
    assert.equal(resolveModuleTimeoutMs(-1, Number.NaN), 60_000);
  });

  it("performance CSV parse + NOT_CONNECTED honesty", () => {
    const nc = notConnected();
    assert.equal(nc.status, "NOT_CONNECTED");
    assert.equal(realPerformanceScore(nc), null);

    const { metrics } = parsePerformanceCsv(
      "views,likes,comments,shares,completion_rate,demo\n100,10,1,0,0.4,false\n"
    );
    assert.ok(metrics);
    assert.equal(metrics!.status, "CONNECTED");
    assert.equal(metrics!.views, 100);
    assert.equal(metrics!.metricProvenance?.views, "REAL_METRIC");
    assert.ok(realPerformanceScore(metrics!) != null);

    const demo = parsePerformanceCsv("views,likes,demo\n5,1,true\n").metrics!;
    assert.equal(demo.status, "DEMO");

    const e2e = parsePerformanceCsv(
      "job_id,status,quality_score,tts,ffprobe_duration_sec,first_divergence_stage\njob-x,completed,100,edge_tts,60,voice\n"
    ).metrics!;
    assert.equal(e2e.format, "e2e_job_metrics");
    assert.equal(e2e.status, "NOT_CONNECTED");
    assert.equal(realPerformanceScore(e2e), null);
    assert.equal(e2e.jobMetrics?.[0]?.fieldProvenance.first_divergence_stage, "HEURISTIC");
  });

  it("recommendations require evidence and never fabricate 15% retention", () => {
    const scores = buildSeparateScores([], notConnected());
    assert.equal(scores.disclaimer, SCORE_DISCLAIMER);
    const recs = buildRecommendations({
      modules: [],
      scores,
      performance: notConnected(),
      failures: [],
    });
    assert.ok(recs.every((r) => r.kind === "RECOMMEND" && r.evidence.length > 0));
    assert.ok(!recs.some((r) => /15%/.test(r.message)));
  });

  it("separate scores ignore non-finite module scores", () => {
    const scores = buildSeparateScores(
      [
        {
          module: "hook",
          kind: "EDITORIAL",
          status: "completed",
          summary: "bad",
          findings: [],
          evidence: [],
          score: Number.POSITIVE_INFINITY,
          provenance: {
            model: "test",
            promptVersion: "test",
            engineVersion: "test",
            confidence: 0,
            evidence: [],
            status: "completed",
          },
        },
        {
          module: "hook",
          kind: "EDITORIAL",
          status: "completed",
          summary: "ok",
          findings: [],
          evidence: [],
          score: 70,
          provenance: {
            model: "test",
            promptVersion: "test",
            engineVersion: "test",
            confidence: 1,
            evidence: [],
            status: "completed",
          },
        },
      ],
      notConnected()
    );
    assert.equal(scores.editorial, 70);
  });

  it("experiments have IDs and no fake significance", () => {
    const exp = createExperiment({
      name: "Hook length",
      hypothesis: "Shorter hooks win",
      variants: [
        { label: "A", controlledVars: { maxWords: 12 } },
        { label: "B", controlledVars: { maxWords: 22 } },
      ],
    });
    assert.ok(exp.id.startsWith("exp-"));
    assert.equal(exp.variants.length, 2);
    assert.ok(exp.variants.every((v) => v.id.startsWith("var-")));
    assert.ok(["NOT_COMPUTED", "INSUFFICIENT_DATA", "NOT_APPLICABLE"].includes(exp.significance));
    assert.ok(!/p\s*<\s*0\.05|significant at/i.test(exp.significanceNote));
    assert.ok(listExperiments().some((e) => e.id === exp.id));
  });

  it("re-run creates new job without corrupting parent", async () => {
    const jobs = pickRealJobs(1);
    if (!jobs.length) {
      // Still verify engine with synthetic script
      const engine = new AnalysisIntelligenceEngine();
      const a = await engine.run({
        mode: "script",
        topic: "Test topic",
        script: "Hook here. Body tip one. Example sentence. CTA follow now.",
        language: "en",
      });
      assert.ok(a.id);
      const b = await engine.run({
        mode: "script",
        topic: "Test topic",
        script: "Hook here. Body tip one. Example sentence. CTA follow now.",
        historyParentId: a.id,
      });
      assert.notEqual(a.id, b.id);
      assert.equal(b.historyParentId, a.id);
      const loaded = loadJob(a.id);
      assert.ok(loaded);
      assert.equal(loaded!.status, a.status);
      return;
    }
    const engine = new AnalysisIntelligenceEngine();
    const a = await engine.run({ mode: "quick", videoJobId: jobs[0] });
    assert.ok(["completed", "failed"].includes(a.status));
    const b = await engine.run({ mode: "quick", videoJobId: jobs[0], historyParentId: a.id });
    assert.notEqual(a.id, b.id);
    const parent = loadJob(a.id)!;
    assert.equal(parent.id, a.id);
    assert.ok(listJobs(5).length >= 2);
  });

  it("deep analysis on real free job when available", async () => {
    const jobs = pickRealJobs(1);
    if (!jobs.length) {
      assert.ok(true, "skip — no real MP4 >100KB");
      return;
    }
    const engine = new AnalysisIntelligenceEngine();
    const job = await engine.run({ mode: "deep", videoJobId: jobs[0], forceReanalyze: true });
    assert.equal(job.status, "completed");
    const names = job.modules.map((m) => m.module);
    for (const need of ["topic", "script", "hook", "fact", "visual", "audio", "subtitle", "mp4"]) {
      assert.ok(names.includes(need as never), `missing module ${need}`);
    }
    assert.ok(job.modules.every((m) => m.provenance && m.provenance.promptVersion));
    assert.ok(job.scores.disclaimer.includes("TECHNICAL"));
    assert.equal(job.performance.status === "NOT_CONNECTED" || job.performance.connected, true);
    const mp4 = job.modules.find((m) => m.module === "mp4");
    assert.ok(mp4);
    assert.notEqual(mp4!.score, 90); // no vanity binary 90
    assert.ok((mp4!.evidence || []).some((e) => /final\.mp4/i.test(e) || e.endsWith(".mp4")));
    const frameFinding = (mp4!.findings || []).find((f) => f.startsWith("frames="));
    assert.ok(frameFinding);
    const n = Number(frameFinding!.split("=")[1]);
    assert.ok(n >= 4, `expected timeline samples >=4, got ${frameFinding}`);
    const fact = job.modules.find((m) => m.module === "fact");
    assert.ok(fact);
    // Without live verification, fact must not pretend VERIFIED-85
    assert.ok(fact!.score == null || fact!.calibratedStatus === "INSUFFICIENT_EVIDENCE" || fact!.status === "insufficient_evidence");
    const sub = job.modules.find((m) => m.module === "subtitle");
    if (sub && sub.status !== "skipped") assert.notEqual(sub.score, 85);
  });

  it("full mode includes performance NOT_CONNECTED without CSV", async () => {
    const engine = new AnalysisIntelligenceEngine();
    const job = await engine.run({
      mode: "full",
      topic: "WASM beginners",
      script:
        "Bạn có biết WebAssembly là gì không? Nó cho phép chạy code gần tốc độ native trên trình duyệt. Ví dụ biên dịch Rust sang WASM. Hãy thử một demo nhỏ hôm nay.",
      language: "vi",
      forceReanalyze: true,
    });
    assert.ok(job.modules.some((m) => m.module === "performance"));
    assert.equal(job.performance.status, "NOT_CONNECTED");
    assert.equal(job.scores.realPerformance, null);
    assert.ok(job.recommendations.every((r) => r.kind === "RECOMMEND"));
    assert.ok(job.qualityStatus);
  });

  it("module isolation — bogus workDir still completes other path via script mode", async () => {
    const engine = new AnalysisIntelligenceEngine();
    const job = await engine.run({
      mode: "script",
      workDir: path.join(FREE_ROOT, "__does_not_exist__"),
      script: "Pain hook. Tip. Example. CTA.",
      topic: "isolation",
    });
    // workDir missing → resolveArtifacts null → but script provided creates synthetic bag in engine
    // Actually engine only creates synthetic if !artifacts && (script||topic). resolveArtifacts on missing dir returns null. Good.
    assert.ok(["completed", "failed"].includes(job.status));
    assert.ok(job.modules.some((m) => m.module === "script" && m.status === "completed"));
  });
});
