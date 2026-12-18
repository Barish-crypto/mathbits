/**
 * M8.11 — Post-render Grok Vision QA runs before standalone offline export.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "./autonomousCreator.js";

// Giảm tải render như singularitySmoke: hai test này kiểm chứng thứ tự
// pipeline Grok QA / bỏ qua TikTok publish, không kiểm chứng mặc định
// 90s/15 cảnh/60fps. Job ngắn 8s/2 cảnh + 30fps + ultrafast + overlay
// nhãn (tránh vòng repair render lại toàn bộ) giữ nguyên đường pipeline
// thật mà không nhân thời gian render lên nhiều phút mỗi job.
const SHORT_JOB = {
  durationTargetSec: 8,
  sceneCount: 2,
  audioMode: "music_only" as const,
  textOverlay: [
    { role: "label" as const, text: "Chia để trị", fromSec: 0, toSec: 3 },
    { role: "label" as const, text: "O(n log n)", fromSec: 5, toSec: 7.5 },
  ],
};
function reduceRenderLoad(): () => void {
  const prevFps = process.env.M811_RENDER_FPS;
  const prevPreset = process.env.M89_X264_PRESET;
  process.env.M811_RENDER_FPS = "30";
  process.env.M89_X264_PRESET = "ultrafast";
  return () => {
    if (prevFps === undefined) delete process.env.M811_RENDER_FPS;
    else process.env.M811_RENDER_FPS = prevFps;
    if (prevPreset === undefined) delete process.env.M89_X264_PRESET;
    else process.env.M89_X264_PRESET = prevPreset;
  };
}

describe("M8.11 — Grok Vision QA pipeline ordering", () => {
  it("fails with GROK_VISION_QA_BLOCKED in RENDERING before EXPORTING packages offline zip", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevGrokOff = process.env.M811_GROK_VISION_QA;
    process.env.AGENT_LLM = "off";
    process.env.M811_GROK_VISION_QA = "0";
    const restoreRenderLoad = reduceRenderLoad();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-grok-order-"));

    try {
      const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(tmpDir, "m810") });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
      });

      const res = await service.triggerAutonomousCreate({
        tenantId: "tenant-grok-order",
        ownerId: "owner-grok-order",
        topic: "Merge Sort Algorithm",
        async: false,
        produceVideo: true,
        ...SHORT_JOB,
        _testGrokVisionBlocked: true,
      });

      assert.equal(res.job.state, "FAILED");
      assert.equal(res.job.error?.code, "GROK_VISION_QA_BLOCKED");
      assert.equal(res.job.error?.stage, "RENDERING");

      const reachedExporting = res.job.stateHistory.some((h) => h.to === "EXPORTING");
      assert.equal(reachedExporting, false, "EXPORTING must not run when Grok Vision QA blocks");

      const offline = res.job.artifacts.find((a) => a.kind === "standalone_offline");
      assert.equal(offline, undefined, "No standalone_offline artifact should be produced");

      const artifactDir = path.join(tmpDir, "m811", "artifacts", res.job.jobId);
      const qaFramesDir = path.join(artifactDir, "qa_frames");
      assert.ok(fs.existsSync(qaFramesDir), "qa_frames should be extracted before Grok QA");
      assert.ok(
        fs.readdirSync(qaFramesDir).some((f) => /\.(png|jpe?g|webp)$/i.test(f)),
        "qa_frames should contain sample images from deepInspectMp4"
      );
    } finally {
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      if (prevGrokOff === undefined) delete process.env.M811_GROK_VISION_QA;
      else process.env.M811_GROK_VISION_QA = prevGrokOff;
      restoreRenderLoad();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("skips TikTok auto-publish in SAVING when Grok Vision QA still has High findings", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevGrokOff = process.env.M811_GROK_VISION_QA;
    const prevTtAuto = process.env.M811_TIKTOK_AUTO_PUBLISH;
    const prevTtPrivacy = process.env.TIKTOK_PRIVACY_LEVEL;
    const origFetch = globalThis.fetch;

    process.env.AGENT_LLM = "off";
    process.env.M811_GROK_VISION_QA = "0";
    process.env.M811_TIKTOK_AUTO_PUBLISH = "1";
    process.env.TIKTOK_PRIVACY_LEVEL = "SELF_ONLY";
    const restoreRenderLoad = reduceRenderLoad();

    let tiktokFetchCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("tiktok")) {
        tiktokFetchCalls += 1;
      }
      return origFetch(input, init);
    }) as typeof fetch;

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-grok-tt-skip-"));

    try {
      const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(tmpDir, "m810") });
      const service = new M811AutonomousCreatorService({
        storeDir: path.join(tmpDir, "m811"),
        m810Creator: m810,
      });

      const res = await service.triggerAutonomousCreate({
        tenantId: "tenant-grok-tt-skip",
        ownerId: "owner-grok-tt-skip",
        topic: "Merge Sort Algorithm",
        async: false,
        produceVideo: true,
        ...SHORT_JOB,
        _testGrokVisionHighWarn: true,
      });

      assert.equal(res.job.state, "COMPLETED");
      assert.equal(tiktokFetchCalls, 0, "TikTok API must not be called when Grok QA has High findings");
      // _testGrokVisionHighWarn injects exactly one High finding; the unified verifier must
            // report that same single High, not a hardcoded count. Keep the assertion tied to the fixture.
            assert.ok(
                    res.job.warnings.some(
                      (w) =>
                        w.includes(
                          "TikTok Auto-Publish skipped: Unified Verification BLOCKED (1 High issue(s))"
                        )
                    ),
                    `Expected skip warning in job.warnings, got: ${JSON.stringify(res.job.warnings)}`
                  );

      const provenancePath = path.join(
        tmpDir,
        "m811",
        "artifacts",
        res.job.jobId,
        "quality_and_provenance.json"
      );
      const provenance = JSON.parse(fs.readFileSync(provenancePath, "utf8")) as {
        tiktokAutoPublish?: {
          enabled: boolean;
          attempted: boolean;
          published: boolean;
          privacyLevel: string;
          error?: string;
        };
      };
      assert.equal(provenance.tiktokAutoPublish?.enabled, true);
      assert.equal(provenance.tiktokAutoPublish?.attempted, false);
      assert.equal(provenance.tiktokAutoPublish?.published, false);
      assert.equal(provenance.tiktokAutoPublish?.privacyLevel, "SELF_ONLY");
      assert.equal(
        provenance.tiktokAutoPublish?.error,
        "Skipped by Unified Content Verification (BLOCKED: 1 High issue(s))"
      );
    } finally {
      globalThis.fetch = origFetch;
      if (prevAgentLlm === undefined) delete process.env.AGENT_LLM;
      else process.env.AGENT_LLM = prevAgentLlm;
      if (prevGrokOff === undefined) delete process.env.M811_GROK_VISION_QA;
      else process.env.M811_GROK_VISION_QA = prevGrokOff;
      if (prevTtAuto === undefined) delete process.env.M811_TIKTOK_AUTO_PUBLISH;
      else process.env.M811_TIKTOK_AUTO_PUBLISH = prevTtAuto;
      if (prevTtPrivacy === undefined) delete process.env.TIKTOK_PRIVACY_LEVEL;
      else process.env.TIKTOK_PRIVACY_LEVEL = prevTtPrivacy;
      restoreRenderLoad();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});