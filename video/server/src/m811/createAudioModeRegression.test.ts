import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveM811AudioMode } from "./topicAndResearch.js";
import { normalizeM811CreateOptions } from "./createOptions.js";

/**
 * Integrator regression (Abigail 2026-12-15): bấm CREATE mặc định phải
 * có giọng Vương — không đường nào ra music_only lặng lẽ. Logic giọng
 * (Piper provisioning/adapter) thuộc lane Vương, test này chỉ khóa
 * đường CREATE ở tầng Barish: payload → audioMode → interface giọng.
 */
describe("M8.11 CREATE default audio mode (integrator)", () => {
  it("payload rỗng từ nút CREATE resolve voice_and_music, không music_only", () => {
    const normalized = normalizeM811CreateOptions({});
    assert.equal(
      resolveM811AudioMode({ explicit: normalized.audioMode, envAudioMode: "" }),
      "voice_and_music"
    );
    assert.equal(resolveM811AudioMode({}), "voice_and_music");
    assert.equal(
      resolveM811AudioMode({ topic: "chủ đề lạ không curated", preferViralFormats: false }),
      "voice_and_music"
    );
  });

  it("music_only chỉ khi chọn rõ (explicit hoặc env)", () => {
    assert.equal(resolveM811AudioMode({ explicit: "music_only" }), "music_only");
    assert.equal(resolveM811AudioMode({ envAudioMode: "music_only" }), "music_only");
    assert.equal(resolveM811AudioMode({ explicit: "voice_only" }), "voice_only");
    const normalized = normalizeM811CreateOptions({ audioMode: "voice_and_music" });
    assert.equal(normalized.audioMode, "voice_and_music");
  });

  it("dashboard CREATE gửi audioMode voice_and_music tường minh", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const dashboardPath = path.join(
      here,
      "..",
      "..",
      "..",
      "dashboard",
      "src",
      "components",
      "M811AutonomousCreator.tsx"
    );
    if (!fs.existsSync(dashboardPath)) return; // sparse tree không có dashboard
    const src = fs.readFileSync(dashboardPath, "utf8");
    assert.match(src, /audioMode:\s*"voice_and_music"/);
    assert.doesNotMatch(src, /body:\s*"\{\}"/);
  });

  it("exporter CREATE nối chuỗi giọng Vương edge → SAPI → Piper speaker 55", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const exporter = fs.readFileSync(
      path.join(here, "..", "m89", "videoExporter.ts"),
      "utf8"
    );
    const edgeAt = exporter.indexOf("edgeTtsSynthesize(");
    const sapiAt = exporter.indexOf("windowsSapiSynthesize(");
    const piperAt = exporter.indexOf("piperTtsSynthesize(");
    assert.ok(edgeAt >= 0 && sapiAt > edgeAt && piperAt > sapiAt);
    assert.match(exporter, /PIPER_VOICE=\$\{piperRes\.voice\}/);
  });
});
