import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assertProfileBitrateFloor,
  encodeProfileFor,
  ffmpegEncodeArgs,
  PROFILE_LANDSCAPE_1080p30,
  PROFILE_VERTICAL_1080p30,
} from "./encodeProfiles.js";

describe("M4.1 encodeProfiles", () => {
  it("vertical profile is 1080x1920 @30 with CRF and AAC 48k", () => {
    const p = PROFILE_VERTICAL_1080p30;
    assert.equal(p.width, 1080);
    assert.equal(p.height, 1920);
    assert.equal(p.fps, 30);
    assert.equal(p.crf, 18);
    assert.equal(p.audioSampleRate, 48000);
    // Soft floor for compressible boards; target ABR remains 2.5M via ffmpegEncodeArgs.
    assert.equal(p.minVideoBitrateKbps, 350);
    assert.ok(p.minVideoBitrateKbps >= 350);
  });

  it("landscape profile is 1920x1080", () => {
    const p = PROFILE_LANDSCAPE_1080p30;
    assert.equal(p.width, 1920);
    assert.equal(p.height, 1080);
  });

  it("ffmpegEncodeArgs uses constrained bitrate floor (not tiny CRF-only)", () => {
    const args = ffmpegEncodeArgs(encodeProfileFor("vertical_9x16"));
    assert.ok(args.includes("-b:v"));
    assert.ok(args.includes("2.5M"));
    assert.ok(!args.includes("-crf"));
    assert.ok(args.includes("aac"));
    assert.ok(args.includes("48000"));
    assert.ok(!args.includes("100k"));
  });

  it("bitrate floor rejects extremely low averages", () => {
    const bad = assertProfileBitrateFloor(200, PROFILE_VERTICAL_1080p30);
    assert.equal(bad.ok, false);
    const good = assertProfileBitrateFloor(560, PROFILE_VERTICAL_1080p30);
    assert.equal(good.ok, true);
  });
});
