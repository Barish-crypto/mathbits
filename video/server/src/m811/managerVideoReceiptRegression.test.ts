import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildManagerJobPlan,
  isValidTopologicalPlan,
  MANAGER_MAX_JOB_RETRIES,
  ManagerAgent,
} from "../agents/manager.js";
import { AGENT_CATALOG } from "../agents/agentRegistry.js";
import { probeRenderReceipt, VideoGeneratorAgent } from "../agents/videoGenerator.js";
import { getFFmpegCommand } from "../utils/platform.js";

const here = dirname(fileURLToPath(import.meta.url));
const creator = readFileSync(join(here, "autonomousCreator.ts"), "utf8");
const ctx = {
  jobId: "job-test",
  workflowId: "wf-test",
  userId: "user-1",
  budgetCents: 0,
  spentCents: 0,
  logger: () => {},
};

function hasFfmpeg(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("Manager JobPlan được pipeline tiêu thụ thật", () => {
  it("buildManagerJobPlan: scene budget theo duration + retry policy", () => {
    const plan90 = buildManagerJobPlan({
      stageOrder: AGENT_CATALOG.map((a) => a.stage),
      durationTargetSec: 90,
    });
    assert.equal(plan90.sceneBudget, 15);
    assert.equal(plan90.retryPolicy.maxJobRetries, MANAGER_MAX_JOB_RETRIES);
    assert.ok(isValidTopologicalPlan(plan90.stageOrder));
    const plan32 = buildManagerJobPlan({
      stageOrder: AGENT_CATALOG.map((a) => a.stage),
      durationTargetSec: 32,
    });
    assert.equal(plan32.sceneBudget, 5);
  });

  it("ManagerAgent output mang jobPlan khớp sceneBudget", async () => {
    const res = await new ManagerAgent().execute(
      { jobId: "j", userId: "u", topic: "Vì sao dơi không mù", mode: "m811", language: "vi", durationTargetSec: 90 },
      ctx
    );
    assert.ok(res.success, res.error);
    assert.equal(res.data?.jobPlan?.sceneBudget, res.data?.sceneBudget);
    assert.equal(res.data?.jobPlan?.durationTargetSec, 90);
  });

  it("pipeline: sceneBudget lái requestedSceneCount + DesignPlan, retryJob dùng policy Manager", () => {
    assert.match(creator, /getManagerJobPlan\(\)/);
    assert.match(creator, /requestedSceneCount = managerJobPlan\.sceneBudget/);
    assert.match(creator, /sceneCount: requestedSceneCount/);
    assert.match(creator, /priorRetries >= MANAGER_MAX_JOB_RETRIES/);
  });
});

describe("VideoGenerator RenderReceipt khớp ffprobe thật", () => {
  it("probe MP4 thật: duration/resolution/fps/audio đo được, lệch bị nêu rõ", async (t) => {
    if (!hasFfmpeg()) return t.skip("ffmpeg không có trong môi trường test");
    const dir = mkdtempSync(join(tmpdir(), "m811-receipt-"));
    try {
      const mp4 = join(dir, "probe.mp4");
      // MP4 dọc 1080x1920, 2s, 30fps, có audio AAC — đúng kỳ vọng CREATE.
      execFileSync(getFFmpegCommand(), [
        "-y", "-f", "lavfi", "-i", "color=c=blue:s=1080x1920:r=30:d=2",
        "-f", "lavfi", "-i", "sine=frequency=440:d=2",
        "-shortest", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", mp4,
      ], { stdio: "ignore" });

      const ok = await probeRenderReceipt(mp4, { durationTargetSec: 2, expectAudio: true });
      assert.equal(ok.probed, true);
      assert.equal(ok.width, 1080);
      assert.equal(ok.height, 1920);
      assert.ok(ok.fps && Math.abs(ok.fps - 30) < 1, `fps=${ok.fps}`);
      assert.ok(ok.durationSec && Math.abs(ok.durationSec - 2) < 0.6, `dur=${ok.durationSec}`);
      assert.equal(ok.hasAudioStream, true);
      assert.deepEqual(ok.mismatches, []);

      // Kỳ vọng sai phải lộ mismatch, không im lặng xanh.
      const bad = await probeRenderReceipt(mp4, { durationTargetSec: 90, width: 720, height: 1280, expectAudio: true });
      assert.ok(bad.mismatches.some((m) => m.startsWith("resolution:")), bad.mismatches.join());
      assert.ok(bad.mismatches.some((m) => m.startsWith("duration:")), bad.mismatches.join());

      // Agent trả receipt + gateFailReasons khi lệch.
      const res = await new VideoGeneratorAgent().execute(
        { assets: [], composedOutput: { path: mp4 }, durationTargetSec: 90, audioMode: "voice_and_music" },
        ctx
      );
      assert.ok(res.success, res.error);
      assert.equal(res.data?.renderReceipt?.width, 1080);
      assert.ok(
        res.data?.gateFailReasons?.some((g) => g.startsWith("RENDER_RECEIPT_MISMATCH:duration:")),
        JSON.stringify(res.data?.gateFailReasons)
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("file thiếu/rỗng: mismatch rõ thay vì assert tồn tại suông", async () => {
    const r = await probeRenderReceipt(join(tmpdir(), "m811-khong-ton-tai.mp4"), {});
    assert.equal(r.probed, false);
    assert.ok(r.mismatches[0]?.startsWith("file_missing_or_empty"));
  });
});
