/**
 * M4.4 Phase K — Live Production Experiments Runner.
 * Produces 3 brand-new 1080x1920@30fps AAC 48kHz Vietnamese educational MP4s
 * via the real M4.3 + M4.4 Cinematic 2D/3D Engine under outputs/m44/.
 */
import fs from "node:fs";
import path from "node:path";
import { M43TopicToVideoOrchestrator } from "../src/m43/orchestrator.js";

const outBase = path.resolve(process.cwd(), "outputs", "m44");
fs.mkdirSync(outBase, { recursive: true });

const orch = new M43TopicToVideoOrchestrator({
  baseOutputDir: outBase,
});

const experiments = [
  {
    key: "math_quadratic",
    topic: "Quadratic function y = x^2 - 2x - 3",
    targetDurationSec: 52,
  },
  {
    key: "physics_projectile",
    topic: "Projectile motion",
    targetDurationSec: 52,
  },
  {
    key: "biology_dna",
    topic: "DNA replication",
    targetDurationSec: 52,
  },
];

const summary: Array<Record<string, unknown>> = [];

for (const exp of experiments) {
  console.log(`\n=== [M4.4 LIVE] Starting ${exp.key}: ${exp.topic} ===`);
  const t0 = Date.now();
  const job = orch.createJob({
    topic: exp.topic,
    language: "vi",
    targetAudience: "THPT / Đại học năm nhất",
    orientation: "vertical_9x16",
    targetDurationSec: exp.targetDurationSec,
    config: {
      executionMode: "parallel_safe",
      audioMode: "voice_and_music",
      runMediaRender: true,
      renderEngine: "m44_cinematic",
      fps: 30,
      audioSampleRate: 48000,
    },
  });
  const done = await orch.runJob(job.jobId);
  const elapsedMs = Date.now() - t0;

  const metricsArt = done.artifacts.find((a) => a.artifactId === "m44_render_metrics");
  const qcArt = done.artifacts.find((a) => a.artifactId === "qc_report");
  const metrics = metricsArt ? JSON.parse(fs.readFileSync(metricsArt.filePath, "utf-8")) : null;
  const qc = qcArt ? JSON.parse(fs.readFileSync(qcArt.filePath, "utf-8")) : null;

  const entry = {
    key: exp.key,
    jobId: done.jobId,
    status: done.status,
    domainId: done.domainId,
    conceptId: done.conceptId,
    elapsedMs,
    finalVideo: done.finalVideo,
    automatedQcVerdict: done.validationSummary.automatedQcVerdict,
    overallQcVerdict: done.validationSummary.overallQcVerdict,
    warnings: done.validationSummary.warnings,
    failures: qc?.failures ?? [],
    renderMetrics: metrics?.metrics ?? null,
    svgSamplePaths: metrics?.svgSamplePaths ?? [],
    qcReportPath: qcArt?.filePath ?? null,
    workDir: done.workDir,
  };
  summary.push(entry);
  console.log(JSON.stringify(entry, null, 2));
}

const summaryPath = path.join(outBase, "m44_live_summary.json");
fs.writeFileSync(summaryPath, JSON.stringify({ generatedAt: new Date().toISOString(), experiments: summary }, null, 2), "utf-8");
console.log(`\nSaved M4.4 live experiment summary to ${summaryPath}`);
