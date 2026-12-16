import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  defaultVieneuDataDir,
  ensureVieneuProvisioned,
  resolveVieneuPrecision,
  resolveVieneuPreset,
  VIENEU_DEFAULT_PRESET,
  VIENEU_MALE_STORYTELLING_PRESETS,
  VIENEU_PIP_REQUIREMENTS,
  VIENEU_MODEL_REPO,
  VIENEU_SDK_VERSION,
} from "./vieneuTtsAdapter.js";
import {
  COMMERCIAL_VOICE_MODEL_REPOS,
  COMMERCIAL_VOICE_PRESET_ALLOWLIST,
} from "../../audio/voiceOrchestrator.js";

test("preset gate: chỉ nam kể chuyện trong allowlist, env nữ/lạ rơi về mặc định", () => {
  assert.equal(resolveVieneuPreset({}), VIENEU_DEFAULT_PRESET);
  for (const preset of VIENEU_MALE_STORYTELLING_PRESETS) {
    assert.equal(resolveVieneuPreset({ VIENEU_PRESET: preset }), preset);
  }
  // Giọng nữ / news / clone không được lọt qua env.
  for (const bad of ["Trúc Ly", "Mai Anh", "Minh Đức", "Adam", "giọng clone của ai đó", ""]) {
    assert.equal(resolveVieneuPreset({ VIENEU_PRESET: bad }), VIENEU_DEFAULT_PRESET);
  }
});

test("precision mặc định int8 (nhanh CPU), fp32 chỉ khi env chỉ định", () => {
  assert.equal(resolveVieneuPrecision({}), "int8");
  assert.equal(resolveVieneuPrecision({ VIENEU_PRECISION: "fp32" }), "fp32");
  assert.equal(resolveVieneuPrecision({ VIENEU_PRECISION: "lạ" }), "int8");
});

test("data dir mặc định trong server/data, env chỉ override thư mục", () => {
  const fromServer = defaultVieneuDataDir({}, path.join("/x", "video", "server"));
  assert.equal(fromServer, path.join("/x", "video", "server", "data", "voices", "vieneu"));
  const fromVideo = defaultVieneuDataDir({}, path.join("/x", "video"));
  assert.equal(fromVideo, fromServer);
  assert.equal(
    defaultVieneuDataDir({ VIENEU_DATA_DIR: "/tmp/vv" }, "/x/video"),
    "/tmp/vv"
  );
});

test("provisioning: auto-provision tắt + chưa cài thì missing rõ lý do, không fake ready", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vieneu-prov-"));
  const status = await ensureVieneuProvisioned(
    { VIENEU_DATA_DIR: dir, VIENEU_AUTO_PROVISION: "0" },
    dir,
    {
      maxAttempts: 1,
      runCommand: async () => {
        throw new Error("no vieneu");
      },
    }
  );
  assert.equal(status.state, "missing");
  assert.equal(status.pythonReady, false);
  assert.match(status.detail, /VIENEU_AUTO_PROVISION=0/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("provisioning: SDK đúng version ghim + warm-load preset khóa thì ready", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vieneu-prov-"));
  const calls: string[] = [];
  const status = await ensureVieneuProvisioned({ VIENEU_DATA_DIR: dir }, dir, {
    maxAttempts: 1,
    runCommand: async (_command, args) => {
      calls.push(args.join(" "));
    },
  });
  assert.equal(status.state, "ready");
  assert.equal(status.preset, VIENEU_DEFAULT_PRESET);
  assert.ok(calls.some((c) => c.includes(`m.version("vieneu") == "${VIENEU_SDK_VERSION}"`)));
  // tokenizers 1.0.0 bỏ Tokenizer.encode -> vieneu infer vỡ trên venv
  // sạch (2026-12-16); readiness phải kiểm encode, pip phải ghim <1.
  assert.ok(calls.some((c) => c.includes('hasattr(Tokenizer, "encode")')));
  assert.ok(calls.some((c) => c.includes("list_preset_voices")));
  assert.deepEqual([...VIENEU_PIP_REQUIREMENTS], [
    `vieneu==${VIENEU_SDK_VERSION}`,
    "tokenizers<1",
  ]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("publish gate allowlist khớp adapter: v3 Turbo repo + preset nam kể chuyện", () => {
  // Paul quality round: khóa v3Turbo+allowlist tránh pack v2 CC BY-NC.
  // Hai danh sách (adapter synth + publish gate) không được lệch nhau.
  assert.ok((COMMERCIAL_VOICE_MODEL_REPOS as readonly string[]).includes(VIENEU_MODEL_REPO));
  assert.deepEqual(
    [...COMMERCIAL_VOICE_PRESET_ALLOWLIST].sort(),
    [...VIENEU_MALE_STORYTELLING_PRESETS].sort()
  );
});
