/**
 * Real E2E 9:16 MP4 Validation for Extended Domains:
 *   1. Merge Sort (M8.4 real divide-and-conquer trace)
 *   2. Calculus Derivatives and Integrals (M8.4 real secant -> tangent -> Simpson integral)
 *   3. Projectile Motion (M8.5 real RK4 Earth vacuum vs Mars gravity vs Air drag)
 *   4. DNA Replication (M8.5 real Watson-Crick helix, replication fork, NCBI codon translation)
 */
import fs from "node:fs";
import path from "node:path";
import { M811AutonomousCreatorService } from "../src/m811/autonomousCreator.js";
import { M810UniversalExperienceCreator } from "../src/m810/index.js";
import { M89UniversalExperienceExporter } from "../src/m89/index.js";
import { trackedExecFile } from "../src/utils/trackedExec.js";
import { getFFmpegCommand } from "../src/utils/platform.js";

const outRoot = path.resolve("data/m31_domains_qa");
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });

const exporter = new M89UniversalExperienceExporter({ exportRootDir: path.join(outRoot, "m89_exports") });
const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(outRoot, "m810_store"), exporter });
const svc = new M811AutonomousCreatorService({ storeDir: path.join(outRoot, "m811_store"), m810Creator: m810, exporter });

const topics = [
  "Merge Sort",
  "Calculus Derivatives and Integrals",
  "Projectile Motion",
  "DNA Replication",
];

const summary: unknown[] = [];

for (const topic of topics) {
  const res = await svc.triggerAutonomousCreate({
    tenantId: "qa-domains",
    ownerId: "qa-domains",
    async: false,
    produceVideo: true,
    _testForceTopic: topic,
  });
  const job = res.job;
  const mp4 = job.artifacts.find((a) => a.kind === "video_mp4");
  const frameDir = path.join(outRoot, "frames", job.jobId);
  fs.mkdirSync(frameDir, { recursive: true });
  const frames: Record<string, string> = {};

  if (mp4 && fs.existsSync(mp4.filePath)) {
    const dur = mp4.mediaDetails?.durationSec ?? 18;
    const stamps: Array<[string, number]> = [
      ["s1", 2.5],
      ["s2", Math.min(dur - 2, 9.5)],
      ["s3", Math.max(0.5, dur - 1.2)],
    ];
    for (const [tag, sec] of stamps) {
      const p = path.join(frameDir, `${tag}_${sec.toFixed(1)}s.png`);
      await trackedExecFile(
        getFFmpegCommand(),
        ["-y", "-ss", String(sec), "-i", mp4.filePath, "-frames:v", "1", p],
        { timeout: 20_000 }
      );
      frames[tag] = p;
    }
  }

  summary.push({
    topic,
    state: job.state,
    error: job.error,
    quality: job.quality?.releaseDecision,
    score: job.quality?.overallScore,
    hook: job.tiktokIntegration?.contentIntelligence?.selectedHook,
    music: job.audioSubtitleStatus?.musicTrackTitle,
    mp4Path: mp4?.filePath,
    bytes: mp4?.bytes,
    sha256: mp4?.sha256,
    durationSec: mp4?.mediaDetails?.durationSec,
    dims: `${mp4?.mediaDetails?.width}x${mp4?.mediaDetails?.height}`,
    freezeEvents: job.tiktokIntegration?.mediaVerification?.mp4DeepInspect?.freezeEvents,
    audioPassed: job.tiktokIntegration?.mediaVerification?.audioGates?.passed,
    cuePastMedia: job.tiktokIntegration?.mediaVerification?.subtitleSync?.cuePastMediaDuration,
    safeZone: job.tiktokIntegration?.mediaVerification?.tiktokSafeZoneCompliant,
    frames,
  });
}

fs.writeFileSync(path.join(outRoot, "summary.json"), JSON.stringify(summary, null, 2), "utf8");
console.log(JSON.stringify(summary, null, 2));
