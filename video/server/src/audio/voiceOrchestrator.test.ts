import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  classifyVoiceError,
  eligibleVoiceProviders,
  synthesizeNarrationSegments,
  voiceCacheKey,
} from "./voiceOrchestrator.js";

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "mathbits-voice-orchestrator-"));
}

test("PR0 gates: internal allows locked male providers with license warnings", () => {
  const gates = eligibleVoiceProviders({ language: "vi", usePolicy: "internal", env: {} });
  const byId = Object.fromEntries(gates.map((g) => [g.provider.id, g]));
  // VieNeu primary (chốt 2026-12-16), Piper fallback, Edge đã bỏ đường chính.
  assert.equal(gates[0].provider.id, "vieneu_tts");
  assert.equal(byId.vieneu_tts.allowed, true);
  assert.equal(byId.piper_tts.allowed, true);
  assert.match(byId.piper_tts.warnings.join(" "), /noncommercial/);
  assert.equal(byId.edge_tts.allowed, false);
  assert.match(byId.edge_tts.reasons.join(" "), /provider_disabled/);
});

test("PR0 gates: commercial blocks unverified/noncommercial/unknown identity", () => {
  const gates = eligibleVoiceProviders({ language: "vi", usePolicy: "commercial", env: {} });
  // Chỉ VieNeu commercial_cleared + male_locked qua được cổng thương mại.
  assert.deepEqual(
    gates.filter((g) => g.allowed).map((g) => g.provider.id),
    ["vieneu_tts"]
  );
  const cleared = eligibleVoiceProviders({
    language: "vi",
    usePolicy: "commercial",
    env: { MATHBITS_VOICE_COMMERCIAL_CLEARANCE: "edge_tts" },
  });
  // Clearance tường minh không hồi sinh provider đã disabled.
  assert.equal(cleared.find((g) => g.provider.id === "edge_tts")?.allowed, false);
});

test("error taxonomy distinguishes endpoint, provisioning and empty audio", () => {
  assert.equal(
    classifyVoiceError("edge_tts", new Error("SSL WRONG_VERSION_NUMBER")).errorClass,
    "endpoint_blocked"
  );
  assert.equal(
    classifyVoiceError("piper_tts", new Error("không tìm thấy model")).errorClass,
    "not_provisioned"
  );
  assert.equal(
    classifyVoiceError("piper_tts", new Error("produced empty mp3")).errorClass,
    "empty_audio"
  );
});

test("cache key changes with provider, voice, text and rate", () => {
  const base = voiceCacheKey({
    provider: "piper_tts",
    voice: "vi_VN-vivos-x_low#speaker55",
    language: "vi",
    spokenText: "Năm mươi sáu phẩy bảy mươi phần trăm",
    ratePercent: -12,
  });
  assert.notEqual(
    base,
    voiceCacheKey({
      provider: "edge_tts",
      voice: "vi-VN-NamMinhNeural",
      language: "vi",
      spokenText: "Năm mươi sáu phẩy bảy mươi phần trăm",
      ratePercent: -12,
    })
  );
  assert.notEqual(
    base,
    voiceCacheKey({
      provider: "piper_tts",
      voice: "vi_VN-vivos-x_low#speaker55",
      language: "vi",
      spokenText: "Năm mươi sáu phẩy bảy mươi phần trăm",
      ratePercent: 18,
    })
  );
});

test("PR1 segment synthesis falls back, caches and writes measured timing manifest", async () => {
  const dir = tempDir();
  let piperCalls = 0;
  const synthesize = {
    vieneu_tts: async () => {
      throw new Error("vieneu sidecar không chạy được");
    },
    windows_sapi: async () => {
      throw new Error("windows-sapi: chỉ chạy trên Windows");
    },
    piper_tts: async ({ outPath }: { outPath: string }) => {
      piperCalls++;
      fs.writeFileSync(outPath, Buffer.alloc(2048, 1));
      return { localPath: outPath, voice: "vi_VN-vivos-x_low#speaker55" };
    },
  };
  const options = {
    segments: [
      { id: "s1", sceneId: "scene-1", text: "Đô la chiếm 56,70%.", spokenText: "Đô la chiếm năm mươi sáu phẩy bảy mươi phần trăm.", claimIds: ["c1"] },
      { id: "s2", sceneId: "scene-2", text: "Xu hướng cần theo dõi.", spokenText: "Xu hướng cần theo dõi.", claimIds: ["c2"] },
    ],
    outputDir: dir,
    language: "vi",
    ratePercent: -12,
    usePolicy: "internal" as const,
    maxRetriesPerProvider: 0,
    synthesize,
    probeDurationSec: async () => 2,
    concatAudio: async (_paths: string[], _pause: number, outPath: string) => {
      fs.writeFileSync(outPath, Buffer.alloc(4096, 2));
    },
  };
  const first = await synthesizeNarrationSegments(options);
  assert.equal(first.voiceUsed, true);
  assert.equal(first.manifest.entries.length, 2);
  assert.equal(first.manifest.entries[0]?.provider, "piper_tts");
  assert.equal(first.manifest.entries[0]?.startSec, 0);
  assert.equal(first.manifest.entries[0]?.endSec, 2);
  assert.equal(first.manifest.entries[1]?.startSec, 2.32);
  assert.equal(first.manifest.totalDurationSec, 4.32);
  assert.equal(piperCalls, 2);
  assert.ok(fs.existsSync(path.join(dir, "voice-timing-manifest.json")));

  const second = await synthesizeNarrationSegments(options);
  assert.equal(second.manifest.entries.every((e) => e.cacheHit), true);
  assert.equal(piperCalls, 2);
});

test("PR1 fails honestly when every eligible provider fails", async () => {
  const dir = tempDir();
  await assert.rejects(
    synthesizeNarrationSegments({
      segments: [{ id: "s1", text: "Câu cần giọng đọc.", spokenText: "Câu cần giọng đọc." }],
      outputDir: dir,
      usePolicy: "internal",
      maxRetriesPerProvider: 0,
      synthesize: {
        vieneu_tts: async () => { throw new Error("vieneu provisioning lỗi"); },
        windows_sapi: async () => { throw new Error("unsupported"); },
        piper_tts: async () => { throw new Error("không tìm thấy model"); },
      },
      probeDurationSec: async () => 1,
      concatAudio: async () => {},
    }),
    /AUDIO_MODE_UNSATISFIABLE/
  );
});

test("publish gate: Piper fallback artifact is never commercial-publishable", async () => {
  const { evaluateVoicePublishGate } = await import("./voiceOrchestrator.js");
  const piper = evaluateVoicePublishGate([
    { provider: "piper_tts", voice: "vi_VN-vivos-x_low#speaker55" },
  ]);
  assert.equal(piper.commercialPublishAllowed, false);
  assert.match(piper.reasons.join(" "), /publish_blocked_noncommercial_fallback:piper_tts/);

  const mixed = evaluateVoicePublishGate([
    { provider: "vieneu_tts", voice: "vieneu-v3-turbo#Thái Sơn" },
    { provider: "piper_tts", voice: "vi_VN-vivos-x_low#speaker55" },
  ]);
  assert.equal(mixed.commercialPublishAllowed, false);
});

test("publish gate: only v3 Turbo allowlisted presets pass; v2 pack and stray presets blocked", async () => {
  const { evaluateVoicePublishGate } = await import("./voiceOrchestrator.js");
  const ok = evaluateVoicePublishGate([
    { provider: "vieneu_tts", voice: "vieneu-v3-turbo#Thái Sơn" },
  ]);
  assert.equal(ok.commercialPublishAllowed, true);
  assert.deepEqual(ok.reasons, []);

  const v2 = evaluateVoicePublishGate(
    [{ provider: "vieneu_tts", voice: "vieneu-v3-turbo#Thái Sơn" }],
    { modelRepo: "pnnbao-ump/VieNeu-TTS-v2" }
  );
  assert.equal(v2.commercialPublishAllowed, false);
  assert.match(v2.reasons.join(" "), /publish_blocked_model_not_v3_turbo_allowlist/);

  const stray = evaluateVoicePublishGate([
    { provider: "vieneu_tts", voice: "vieneu-v3-turbo#Giọng Clone Lạ" },
  ]);
  assert.equal(stray.commercialPublishAllowed, false);
  assert.match(stray.reasons.join(" "), /publish_blocked_preset_not_allowlisted/);

  const sapi = evaluateVoicePublishGate([{ provider: "windows_sapi", voice: "vi-VN" }]);
  assert.equal(sapi.commercialPublishAllowed, false);
});

test("requireProvider vieneu: synth failure fails loud, never falls back to Piper", async () => {
  let piperCalled = false;
  await assert.rejects(
    synthesizeNarrationSegments({
      segments: [{ id: "s1", text: "Đồng tiền ai cũng tin nhất đang lặng lẽ mất chỗ." }],
      outputDir: tempDir(),
      language: "vi",
      env: {},
      requireProvider: "vieneu_tts",
      synthesize: {
        vieneu_tts: async () => {
          throw new Error("tokenizers encode missing");
        },
        piper_tts: async () => {
          piperCalled = true;
          throw new Error("should not be called");
        },
      },
      probeDurationSec: async () => 2,
      concatAudio: async () => {},
    }),
    /AUDIO_MODE_UNSATISFIABLE/
  );
  assert.equal(piperCalled, false);
});
