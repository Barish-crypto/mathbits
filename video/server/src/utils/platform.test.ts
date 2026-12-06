import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { platform } from "node:os";
import { getFFmpegCommand, getFFprobeCommand, normalizePath } from "./platform.js";
import { parseFraction } from "./parseFraction.js";

describe("platform helpers", () => {
  it("returns ffmpeg binary name or discovered path for current OS", () => {
    const cmd = getFFmpegCommand();
    if (process.env.FFMPEG_PATH) {
      assert.equal(cmd, process.env.FFMPEG_PATH);
    } else if (platform() === "win32") {
      assert.ok(cmd === "ffmpeg.exe" || cmd.toLowerCase().endsWith("ffmpeg.exe"));
    } else {
      assert.equal(cmd, "ffmpeg");
    }
  });

  it("returns ffprobe binary name or discovered path for current OS", () => {
    const cmd = getFFprobeCommand();
    if (process.env.FFPROBE_PATH) {
      assert.equal(cmd, process.env.FFPROBE_PATH);
    } else if (platform() === "win32") {
      assert.ok(cmd === "ffprobe.exe" || cmd.toLowerCase().endsWith("ffprobe.exe"));
    } else {
      assert.equal(cmd, "ffprobe");
    }
  });

  it("normalizePath converts slashes on win32", () => {
    const result = normalizePath("a/b/c");
    if (platform() === "win32") {
      assert.equal(result, "a\\b\\c");
    } else {
      assert.equal(result, "a/b/c");
    }
  });
});

describe("parseFraction", () => {
  it("parses integer string", () => {
    assert.equal(parseFraction("30"), 30);
  });

  it("parses numerator/denominator", () => {
    assert.equal(parseFraction("30000/1001"), 30000 / 1001);
  });

  it("returns 0 for empty, divide-by-zero, or malformed", () => {
    assert.equal(parseFraction(""), 0);
    assert.equal(parseFraction("1/0"), 0);
    assert.equal(parseFraction("1/2/3"), 0);
  });

  it("returns 0 for non-numeric / NaN fragments", () => {
    assert.equal(parseFraction("N/A"), 0);
    assert.equal(parseFraction("abc/def"), 0);
    assert.equal(parseFraction("30/NaN"), 0);
  });
});
