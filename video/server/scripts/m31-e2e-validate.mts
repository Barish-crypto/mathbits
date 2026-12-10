/**
 * M31 End-to-End Real MP4 Validation Script
 *
 * Produces real 9:16 vertical MP4 videos through the production M8.11 Autonomous Creator
 * pipeline (reusing M8.10, M8.7, M8.8, M8.9, M14, M15, M15.3, M28, M29, M30) for:
 *   1. Bitcoin Proof of Work
 *   2. Neural Network Forward Propagation
 *   3. A* Pathfinding
 *
 * Publishes NOTHING. Fabricates NO TikTok metrics. Zero paid API calls ($0).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { M811AutonomousCreatorService } from "../src/m811/index.js";
import { M810UniversalExperienceCreator } from "../src/m810/index.js";
import { businessIntelligenceDataLayer } from "../src/businessIntelligence/index.js";
import { getFFmpegCommand, getFFprobeCommand } from "../src/utils/platform.js";

const execFileAsync = promisify(execFile);
const FFMPEG = getFFmpegCommand();
const FFPROBE = getFFprobeCommand();

const outRoot = path.resolve(process.cwd(), "data", "m31_e2e_validation");
fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });

const m810 = new M810UniversalExperienceCreator({
  storeDir: path.join(outRoot, "m810_store"),
});
const creator = new M811AutonomousCreatorService({
  storeDir: path.join(outRoot, "m811_store"),
  m810Creator: m810,
});

function sha256(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

const topics = [
  "Bitcoin Proof of Work",
  "Neural Network Forward Propagation",
  "A* Pathfinding",
];

const results: Array<Record<string, unknown>> = [];

for (const topic of topics) {
  const t0 = Date.now();
  const trigger = await creator.triggerAutonomousCreate({
    tenantId: "m31-e2e-validator",
    ownerId: "m31-e2e-owner",
    async: false,
    produceVideo: true,
    _testForceTopic: topic,
  });
  const wallMs = Date.now() - t0;
  const job = trigger.job;

  const mp4Art = job.artifacts.find((a) => a.kind === "video_mp4");
  const srtArt = job.artifacts.find((a) => a.kind === "subtitle_srt");

  let ffprobeData: {
    format?: { format_name?: string; duration?: string; size?: string; bit_rate?: string };
    streams?: Array<Record<string, unknown>>;
  } | null = null;
  const extractedFrames: Array<{
    label: string;
    timestampSec: number;
    path: string;
    bytes: number;
    sha256: string;
  }> = [];

  if (mp4Art && fs.existsSync(mp4Art.filePath)) {
    const { stdout } = await execFileAsync(FFPROBE, [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      mp4Art.filePath,
    ]);
    ffprobeData = JSON.parse(stdout);
    const dur = Number(ffprobeData?.format?.duration ?? 12);
    const stamps = [
      { label: "start", t: Math.min(1.0, Number((dur * 0.1).toFixed(2))) },
      { label: "mid", t: Number((dur * 0.5).toFixed(2)) },
      { label: "end", t: Number(Math.max(0.5, dur - 1.0).toFixed(2)) },
    ];
    const framesDir = path.join(outRoot, "extracted_frames", job.jobId);
    fs.mkdirSync(framesDir, { recursive: true });
    for (const s of stamps) {
      const fPath = path.join(framesDir, `${s.label}_${s.t.toFixed(2)}s.png`);
      await execFileAsync(FFMPEG, ["-y", "-ss", String(s.t), "-i", mp4Art.filePath, "-frames:v", "1", fPath]);
      extractedFrames.push({
        label: s.label,
        timestampSec: s.t,
        path: fPath,
        bytes: fs.statSync(fPath).size,
        sha256: sha256(fPath),
      });
    }
  }

  const srtContent = srtArt && fs.existsSync(srtArt.filePath) ? fs.readFileSync(srtArt.filePath, "utf8") : "";

  const videoStream = (ffprobeData?.streams ?? []).find((s) => s.codec_type === "video");
  const audioStream = (ffprobeData?.streams ?? []).find((s) => s.codec_type === "audio");

  results.push({
    topic,
    jobId: job.jobId,
    state: job.state,
    wallMs,
    performance: job.performance,
    topicSelection: {
      selectedTopic: job.topicSelection?.selectedTopic,
      domain: job.topicSelection?.domain,
      trendingClaimed: job.topicSelection?.trendingClaimed,
    },
    semanticTruth: job.semanticTruth,
    research: {
      factsCount: job.research?.establishedFacts.length ?? 0,
      establishedFacts: job.research?.establishedFacts ?? [],
      sourceProvenance: job.research?.sourceProvenance ?? [],
      checksPassed: job.research?.domainVerificationChecks.filter((c) => c.passed).length ?? 0,
      checksTotal: job.research?.domainVerificationChecks.length ?? 0,
      fabricatedCitations: job.research?.fabricatedCitations,
    },
    skillRouting: job.skillRouting.map((s) => ({ skillId: s.skillId, stage: s.stage })),
    modelsExecuted: job.modelsExecuted,
    sceneCount: job.sceneCount,
    audioSubtitleStatus: job.audioSubtitleStatus,
    quality: job.quality,
    tiktokIntegration: job.tiktokIntegration,
    artifacts: job.artifacts.map((a) => ({
      kind: a.kind,
      fileName: a.fileName,
      filePath: a.filePath,
      bytes: a.bytes,
      sha256: a.sha256,
      validationStatus: a.validationStatus,
      mediaDetails: a.mediaDetails,
    })),
    ffprobe: {
      formatName: ffprobeData?.format?.format_name ?? null,
      durationSec: Number(ffprobeData?.format?.duration ?? 0),
      sizeBytes: Number(ffprobeData?.format?.size ?? 0),
      bitRate: Number(ffprobeData?.format?.bit_rate ?? 0),
      videoStream: videoStream
        ? {
            codec_name: videoStream.codec_name,
            width: videoStream.width,
            height: videoStream.height,
            r_frame_rate: videoStream.r_frame_rate,
            pix_fmt: videoStream.pix_fmt,
          }
        : null,
      audioStream: audioStream
        ? {
            codec_name: audioStream.codec_name,
            sample_rate: audioStream.sample_rate,
            channels: audioStream.channels,
          }
        : null,
    },
    extractedFrames,
    srtPreview: srtContent.split("\n").slice(0, 18).join("\n"),
  });
}

const m29Stats = businessIntelligenceDataLayer.m811AutonomousStats(
  path.join(outRoot, "m811_store", "m811_jobs.json")
);

const summary = {
  executedAt: new Date().toISOString(),
  outRoot,
  publishedToTikTok: false,
  tiktokPerformanceClaimed: false,
  m29Stats,
  results,
};

const outFile = path.join(outRoot, "m31_e2e_evidence.json");
fs.writeFileSync(outFile, JSON.stringify(summary, null, 2), "utf8");
console.log("E2E_DONE:", outFile);
for (const r of results) {
  const mp4 = (r.artifacts as Array<{ kind: string; filePath: string; sha256: string; bytes: number }>).find(
    (a) => a.kind === "video_mp4"
  );
  const fp = r.ffprobe as {
    durationSec: number;
    videoStream?: { width: number; height: number; r_frame_rate: string; codec_name: string } | null;
    audioStream?: { codec_name: string; channels: number } | null;
  };
  const ti = r.tiktokIntegration as {
    contentIntelligence?: { overallHeuristicScore?: number; selectedHook?: string };
    mediaVerification?: {
      tiktokSafeZoneCompliant?: boolean;
      subtitleSync?: { cuePastMediaDuration?: boolean; cues?: number; lastCueEndSec?: number };
      audioGates?: { passed?: boolean; silenceRatio?: number; clipped?: boolean; peakDb?: number };
      mp4DeepInspect?: { freezeEvents?: number; duplicatePairs?: number; sampledFrames?: number; gateFailed?: boolean };
    };
    distribution?: { publishedLive?: boolean; accountAuthStatus?: string };
    analyticsAndAutopilot?: { m29BusinessIntelligence?: { tiktokPerformanceStatus?: string; views?: unknown } };
  } | null;
  console.log(
    JSON.stringify({
      topic: r.topic,
      state: r.state,
      wallMs: r.wallMs,
      m88Score: (r.quality as { overallScore?: number } | null)?.overallScore,
      release: (r.quality as { releaseDecision?: string } | null)?.releaseDecision,
      mp4Path: mp4?.filePath,
      mp4Bytes: mp4?.bytes,
      mp4Sha256: mp4?.sha256,
      video: fp.videoStream
        ? `${fp.videoStream.codec_name} ${fp.videoStream.width}x${fp.videoStream.height}@${fp.videoStream.r_frame_rate}`
        : null,
      audio: fp.audioStream ? `${fp.audioStream.codec_name} ${fp.audioStream.channels}ch` : null,
      durSec: fp.durationSec,
      safeZone: ti?.mediaVerification?.tiktokSafeZoneCompliant,
      cuePastMedia: ti?.mediaVerification?.subtitleSync?.cuePastMediaDuration,
      subCues: ti?.mediaVerification?.subtitleSync?.cues,
      audioPassed: ti?.mediaVerification?.audioGates?.passed,
      peakDb: ti?.mediaVerification?.audioGates?.peakDb,
      m15Score: ti?.contentIntelligence?.overallHeuristicScore,
      m28Published: ti?.distribution?.publishedLive,
      m29TikTok: ti?.analyticsAndAutopilot?.m29BusinessIntelligence?.tiktokPerformanceStatus,
    })
  );
}
