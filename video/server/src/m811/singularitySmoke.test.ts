/**
 * M8.11 — Real-job smoke for the singularity loop.
 * Generates a short autonomous CREATE job through the actual pipeline, then runs
 * the TikTok readiness/optimization pass on the real MP4. This is the smoke that
 * catches render/audio/freeze regressions that unit fixtures can miss.
 *
 * Honesty: this checks technical/retention blockers only, not virality. No paid
 * Grok/xAI, no TikTok publish, no commit/push from the loop.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";
import { prepareTikTokReadyVideo } from "./tiktokReadiness.js";

const tmpDirs: string[] = [];

describe("M8.11 singularity real-job smoke", () => {
  test("renders a short job and passes the TikTok readiness/optimization gate", { timeout: 180_000 }, async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevGrok = process.env.M811_GROK_VISION_QA;
    const prevTt = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    process.env.AGENT_LLM = "off";
    process.env.M811_GROK_VISION_QA = "0";
    process.env.M811_TIKTOK_AUTO_PUBLISH = "0";
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-singularity-smoke-"));
    tmpDirs.push(tmp);

    try {
      const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(tmp, "m810") });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmp, "m811"),
        m810Creator: m810,
      });

      const res = await service.triggerAutonomousCreate({
        tenantId: "tenant-singularity-smoke",
        ownerId: "owner-singularity-smoke",
        topic: "Merge Sort Algorithm",
        async: false,
        produceVideo: true,
      });

      assert.notEqual(res.job.state, "FAILED", `smoke job failed: ${res.job.error?.code ?? "unknown"}`);
      assert.ok(res.job.artifacts.length > 0, "expected at least one artifact");

      const video = service.getJobVideoArtifact(res.job.jobId, "tenant-singularity-smoke");
      assert.ok(video.filePath && fs.existsSync(video.filePath), "generated MP4 is missing");
      assert.ok((video.bytes ?? 0) > 50_000, `generated MP4 too small: ${video.bytes} bytes`);

      const prepared = await prepareTikTokReadyVideo({
        mp4Path: video.filePath,
        safeZoneCompliant: video.mediaDetails?.tiktokSafeZoneCompliant ?? true,
        voiceUsed: video.mediaDetails?.voiceUsed ?? true,
      });

      assert.notEqual(
        prepared.report.status,
        "NEEDS_REVIEW",
        `smoke video still needs review: ${JSON.stringify(prepared.report.blockers)}`,
      );
      assert.ok(
        prepared.report.blockers.length === 0,
        `smoke video blockers: ${JSON.stringify(prepared.report.blockers)}`,
      );
      assert.ok(
        fs.existsSync(prepared.outputPath),
        `optimized/ready output missing: ${prepared.outputPath}`,
      );
      assert.ok(
        fs.statSync(prepared.outputPath).size > 50_000,
        `optimized/ready output too small: ${fs.statSync(prepared.outputPath).size} bytes`,
      );
      assert.ok(
        (prepared.report.metrics.durationSec ?? 0) >= 6,
        `smoke video too short: ${prepared.report.metrics.durationSec}s`,
      );

      // Keep the result honest for the loop log: report what was checked.
      console.log(
        JSON.stringify({
          job: res.job.jobId,
          state: res.job.state,
          videoBytes: video.bytes,
          readiness: prepared.report.status,
          score: prepared.report.score,
          durationSec: prepared.report.metrics.durationSec,
          freezeRatio: prepared.report.metrics.freezeRatio,
          longestFreezeSec: prepared.report.metrics.longestFreezeSec,
          optimized: prepared.optimized,
          outputPath: prepared.outputPath,
        }),
      );
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      if (prevGrok === undefined) delete process.env.M811_GROK_VISION_QA;
      else process.env.M811_GROK_VISION_QA = prevGrok;
      if (prevTt === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH;
      else process.env.M811_TIKTOK_AUTO_PUBLISH = prevTt;
      if (prevPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL;
      else process.env.TIKTOK_PRIVACY_LEVEL = prevPrivacy;
    }
  });
});

after(() => {
  for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
});