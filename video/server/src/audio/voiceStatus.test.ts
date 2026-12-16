import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { ensureVoiceReadyForJob, getVoiceTierStatus, runVoiceSmoke } from "./voiceStatus.js";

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

describe("trạng thái giọng theo tầng (interface cho Barish)", () => {
  it("báo đủ 4 tầng, VieNeu primary + Piper khóa speaker 55 giọng nam", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-status-"));
    const prev = process.env.PIPER_MODEL_DIR;
    process.env.PIPER_MODEL_DIR = dir;
    try {
      const report = await getVoiceTierStatus({
        provision: true,
        probes: {
          vieneuDeps: { maxAttempts: 1, runCommand: async () => {} },
          piperDeps: (() => {
            const fixture = piperFixture();
            return {
              runCommand: async () => {},
              expectedModel: fixture.expectedModel,
              fetchImpl: (async (url: string) => {
                const buf = String(url).includes(".json") ? fixture.json : fixture.onnx;
                return {
                  ok: true, status: 200,
                  arrayBuffer: async () =>
                    buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
                };
              }) as unknown as typeof fetch,
            };
          })(),
        },
      });
      assert.equal(report.tiers.length, 4);
      assert.equal(report.tiers[0]?.tier, "vieneu_tts");
      assert.equal(report.tiers[0]?.state, "ready");
      assert.equal(report.tiers.find((t) => t.tier === "edge_tts")?.state, "unsupported");
      assert.equal(report.anyReady, true);
      const piper = report.tiers.find((t) => t.tier === "piper_tts");
      assert.equal(piper?.state, "ready");
      assert.equal(piper?.voice, "vi_VN-vivos-x_low#speaker55");
    } finally {
      if (prev === undefined) delete process.env.PIPER_MODEL_DIR;
      else process.env.PIPER_MODEL_DIR = prev;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("không tầng nào sẵn sàng thì fail sớm rõ lý do, không music_only lặng lẽ", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-status-fail-"));
    const prev = process.env.PIPER_MODEL_DIR;
    process.env.PIPER_MODEL_DIR = dir;
    try {
      await assert.rejects(
        () => ensureVoiceReadyForJob({
          probes: {
            vieneuDeps: {
              maxAttempts: 1,
              runCommand: async () => { throw new Error("no vieneu"); },
            },
            piperDeps: {
              maxAttempts: 1,
              runCommand: async () => { throw new Error("no python"); },
              fetchImpl: (async () => ({ ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) })) as unknown as typeof fetch,
            },
          },
        }),
/VOICE_UNAVAILABLE.*vieneu_tts=error.*piper_tts=error/s
      );
    } finally {
      if (prev === undefined) delete process.env.PIPER_MODEL_DIR;
      else process.env.PIPER_MODEL_DIR = prev;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  it("voice smoke chỉ báo voiceUsed=true khi có audio thật >512 byte", async () => {
    const ok = await runVoiceSmoke({
      synthesizeVieneu: (async () => { throw new Error("vieneu hỏng"); }) as never,
      synthesize: (async (_text: string, outPath: string) => {
        fs.writeFileSync(outPath, Buffer.alloc(2048, 1));
        return {
          localPath: outPath,
          provider: "piper_tts" as const,
          mode: "real" as const,
          voice: "vi_VN-vivos-x_low#speaker55",
          timingSource: "proportional_estimate" as const,
        };
      }) as never,
    });
    assert.equal(ok.voiceUsed, true);
    assert.equal(ok.voice, "vi_VN-vivos-x_low#speaker55");
    assert.equal(ok.tier, "piper_tts");
    assert.match(ok.fallbackReason || "", /VOICE_PROVIDER_FALLBACK:piper_tts/);

    const primary = await runVoiceSmoke({
      synthesizeVieneu: (async (_text: string, outPath: string) => {
        fs.writeFileSync(outPath, Buffer.alloc(4096, 3));
        return {
          localPath: outPath,
          provider: "vieneu_tts" as const,
          mode: "real" as const,
          voice: "vieneu-v3-turbo#Thái Sơn",
          timingSource: "measured_segment" as const,
          synthSec: 1,
          durationSec: 2,
        };
      }) as never,
    });
    assert.equal(primary.voiceUsed, true);
    assert.equal(primary.tier, "vieneu_tts");
    assert.equal(primary.fallbackReason, null);

    const bad = await runVoiceSmoke({
      synthesizeVieneu: (async () => { throw new Error("vieneu hỏng"); }) as never,
      synthesize: (async () => { throw new Error("model hỏng"); }) as never,
    });
    assert.equal(bad.voiceUsed, false);
    assert.match(bad.fallbackReason || "", /PIPER_SMOKE_FAILED/);
  });
});
