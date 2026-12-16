import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import {
  PIPER_DEFAULT_SPEAKER_ID,
  PIPER_DEFAULT_VOICE_VI,
  piperLengthScale,
  piperModelCandidates,
  piperTtsSynthesize,
  resolvePiperModel,
  resolvePiperSpeakerId,
} from "./piperTtsAdapter.js";

describe("piper offline TTS fallback (issue #3, Vương Voice)", () => {
  it("locks Vương's default Piper voice to the male vivos speaker 55", () => {
    // Abigail setup giọng nam cho Vương; 25hours_single là giọng nữ
    // (~227Hz) và từng bị chọn nhầm làm mặc định ngày 2026-12-15.
    assert.equal(PIPER_DEFAULT_VOICE_VI, "vi_VN-vivos-x_low");
    assert.notEqual(PIPER_DEFAULT_VOICE_VI, "vi_VN-25hours_single-low");
    assert.equal(PIPER_DEFAULT_SPEAKER_ID, 55);
    assert.equal(resolvePiperSpeakerId({}), 55);
    assert.equal(resolvePiperSpeakerId({ PIPER_SPEAKER_ID: "khong-phai-so" }), 55);
    assert.equal(resolvePiperSpeakerId({ PIPER_SPEAKER_ID: "-1" }), 55);
    // Khóa cứng: env cũng không đổi được speaker giọng nam.
    assert.equal(resolvePiperSpeakerId({ PIPER_SPEAKER_ID: "0" }), 55);
  });

  it("never fakes voice when the model is missing: throws with download hint", async () => {
    const prev = { ...process.env };
    process.env.PIPER_MODEL_DIR = path.join(os.tmpdir(), "piper-model-khong-ton-tai");
    process.env.PIPER_AUTO_PROVISION = "0";
    delete process.env.PIPER_VOICE_MODEL;
    try {
      await assert.rejects(
        () => piperTtsSynthesize("Đô la chiếm 56,70% dự trữ.", "/tmp/piper-test.mp3", "vi"),
        /PIPER_AUTO_PROVISION=0/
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
      const model = path.join(dir, "vi_VN-vivos-x_low.onnx");
      fs.writeFileSync(model, "x");
      assert.throws(
        () => resolvePiperModel({ PIPER_MODEL_DIR: dir }, "/tmp", "vi"),
        /không tìm thấy model/
      );
      fs.writeFileSync(`${model}.json`, "{}");
      const resolved = resolvePiperModel({ PIPER_MODEL_DIR: dir }, "/tmp", "vi");
      assert.equal(resolved.modelPath, model);
      assert.equal(resolved.voiceId, "vi_VN-vivos-x_low");
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("maps edge-tts ratePercent to piper length-scale (slower = longer)", () => {
    assert.equal(piperLengthScale(0), 1);
    // Khóa nhịp nam bình tĩnh -12% của explainer/COFER (Abigail chốt
    // 2026-12-15): Piper phải dài ra đúng hệ số 1,136, không nhanh lại.
    assert.equal(piperLengthScale(-12), 1.136);
    assert.ok(piperLengthScale(10) < 1);
    assert.equal(piperLengthScale(undefined), 1);
  });

  it("model candidates prefer explicit env paths", () => {
    const candidates = piperModelCandidates(
      { PIPER_VOICE_MODEL: "/models/custom.onnx", PIPER_MODEL_DIR: "/models" },
      "/srv",
      "vi_VN-vivos-x_low"
    );
    assert.equal(candidates[0], "/models/custom.onnx");
    assert.equal(candidates[1], path.join("/models", "vi_VN-vivos-x_low.onnx"));
  });
});

import {
  defaultPiperModelDir,
  ensurePiperProvisioned,
  piperModelUrls,
  verifyPiperModelFiles,
} from "./piperTtsAdapter.js";

/** Fixture model giả nhưng đúng cơ chế kiểm size/SHA/json như bản thật. */
function piperFixture() {
  const onnx = Buffer.alloc(2_000_000, 7);
  const json = Buffer.from(
    JSON.stringify({ dataset: "vivos", num_speakers: 65, language: { code: "vi_VN" } })
  );
  const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");
  return {
    onnx,
    json,
    expectedModel: {
      onnxSize: onnx.length,
      onnxSha256: sha(onnx),
      jsonSize: json.length,
      jsonSha256: sha(json),
    },
  };
}

describe("piper tự provisioning (không làm thủ công)", () => {
  it("URL model là nguồn chính thức rhasspy/piper-voices", () => {
    const urls = piperModelUrls("vi_VN-vivos-x_low");
    assert.match(urls.onnx, /huggingface\.co\/rhasspy\/piper-voices\/.*vi\/vi_VN\/vivos\/x_low\/vi_VN-vivos-x_low\.onnx/);
    assert.match(urls.json, /\.onnx\.json/);
  });

  it("thư mục data mặc định không cần PIPER_MODEL_DIR", () => {
    assert.equal(
      defaultPiperModelDir({}, "/srv/video/server"),
      path.join("/srv/video/server", "data", "voices", "piper")
    );
    assert.equal(
      defaultPiperModelDir({}, "/srv/video"),
      path.join("/srv/video", "server", "data", "voices", "piper")
    );
    assert.equal(defaultPiperModelDir({ PIPER_MODEL_DIR: "/custom" }, "/srv"), "/custom");
  });

  it("thiếu model thì tự tải đủ .onnx + .onnx.json vào data mặc định", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "piper-provision-"));
    try {
      const fetched: string[] = [];
      const fixture = piperFixture();
      const status = await ensurePiperProvisioned(
        { PIPER_MODEL_DIR: dir },
        "/tmp",
        {
          runCommand: async () => {},
          expectedModel: fixture.expectedModel,
          fetchImpl: (async (url: string) => {
            fetched.push(String(url));
            const buf = String(url).includes(".json") ? fixture.json : fixture.onnx;
            return {
              ok: true,
              status: 200,
              arrayBuffer: async () =>
                buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
            };
          }) as unknown as typeof fetch,
        }
      );
      assert.equal(status.state, "ready", status.detail);
      assert.equal(status.speakerId, 55);
      assert.equal(fetched.length, 2);
      assert.ok(fs.existsSync(path.join(dir, "vi_VN-vivos-x_low.onnx")));
      assert.ok(fs.existsSync(path.join(dir, "vi_VN-vivos-x_low.onnx.json")));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("tải lỗi thì retry có giới hạn rồi báo error rõ lý do", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "piper-provision-fail-"));
    try {
      let calls = 0;
      const status = await ensurePiperProvisioned(
        { PIPER_MODEL_DIR: dir },
        "/tmp",
        {
          maxAttempts: 2,
          runCommand: async () => {},
          fetchImpl: (async () => {
            calls++;
            return { ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) };
          }) as unknown as typeof fetch,
        }
      );
      assert.equal(status.state, "error");
      assert.match(status.detail, /503/);
      assert.equal(calls, 2);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("model sai size/SHA bị loại, không báo ready", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "piper-verify-"));
    try {
      const fixture = piperFixture();
      const model = path.join(dir, "vi_VN-vivos-x_low.onnx");
      fs.writeFileSync(model, Buffer.alloc(2_000_000, 9)); // cùng size, khác SHA
      fs.writeFileSync(`${model}.json`, fixture.json);
      const bad = verifyPiperModelFiles(model, fixture.expectedModel);
      assert.equal(bad.ok, false);
      assert.match(bad.detail, /SHA-256/);
      fs.writeFileSync(model, fixture.onnx);
      const good = verifyPiperModelFiles(model, fixture.expectedModel);
      assert.equal(good.ok, true, good.detail);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
