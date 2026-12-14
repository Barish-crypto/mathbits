/**
 * P1.2 controlled regression experiment.
 *
 * Isolates camera, lighting, medium accent, and missing-direction/legacy rendering.
 * All renders use identical source experience, scene count, duration, resolution,
 * FPS, audio (none), subtitles (none), and encoding settings.
 *
 * This script writes only under P1_2_artifacts/experiment. It does not publish.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { M810UniversalExperienceCreator } from "../../server/src/m810/index.js";
import { M811AutonomousCreatorService } from "../../server/src/m811/autonomousCreator.js";
import { renderExperienceToMp4 } from "../../server/src/m89/videoExporter.js";
import type { M87ComposedExperience } from "../../server/src/m87/types.js";
import type { P1SceneDirection, P1VisualMedium } from "../../server/src/p1/types.js";

const EXPERIMENT_ROOT = path.resolve(process.cwd(), "P1_2_artifacts", "experiment");

const options = {
  width: 540,
  height: 960,
  fps: 30,
  bitrateKbps: 1200,
  includeAudio: false,
  includeSubtitles: false,
  includeQualityReport: false,
  targetDurationSec: 9,
  acknowledgeWarnings: true,
  maxArtifactBytes: 100 * 1024 * 1024,
  timeoutMs: 120_000,
} as const;

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "Controlled P1.2 experiment; the domain renderer remains unchanged.",
    visualMedium,
    visualMetaphor: "A controlled test metaphor that is not a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Even.",
    rationale: "Used only to isolate one creative dimension.",
  };
}

function withDirections(
  experience: M87ComposedExperience,
  medium: P1VisualMedium,
  camera: string,
  lightingColor: string
): M87ComposedExperience {
  const next = structuredClone(experience);
  next.creativeDirection = structuredClone(experience.creativeDirection);
  next.scenes = experience.scenes.map((scene, index) => ({
    ...scene,
    creativeDirection: makeDirection(
      index,
      medium,
      camera,
      lightingColor
    ),
  }));
  return next;
}

function withoutDirection(experience: M87ComposedExperience): M87ComposedExperience {
  const next = structuredClone(experience);
  next.creativeDirection = undefined;
  next.scenes = experience.scenes.map((scene) => ({
    ...scene,
    creativeDirection: undefined,
  }));
  return next;
}

function run(cmd: string, args: string[]): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync(cmd, args, { encoding: "utf8" });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

function probe(file: string) {
  const result = run("ffprobe", [
    "-v",
    "error",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    file,
  ]);
  if (result.status !== 0) throw new Error(`ffprobe failed for ${file}: ${result.stderr}`);
  const info = JSON.parse(result.stdout) as {
    format?: { duration?: string; size?: string; format_name?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      pix_fmt?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      channels?: number;
      duration?: string;
    }>;
  };
  const video = (info.streams ?? []).find((s) => s.codec_type === "video");
  const audio = (info.streams ?? []).find((s) => s.codec_type === "audio");
  return {
    path: file,
    formatName: info.format?.format_name ?? null,
    sizeBytes: Number(info.format?.size ?? 0),
    durationSec: Number(info.format?.duration ?? 0),
    video: video
      ? {
          codec: video.codec_name ?? null,
          pixFmt: video.pix_fmt ?? null,
          width: video.width ?? null,
          height: video.height ?? null,
          rFrameRate: video.r_frame_rate ?? null,
          durationSec: video.duration ? Number(video.duration) : null,
        }
      : null,
    audio: audio
      ? { codec: audio.codec_name ?? null, channels: audio.channels ?? null }
      : null,
  };
}

function compareVideos(a: string, b: string): { psnrAvg: number | null; ssimAll: number | null; psnrRaw: string; ssimRaw: string } {
  const psnr = run("ffmpeg", [
    "-v",
    "info",
    "-i",
    a,
    "-i",
    b,
    "-filter_complex",
    "[0:v][1:v]psnr=stats_file=-",
    "-f",
    "null",
    "-",
  ]);
  const ssim = run("ffmpeg", [
    "-v",
    "info",
    "-i",
    a,
    "-i",
    b,
    "-filter_complex",
    "[0:v][1:v]ssim=stats_file=-",
    "-f",
    "null",
    "-",
  ]);
  const psnrText = `${psnr.stdout}\n${psnr.stderr}`;
  const ssimText = `${ssim.stdout}\n${ssim.stderr}`;
  const psnrValues = [...psnrText.matchAll(/psnr_avg:([\d.inf]+)/g)]
    .map((m) => m[1])
    .filter((v): v is string => Boolean(v))
    .filter((v) => v !== "inf")
    .map(Number);
  const ssimValues = [...ssimText.matchAll(/All:([0-9.]+)/g)]
    .map((m) => Number(m[1]))
    .filter((v) => Number.isFinite(v));
  return {
    psnrAvg: psnrValues.length > 0 ? psnrValues.reduce((a, b) => a + b, 0) / psnrValues.length : null,
    ssimAll: ssimValues.length > 0 ? ssimValues.reduce((a, b) => a + b, 0) / ssimValues.length : null,
    psnrRaw: psnrText.slice(-4000),
    ssimRaw: ssimText.slice(-4000),
  };
}

function frameHash(file: string, atSec: number): string {
  const result = run("ffmpeg", [
    "-v",
    "error",
    "-ss",
    atSec.toFixed(3),
    "-i",
    file,
    "-frames:v",
    "1",
    "-f",
    "image2pipe",
    "-vcodec",
    "png",
    "-",
  ]);
  if (result.status !== 0) throw new Error(`frame extraction failed for ${file}: ${result.stderr}`);
  return crypto.createHash("sha256").update(result.stdout).digest("hex");
}

async function renderPair(
  pairName: string,
  experienceA: M87ComposedExperience,
  experienceB: M87ComposedExperience,
  labelA: string,
  labelB: string
) {
  fs.rmSync(path.join(EXPERIMENT_ROOT, pairName), { recursive: true, force: true });
  const outA = path.join(EXPERIMENT_ROOT, pairName, "a");
  const outB = path.join(EXPERIMENT_ROOT, pairName, "b");
  const started = Date.now();
  const resultA = await renderExperienceToMp4({ experience: experienceA, outputDir: outA, options });
  const resultB = await renderExperienceToMp4({ experience: experienceB, outputDir: outB, options });
  const durationSec = resultA.expectedDurationSec;
  const compare = compareVideos(resultA.mp4Path, resultB.mp4Path);
  const metrics = {
    pair: pairName,
    labels: { a: labelA, b: labelB },
    elapsedMs: Date.now() - started,
    control: {
      sourceExperience: "M811 Merge Sort Algorithm experience (3 scenes)",
      sceneCount: experienceA.scenes.length,
      targetDurationSec: options.targetDurationSec,
      width: options.width,
      height: options.height,
      fps: options.fps,
      bitrateKbps: options.bitrateKbps,
      audio: "none (includeAudio=false)",
      subtitles: "none (includeSubtitles=false)",
      encoding: "H.264/yuv420p, same settings for both arms",
    },
    a: {
      ...probe(resultA.mp4Path),
      output: resultA,
      frameHashAt2s: frameHash(resultA.mp4Path, 2),
      p1ExecutionReport: resultA.p1ExecutionReportPath
        ? fs.readFileSync(resultA.p1ExecutionReportPath, "utf8")
        : null,
    },
    b: {
      ...probe(resultB.mp4Path),
      output: resultB,
      frameHashAt2s: frameHash(resultB.mp4Path, 2),
      p1ExecutionReport: resultB.p1ExecutionReportPath
        ? fs.readFileSync(resultB.p1ExecutionReportPath, "utf8")
        : null,
    },
    psnrAvg: compare.psnrAvg,
    ssimAll: compare.ssimAll,
    psnrRaw: compare.psnrRaw,
    ssimRaw: compare.ssimRaw,
  };
  fs.writeFileSync(
    path.join(EXPERIMENT_ROOT, pairName, "metrics.json"),
    JSON.stringify(metrics, null, 2)
  );
  fs.writeFileSync(
    path.join(EXPERIMENT_ROOT, pairName, "psnr.log"),
    compare.psnrRaw
  );
  fs.writeFileSync(
    path.join(EXPERIMENT_ROOT, pairName, "ssim.log"),
    compare.ssimRaw
  );
  return metrics;
}

async function main() {
  fs.mkdirSync(EXPERIMENT_ROOT, { recursive: true });
  fs.rmSync(path.join(EXPERIMENT_ROOT, "experiment_metrics.json"), { force: true });

  const root = path.resolve(process.cwd(), "P1_2_artifacts", "m810_store");
  fs.rmSync(root, { recursive: true, force: true });
  const m810 = new M810UniversalExperienceCreator({ storeDir: root });
  const service = new M811AutonomousCreatorService({ storeDir: path.join(root, "m811"), m810Creator: m810 });

  console.log("Creating M811 experience ...");
  const res = await service.triggerAutonomousCreate({
    tenantId: "tenant-p12-experiment",
    ownerId: "tenant-p12-experiment",
    topic: "Merge Sort Algorithm",
    async: false,
    produceVideo: false,
    durationTargetSec: 9,
    sceneCount: 3,
    audioMode: "music_only",
  });
  const job = m810.getJob(res.job.m810JobId!, { id: "tenant-p12-experiment", role: "owner" });
  if (!job?.experience) throw new Error("M811 did not return an M8.7 experience");
  const base = job.experience;
  console.log(`Base experience: ${base.scenes.length} scenes, ${base.scenes.reduce((a, s) => a + s.durationSec, 0).toFixed(1)}s authored`);

  const algorithm = "algorithm_animation" as const;
  const abstract = "abstract_conceptual" as const;

  const pairs: Array<{
    name: string;
    a: M87ComposedExperience;
    b: M87ComposedExperience;
    labelA: string;
    labelB: string;
  }> = [
    {
      name: "01_camera_vs_neutral",
      a: withDirections(base, algorithm, "Static locked-off camera.", "Neutral studio light."),
      b: withDirections(base, algorithm, "Slow macro push-in across the header fields.", "Warm amber with cyan accents."),
      labelA: "camera static + lighting neutral",
      labelB: "camera push-in + lighting warm (medium held at algorithm_animation)",
    },
    {
      name: "02_lighting_vs_neutral",
      a: withDirections(base, algorithm, "Static locked-off camera.", "Neutral studio light."),
      b: withDirections(base, algorithm, "Static locked-off camera.", "Warm amber with cyan accents."),
      labelA: "lighting neutral (camera static, medium algorithm)",
      labelB: "lighting warm (camera static, medium algorithm)",
    },
    {
      name: "03_medium_accent_vs_algorithm",
      a: withDirections(base, algorithm, "Static locked-off camera.", "Neutral studio light."),
      b: withDirections(base, abstract, "Static locked-off camera.", "Neutral studio light."),
      labelA: "medium algorithm_animation (accent #f6b73c)",
      labelB: "medium abstract_conceptual (accent #7ee0ff)",
    },
    {
      name: "04_missing_direction_vs_legacy",
      a: withDirections(base, algorithm, "Static locked-off camera.", "Neutral studio light."),
      b: withoutDirection(base),
      labelA: "P1 neutral direction (M8.9 lavfi path)",
      labelB: "no P1 direction (legacy viral engine)",
    },
  ];

  const results: Array<Record<string, unknown>> = [];
  for (const pair of pairs) {
    console.log(`Rendering ${pair.name} ...`);
    const metrics = await renderPair(pair.name, pair.a, pair.b, pair.labelA, pair.labelB);
    results.push(metrics);
    console.log(
      `  ${pair.name}: PSNR=${metrics.psnrAvg ?? "inf"} SSIM=${metrics.ssimAll ?? "n/a"} ` +
        `hashA=${metrics.a.frameHashAt2s.slice(0, 12)} hashB=${metrics.b.frameHashAt2s.slice(0, 12)}`
    );
  }

  fs.writeFileSync(
    path.join(EXPERIMENT_ROOT, "experiment_metrics.json"),
    JSON.stringify(
      {
        schemaVersion: "p1.2.experiment.v1",
        generatedAt: new Date().toISOString(),
        note: "PSNR/SSIM are engineering difference metrics, not video quality scores. Frame hashes are raw PNG frame hashes.",
        results,
      },
      null,
      2
    )
  );
  console.log(`Wrote ${path.join(EXPERIMENT_ROOT, "experiment_metrics.json")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});