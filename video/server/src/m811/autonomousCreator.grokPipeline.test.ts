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

describe("M8.11 — Grok Vision QA pipeline ordering", () => {
  it("fails with GROK_VISION_QA_BLOCKED in RENDERING before EXPORTING packages offline zip", async () => {
    const prevAgentLlm = process.env.AGENT_LLM;
    const prevGrokOff = process.env.M811_GROK_VISION_QA;
    process.env.AGENT_LLM = "off";
    process.env.M811_GROK_VISION_QA = "0";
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
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});