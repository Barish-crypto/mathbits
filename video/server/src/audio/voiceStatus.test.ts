import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensureVoiceReadyForJob, getVoiceTierStatus } from "./voiceStatus.js";

describe("trạng thái giọng theo tầng (interface cho Barish)", () => {
  it("báo đủ 3 tầng, Piper khóa speaker 55 giọng nam", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-status-"));
    const prev = process.env.PIPER_MODEL_DIR;
    process.env.PIPER_MODEL_DIR = dir;
    try {
      const report = await getVoiceTierStatus({
        provision: true,
        probes: {
          edgeReady: async () => false,
          piperDeps: {
            runCommand: async () => {},
            fetchImpl: (async (url: string) => ({
              ok: true, status: 200,
              arrayBuffer: async () => new ArrayBuffer(String(url).includes(".json") ? 500 : 2_000_000),
            })) as unknown as typeof fetch,
          },
        },
      });
      assert.equal(report.tiers.length, 3);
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
            edgeReady: async () => false,
            piperDeps: {
              maxAttempts: 1,
              runCommand: async () => { throw new Error("no python"); },
              fetchImpl: (async () => ({ ok: false, status: 503, arrayBuffer: async () => new ArrayBuffer(0) })) as unknown as typeof fetch,
            },
          },
        }),
        /VOICE_UNAVAILABLE.*edge_tts=.*piper_tts=error/s
      );
    } finally {
      if (prev === undefined) delete process.env.PIPER_MODEL_DIR;
      else process.env.PIPER_MODEL_DIR = prev;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
