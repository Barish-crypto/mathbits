/**
 * M4.3 Phase I — Live End-to-End Production Experiments A, B, C.
 * Runs the real 16-stage M43TopicToVideoOrchestrator with real M3 KnowledgeService,
 * real M4.2 domain plugins, real local TTS + rotated music, real ASS subtitles,
 * real FFmpeg 1080x1920@30fps AAC 48kHz encoding, real FFprobe, and real QC.
 */
import fs from "node:fs";
import path from "node:path";
import { M43TopicToVideoOrchestrator, verifyArtifactIntegrity } from "../src/m43/index.js";

const EXPERIMENTS = [
  {
    key: "A",
    label: "Mathematics",
    topic: "Quadratic function y = x² - 2x - 3",
    targetDurationSec: 52,
  },
  {
    key: "B",
    label: "Physics",
    topic: "Projectile motion",
    targetDurationSec: 52,
  },
  {
    key: "C",
    label: "Biology",
    topic: "DNA replication",
    targetDurationSec: 52,
  },
] as const;

async function main() {
  const orch = new M43TopicToVideoOrchestrator();
  const summaries: unknown[] = [];

  const resumeIds = process.argv.slice(2);
  for (let i = 0; i < EXPERIMENTS.length; i++) {
    const exp = EXPERIMENTS[i]!;
    let jobId = resumeIds[i];
    if (jobId) {
      console.log(`\n=== Resuming M4.3 Experiment ${exp.key}: ${exp.label} (${jobId}) ===`);
    } else {
      console.log(`\n=== Running M4.3 Experiment ${exp.key}: ${exp.label} (${exp.topic}) ===`);
      const job = orch.createJob({
        topic: exp.topic,
        language: "vi",
        targetAudience: "high-school & general learners",
        orientation: "vertical_9x16",
        targetDurationSec: exp.targetDurationSec,
        config: {
          executionMode: "parallel_safe",
          audioMode: "voice_and_music",
          runMediaRender: true,
          width: 1080,
          height: 1920,
          fps: 30,
          audioSampleRate: 48000,
        },
      });
      jobId = job.jobId;
    }
    const done = await orch.runJob(jobId);
    const qcArt = orch.store.getLatestArtifact(done.jobId, "qc_report");
    const trArt = orch.store.getLatestArtifact(done.jobId, "traceability_manifest");
    const mp4Art = orch.store.getLatestArtifact(done.jobId, "final_mp4");

    const qc = qcArt && fs.existsSync(qcArt.filePath) ? JSON.parse(fs.readFileSync(qcArt.filePath, "utf-8")) : null;
    const tr = trArt && fs.existsSync(trArt.filePath) ? JSON.parse(fs.readFileSync(trArt.filePath, "utf-8")) : null;
    const mp4Integrity = mp4Art ? verifyArtifactIntegrity(mp4Art) : { valid: false, reason: "missing" };

    const summary = {
      experiment: exp.key,
      label: exp.label,
      jobId: done.jobId,
      status: done.status,
      domainId: done.domainId,
      conceptId: done.conceptId,
      executionModeLabel: done.executionModeLabel,
      finalVideo: done.finalVideo,
      mp4Sha256Verified: mp4Integrity.valid,
      artifactCount: done.artifacts.length,
      artifacts: done.artifacts.map((a) => ({
        artifactId: a.artifactId,
        type: a.type,
        version: a.version,
        filePath: a.filePath,
        sha256: a.sha256,
        sizeBytes: a.sizeBytes,
      })),
      stages: Object.values(done.stages).map((s) => ({
        stageId: s.stageId,
        status: s.status,
        durationMs: s.durationMs,
        attempts: s.attempts,
        error: s.error,
      })),
      qc: qc
        ? {
            automatedVerdict: qc.automatedVerdict,
            overallVerdict: qc.overallVerdict,
            warnings: qc.warnings,
            failures: qc.failures,
            notVerifiedItems: qc.notVerifiedItems,
            ffprobe: qc.ffprobe,
          }
        : null,
      traceability: tr
        ? {
            knowledgeStorePath: tr.knowledgeStorePath,
            sourcesCount: tr.sources?.length ?? 0,
            claimsCount: tr.claims?.length ?? 0,
            linksCount: tr.links?.length ?? 0,
          }
        : null,
    };
    summaries.push(summary);
    console.log(
      `Done ${exp.key}: jobId=${done.jobId} status=${done.status} mp4=${done.finalVideo?.mp4Path} sha256Valid=${mp4Integrity.valid} autoQC=${qc?.automatedVerdict} overallQC=${qc?.overallVerdict}`
    );
  }

  const outJson = path.resolve(process.cwd(), "outputs", "m43", "m43_live_experiments_summary.json");
  fs.mkdirSync(path.dirname(outJson), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(summaries, null, 2), "utf-8");
  console.log(`\nSaved summary to ${outJson}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
