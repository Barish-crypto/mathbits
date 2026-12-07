import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { MAX_VOICE_TEMPO, applyVoiceTempo, scaleVoiceTimings, voiceTempoForFit } from "./voiceFit.js";

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("voiceFit", () => {
  it("REGRESSION job-free-1796648407611: 16.92s voice fits a 15.75s timeline instead of being cut", () => {
    const tempo = voiceTempoForFit(16.92, 15.75)!;
    assert.ok(Math.abs(tempo - 16.92 / 15.75) < 1e-3, String(tempo));
    assert.ok(16.92 / tempo <= 15.75 + 1e-3);
  });

  it("leaves voices that already fit alone and caps the speed-up", () => {
    assert.equal(voiceTempoForFit(15.2, 15.75), null);
    assert.equal(voiceTempoForFit(15.8, 15.75), null);
    assert.equal(voiceTempoForFit(22, 15.75), MAX_VOICE_TEMPO);
    assert.equal(voiceTempoForFit(Number.NaN, 15.75), null);
    assert.equal(voiceTempoForFit(16, 0), null);
  });

  it("scales phrase and word timestamps by the tempo", () => {
    const voice = {
      phrases: [{ text: "a b", startSec: 0, endSec: 2.2, words: [{ word: "b", startSec: 1.1, endSec: 2.2 }] }],
      words: [{ word: "a", startSec: 0, endSec: 1.1 }, { word: "b", startSec: 1.1, endSec: 2.2 }],
    };
    const out = scaleVoiceTimings(voice, 1.1);
    assert.ok(Math.abs(out.words[1]!.endSec - 2) < 1e-9);
    assert.ok(Math.abs(out.phrases[0]!.endSec - 2) < 1e-9);
    assert.ok(Math.abs(out.phrases[0]!.words![0]!.startSec - 1) < 1e-9);
    assert.equal(voice.words[1]!.endSec, 2.2, "input untouched");
  });

  it("applyVoiceTempo shortens real audio by the tempo", { skip: ffmpegAvailable() ? false : "ffmpeg not found" }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voicefit-"));
    try {
      const src = path.join(dir, "in.mp3");
      const out = path.join(dir, "out.mp3");
      execFileSync(getFFmpegCommand(), ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=300:duration=4", "-c:a", "libmp3lame", src]);
      await applyVoiceTempo(src, out, 1.1);
      const sec = parseFloat(
        execFileSync(getFFprobeCommand(), ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out], { encoding: "utf8" })
      );
      assert.ok(Math.abs(sec - 4 / 1.1) < 0.08, `duration ${sec}`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
