import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  piperLengthScale,
  piperModelCandidates,
  piperTtsSynthesize,
  resolvePiperModel,
} from "./piperTtsAdapter.js";

describe("piper offline TTS fallback (issue #3, Vương Voice)", () => {
  it("never fakes voice when the model is missing: throws with download hint", async () => {
    const prev = { ...process.env };
    process.env.PIPER_MODEL_DIR = path.join(os.tmpdir(), "piper-model-khong-ton-tai");
    delete process.env.PIPER_VOICE_MODEL;
    try {
      await assert.rejects(
        () => piperTtsSynthesize("Đô la chiếm 56,70% dự trữ.", "/tmp/piper-test.mp3", "vi"),
        /download_voices/
      );
    } finally {
      process.env = prev;
    }
  });

  it("rejects non-Vietnamese language instead of reading it with a vi voice", () => {
    assert.throws(() => resolvePiperModel({}, "/tmp", "en"), /chỉ cấu hình giọng vi/);
  });

  it("resolves a model only when both .onnx and .onnx.json exist", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "piper-model-"));
    try {
      const model = path.join(dir, "vi_VN-25hours_single-low.onnx");
      fs.writeFileSync(model, "x");
      assert.throws(
        () => resolvePiperModel({ PIPER_MODEL_DIR: dir }, "/tmp", "vi"),
        /không tìm thấy model/
      );
      fs.writeFileSync(`${model}.json`, "{}");
      const resolved = resolvePiperModel({ PIPER_MODEL_DIR: dir }, "/tmp", "vi");
      assert.equal(resolved.modelPath, model);
      assert.equal(resolved.voiceId, "vi_VN-25hours_single-low");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("maps edge-tts ratePercent to piper length-scale (slower = longer)", () => {
    assert.equal(piperLengthScale(0), 1);
    assert.ok(piperLengthScale(-12) > 1);
    assert.ok(piperLengthScale(10) < 1);
    assert.equal(piperLengthScale(undefined), 1);
  });

  it("model candidates prefer explicit env paths", () => {
    const candidates = piperModelCandidates(
      { PIPER_VOICE_MODEL: "/models/custom.onnx", PIPER_MODEL_DIR: "/models" },
      "/srv",
      "vi_VN-25hours_single-low"
    );
    assert.equal(candidates[0], "/models/custom.onnx");
    assert.equal(candidates[1], path.join("/models", "vi_VN-25hours_single-low.onnx"));
  });
});
