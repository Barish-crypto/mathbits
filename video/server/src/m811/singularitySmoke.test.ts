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
  // Timeout 600s: chạy riêng smoke này ~110s trên máy 1.5 CPU, nhưng trong
  // full suite nhiều file render FFmpeg chạy song song tranh CPU (test 4
  // m811: 225s riêng -> 639s trong suite) nên trần 180s cũ bị chạm dù job
  // vẫn tiến triển bình thường. Đây là giới hạn vô lý so với việc test làm
  // (render thật + readiness re-encode), không phải treo/deadlock.
  test("renders a short job and passes the TikTok readiness/optimization gate", { timeout: 600_000 }, async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevGrok = process.env.M811_GROK_VISION_QA;
    const prevTt = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const prevRenderFps = process.env.M811_RENDER_FPS;
    const prevPreset = process.env.M89_X264_PRESET;
    process.env.AGENT_LLM = "off";
    process.env.M811_GROK_VISION_QA = "0";
    process.env.M811_TIKTOK_AUTO_PUBLISH = "0";
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";
    // Smoke load reduction (CI 2-core runners timed out at 180s rendering the
    // default 24s Format B plan at 60fps, plus readiness re-encode): 30fps is
    // still inside the readiness gate (>=30fps, 1080x1920, 8-30s) and the
    // explicit 10s/2-scene job below keeps real MP4 + gate verification.
    process.env.M811_RENDER_FPS = "30";
    process.env.M89_X264_PRESET = "ultrafast";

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
        durationTargetSec: 8, // tối thiểu readiness gate, giảm tải CI
        audioMode: "music_only",
        // Explicit overlay also skips the QA repair re-render loop (a second
        // full 1080x1920 render); readiness gate below still verifies the MP4.
        // Chỉ label ngắn: hook/payoff/comment chữ lớn giữa khung bị QA
        // BIG_CENTER_TEXT chặn và kích hoạt repair render lại toàn bộ,
        // làm smoke vượt timeout CI dù MP4 gốc hợp lệ.
        textOverlay: [
          { role: "label", text: "Chia để trị", fromSec: 0, toSec: 3 },
          { role: "label", text: "O(n log n)", fromSec: 5, toSec: 7.5 },
        ],
        sceneCount: 2,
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
      if (prevRenderFps === undefined) delete process.env.M811_RENDER_FPS;
      else process.env.M811_RENDER_FPS = prevRenderFps;
      if (prevPreset === undefined) delete process.env.M89_X264_PRESET;
      else process.env.M89_X264_PRESET = prevPreset;
    }
  });
});

after(() => {
  for (const dir of tmpDirs) fs.rmSync(dir, { recursive: true, force: true });
});