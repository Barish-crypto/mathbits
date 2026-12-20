import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  clearFrameSeriesCacheForTests,
  extractFrameSeries1Fps,
} from "./frameSeries.js";

/**
 * Làn 11 tốc độ render: deepInspect + visualFrameQa dùng chung một chuỗi
 * frame 1fps cho cùng MP4 thay vì decode toàn bộ video hai lượt.
 */
describe("frameSeries cache dùng chung", () => {
  let dir = "";
  let mp4 = "";

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "frame-series-cache-"));
    mp4 = path.join(dir, "tiny.mp4");
    execFileSync("ffmpeg", [
      "-y", "-v", "error",
      "-f", "lavfi", "-i", "testsrc2=s=270x480:r=10:d=3",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
      mp4,
    ]);
    clearFrameSeriesCacheForTests();
  });

  after(() => {
    clearFrameSeriesCacheForTests();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("lần trích thứ hai cùng file là cache hit, không decode lại", async () => {
    const first = await extractFrameSeries1Fps({ mp4Path: mp4, durationSec: 3 });
    assert.ok(first);
    assert.equal(first.cacheHit, undefined);
    assert.equal(first.frames.length, 3);

    const second = await extractFrameSeries1Fps({ mp4Path: mp4, durationSec: 3 });
    assert.ok(second);
    assert.equal(second.cacheHit, true);
    assert.equal(second.extractMs, 0);
    assert.equal(second.frames.length, 3);
    assert.equal(
      second.analysis.sampledFrameCount,
      first.analysis.sampledFrameCount
    );
  });

  it("caller cần JPG sau cache không JPG vẫn nhận savedFramePaths", async () => {
    const outDir = path.join(dir, "qa-frames");
    const withJpg = await extractFrameSeries1Fps({
      mp4Path: mp4,
      durationSec: 3,
      outDir,
    });
    assert.ok(withJpg);
    assert.ok(withJpg.savedFramePaths.length > 0);
    for (const p of withJpg.savedFramePaths) assert.ok(fs.existsSync(p));
  });

  it("file đổi mtime thì cache miss, trích lại thật", async () => {
    const later = new Date(Date.now() + 5_000);
    fs.utimesSync(mp4, later, later);
    const again = await extractFrameSeries1Fps({ mp4Path: mp4, durationSec: 3 });
    assert.ok(again);
    assert.equal(again.cacheHit, undefined);
  });
});
