/**
 * M30.1 before/after benchmark on identical content: replays a finished free job's
 * voice, music bed, subtitles and script through (A) the legacy scene renderer with the
 * job's original stills and (B) the cinematic director + shot renderer. Both outputs go
 * through the same cinematic QA. Records wall time, host CPU, node peak RSS and size.
 * Usage: npx tsx scripts/m301Benchmark.ts <jobWorkDir> [outDir]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FFmpegRenderer } from "../src/rendering/ffmpegRenderer.js";
import type { RenderAudio, RenderScene, RenderSubtitle } from "../src/rendering/types.js";
import { AudioIntelligenceEngine } from "../src/audio/audioEngine.js";
import { applyRenderedClasses, planCinematicProduction } from "../src/direction/pipelineIntegration.js";
import { renderDirectedSequence } from "../src/direction/sequenceRenderer.js";
import { analyzeFinalMp4, derivePseudoShots } from "../src/direction/cinematicQa.js";
import { getFFmpegCommand } from "../src/utils/platform.js";
import { ProviderManager } from "../src/providers/providerManager.js";
import type { DirectedSequence } from "../src/direction/types.js";

const jobDir = path.resolve(process.argv[2] || "");
if (!fs.existsSync(path.join(jobDir, "manifest.json"))) {
  console.error("usage: npx tsx scripts/m301Benchmark.ts <jobWorkDir> [outDir]");
  process.exit(2);
}
const outDir = path.resolve(process.argv[3] || path.join("data/quality_probes/m301_benchmark", path.basename(jobDir)));
fs.mkdirSync(outDir, { recursive: true });
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(jobDir, f), "utf8"));
const manifest = read("manifest.json");
const audioReport = read("audio_report.json");
const visual = read("visual_report.json");
const trace = fs.existsSync(path.join(jobDir, "duration_trace.json")) ? read("duration_trace.json") : {};

function parseSrt(file: string): RenderSubtitle[] {
  const toSec = (t: string) => {
    const [h, m, rest] = t.split(":");
    const [s, ms] = rest!.split(",");
    return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(ms) / 1000;
  };
  return fs
    .readFileSync(file, "utf8")
    .split(/\r?\n\r?\n/)
    .map((b) => b.trim().split(/\r?\n/))
    .filter((l) => l.length >= 3 && l[1]!.includes("-->"))
    .map((l) => {
      const [a, b] = l[1]!.split("-->").map((x) => x.trim());
      return { startSec: toSec(a!), endSec: toSec(b!), text: l.slice(2).join("\n") };
    });
}

const subtitles = parseSrt(path.join(jobDir, "subs.srt"));
const mix = AudioIntelligenceEngine.mixFilterFor(audioReport);
const timelineSec: number = Number(trace.sceneAllocDurationSec) || (manifest.sceneDurationsSec as number[]).reduce((a, b) => a + b, 0);
const audio: RenderAudio = {
  voiceoverPath: path.join(jobDir, "voice.mp3"),
  musicPath: path.join(jobDir, "bed.mp3"),
  musicVolume: mix.musicVolume,
  duckUnderVoice: mix.duckUnderVoice,
  voiceDurationSec: Number(manifest.voiceDurationSec),
  timelineSec,
  advancedMix: true,
};

interface Measure {
  wallMs: number;
  hostCpuPct: number;
  nodeCpuSec: number;
  peakRssMb: number;
}

function cpuTotals() {
  let idle = 0;
  let total = 0;
  for (const c of os.cpus()) {
    idle += c.times.idle;
    total += c.times.user + c.times.nice + c.times.sys + c.times.idle + c.times.irq;
  }
  return { idle, total };
}

async function measure<T>(fn: () => Promise<T>): Promise<{ result: T; m: Measure }> {
  const c0 = cpuTotals();
  const u0 = process.cpuUsage();
  let peak = process.memoryUsage().rss;
  const timer = setInterval(() => (peak = Math.max(peak, process.memoryUsage().rss)), 200);
  const t0 = Date.now();
  const result = await fn();
  const wallMs = Date.now() - t0;
  clearInterval(timer);
  const c1 = cpuTotals();
  const u1 = process.cpuUsage(u0);
  const busy = c1.total - c0.total - (c1.idle - c0.idle);
  return {
    result,
    m: {
      wallMs,
      hostCpuPct: Math.round((busy / Math.max(1, c1.total - c0.total)) * 1000) / 10,
      nodeCpuSec: Math.round(((u1.user + u1.system) / 1e6) * 10) / 10,
      peakRssMb: Math.round((Math.max(peak, process.memoryUsage().rss) / 1048576) * 10) / 10,
    },
  };
}

function contactSheet(video: string, out: string, durationSec: number): void {
  const n = 12;
  const step = durationSec / n;
  execFileSync(getFFmpegCommand(), [
    "-y", "-v", "error", "-i", video,
    "-vf", `fps=1/${step.toFixed(3)},scale=270:480,tile=6x2:padding=6:color=black`,
    "-frames:v", "1", out,
  ]);
}

// ── A: legacy (original stills, original motion presets) ──
const legacyOut = path.join(outDir, "legacy.mp4");
const scenes: RenderScene[] = visual.scenes.map((s: Record<string, any>, i: number) => ({
  sceneNumber: i + 1,
  type: "image" as const,
  mediaPath: s.asset.localPath,
  durationSec: manifest.sceneDurationsSec[i],
  transition: s.transitionIn || (i === 0 ? "none" : "fade"),
  kenBurns: s.motion,
  overlayText: s.overlayText,
  overlayStyle: s.overlayStyle,
  safeZone: s.safeZone,
}));
const legacy = await measure(() =>
  new FFmpegRenderer().render({ jobId: "bench-legacy", width: 1080, height: 1920, fps: 30, scenes, audio, subtitles, outputPath: legacyOut })
);

// ── B: director (same script, same voice timings, same free AI fallback as production) ──
process.env.COST_MODE = process.env.COST_MODE || "free_only";
process.env.DATABASE_PATH = process.env.DATABASE_PATH || path.resolve("data/reel_factory.db");
const providers = new ProviderManager(process.env.DATABASE_PATH);
const directedDir = path.join(outDir, "directed");
fs.rmSync(path.join(directedDir, "shot_clips"), { recursive: true, force: true });
const plan = await measure(() =>
  planCinematicProduction({
    brief: {
      topic: manifest.topic,
      language: manifest.language || "vi",
      durationSec: timelineSec,
      spokenText: manifest.script,
      phrases: audioReport.voice?.phrases,
      words: audioReport.voice?.words,
    },
    jobId: "bench-directed",
    workDir: directedDir,
    rememberIds: false,
    generateImage: (prompt, outPath) => providers.generateSceneImage(prompt, outPath, { preferPollinations: true }),
  })
);
const directedOut = path.join(directedDir, "final.mp4");
const render = await measure(() =>
  renderDirectedSequence({
    sequence: plan.result.sequence,
    audio,
    subtitles,
    outputPath: directedOut,
    width: 1080,
    height: 1920,
    fps: 30,
    workDir: directedDir,
  })
);

// ── Same QA on both ──
const legacySeq = {
  version: "m30.1",
  brief: plan.result.sequence.brief,
  approach: "legacy scenes",
  style: plan.result.sequence.style,
  segments: [],
  shots: derivePseudoShots(
    timelineSec,
    scenes.slice(0, -1).map((_, i) => ({ t: scenes.slice(0, i + 1).reduce((a, s) => a + s.durationSec, 0), score: 1 }))
  ).shots,
  totalSec: timelineSec,
  notes: [],
  approved: true,
  revisions: 0,
  createdAt: new Date().toISOString(),
} as unknown as DirectedSequence;
const qaLegacy = await analyzeFinalMp4(legacyOut, legacySeq, { workDir: path.join(outDir, "qa_legacy"), targetDurationSec: timelineSec });
const productionBefore = path.join(jobDir, "final.mp4");
const qaBefore = await analyzeFinalMp4(productionBefore, legacySeq, { workDir: path.join(outDir, "qa_before_production"), targetDurationSec: timelineSec });
contactSheet(productionBefore, path.join(outDir, "before_production_contact.png"), qaBefore.technical.durationSec);
const renderedSeq = applyRenderedClasses(plan.result.sequence, render.result.clips);
const qaDirected = await analyzeFinalMp4(directedOut, renderedSeq, { workDir: path.join(outDir, "qa_directed"), targetDurationSec: timelineSec });

contactSheet(legacyOut, path.join(outDir, "legacy_contact.png"), qaLegacy.technical.durationSec);
contactSheet(directedOut, path.join(outDir, "directed_contact.png"), qaDirected.technical.durationSec);

const summarize = (r: typeof qaLegacy) => ({
  passed: r.passed,
  durationSec: r.technical.durationSec,
  fails: r.findings.filter((f) => f.severity === "fail").map((f) => f.id),
  warns: r.findings.filter((f) => f.severity === "warn").map((f) => f.id),
  metrics: {
    plannedShots: r.metrics.plannedShots,
    detectedCuts: r.metrics.detectedCuts,
    distinctShotVisuals: r.metrics.distinctShotVisuals,
    frozenSegments: r.metrics.frozenSegments,
    frozenSec: r.metrics.frozenSec,
    blackSegments: r.metrics.blackSegments,
    meanMotion: r.metrics.meanMotion,
    colorConsistency: r.metrics.colorConsistency,
    shotDurationCv: r.metrics.shotDurationCv,
    alignmentMean: r.metrics.alignmentMean,
    motionClassCounts: r.metrics.motionClassCounts,
  },
});
const report = {
  version: "m30.1",
  sourceJob: path.basename(jobDir),
  topic: manifest.topic,
  timelineSec,
  host: { cpus: os.cpus().length, cpuModel: os.cpus()[0]?.model, totalMemGb: Math.round(os.totalmem() / 1073741824) },
  beforeProduction: { output: productionBefore, bytes: fs.statSync(productionBefore).size, qa: summarize(qaBefore) },
  legacyReplay: { output: legacyOut, bytes: fs.statSync(legacyOut).size, render: legacy.m, qa: summarize(qaLegacy) },
  directed: {
    output: directedOut,
    bytes: fs.statSync(directedOut).size,
    plan: { ...plan.m, planMs: plan.result.planMs, assetMs: plan.result.assetMs },
    render: render.m,
    renderBreakdown: {
      clipsMs: render.result.clipsMs,
      assemblyMs: render.result.assemblyMs,
      finishMs: render.result.finishMs,
      encoders: render.result.encoderSummary,
      rendererPeakRssMb: render.result.peakRssMb,
    },
    shots: plan.result.sequence.shots.map((s, i) => ({
      shotId: s.shotId,
      durationSec: s.durationSec,
      shotType: s.shotType,
      camera: s.cameraMovement,
      motionClass: render.result.clips[i]?.motionClass,
      productionMode: render.result.clips[i]?.productionMode,
      asset: s.visualAssets[0] ? `${s.visualAssets[0].provider}:${s.visualAssets[0].assetId}` : "none",
      alignment: s.alignment?.score,
      metadata: (s.visualAssets[0]?.metadataText || "").slice(0, 80),
    })),
    qa: summarize(qaDirected),
  },
  limitations: qaDirected.limitations,
};
fs.writeFileSync(path.join(outDir, "benchmark.json"), JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify(report, null, 2));
