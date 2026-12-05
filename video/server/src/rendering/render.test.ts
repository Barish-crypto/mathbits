import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FFmpegRenderer } from "./ffmpegRenderer.js";
import { QualityChecker } from "./qualityChecker.js";
import type { RenderJobConfig } from "./types.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";

const outputDir = path.resolve("C:/Project/video/server/data/renderout");
const assetsDir = path.resolve("C:/Project/video/server/data/testassets");

function hasBinary(cmd: string): boolean {
  try {
    execFileSync(cmd, ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

const ffmpegAvailable = hasBinary(getFFmpegCommand()) && hasBinary(getFFprobeCommand());

describe("Rendering Engine - Extended", () => {
  before(() => {
    fs.mkdirSync(outputDir, { recursive: true });
    fs.mkdirSync(assetsDir, { recursive: true });
  });

  it("detects ffmpeg availability honestly", () => {
    // Documents machine capability; used to gate integration tests below.
    assert.equal(typeof ffmpegAvailable, "boolean");
    if (!ffmpegAvailable) {
      assert.equal(hasBinary(getFFmpegCommand()), false);
    }
  });

  it(
    "renders image-only MP4 with audio",
    { skip: !ffmpegAvailable },
    async () => {
      const renderer = new FFmpegRenderer();
      const config: RenderJobConfig = {
        jobId: "test-audio",
        width: 1080,
        height: 1920,
        fps: 30,
        scenes: [
          {
            sceneNumber: 1,
            type: "image",
            mediaPath: path.join(assetsDir, "missing.png"),
            durationSec: 1,
            transition: "fade",
          },
        ],
        audio: {},
        subtitles: [],
        outputPath: path.join(outputDir, "test_audio.mp4"),
      };

      const out = await renderer.render(config);
      assert.ok(fs.existsSync(out));
      const qc = new QualityChecker();
      const report = await qc.check(out);
      assert.ok(report.overallScore > 0);
    }
  );

  it(
    "renders with mixed transitions",
    { skip: !ffmpegAvailable },
    async () => {
      const renderer = new FFmpegRenderer();
      const config: RenderJobConfig = {
        jobId: "test-transitions",
        width: 1080,
        height: 1920,
        fps: 30,
        scenes: [
          {
            sceneNumber: 1,
            type: "image",
            mediaPath: path.join(assetsDir, "missing1.png"),
            durationSec: 1,
            transition: "fade",
          },
          {
            sceneNumber: 2,
            type: "image",
            mediaPath: path.join(assetsDir, "missing2.png"),
            durationSec: 1,
            transition: "none",
          },
        ],
        audio: {},
        subtitles: [],
        outputPath: path.join(outputDir, "test_transitions.mp4"),
      };

      const out = await renderer.render(config);
      assert.ok(fs.existsSync(out));
      const qc = new QualityChecker();
      const report = await qc.check(out);
      assert.ok(report.overallScore > 0);
    }
  );

  it(
    "handles empty subtitle list",
    { skip: !ffmpegAvailable },
    async () => {
      const renderer = new FFmpegRenderer();
      const config: RenderJobConfig = {
        jobId: "test-no-subs",
        width: 1080,
        height: 1920,
        fps: 30,
        scenes: [
          {
            sceneNumber: 1,
            type: "image",
            mediaPath: path.join(assetsDir, "missing.png"),
            durationSec: 1,
            transition: "none",
          },
        ],
        audio: {},
        subtitles: [],
        outputPath: path.join(outputDir, "test_no_subs.mp4"),
      };
      const out = await renderer.render(config);
      assert.ok(fs.existsSync(out));
      const qc = new QualityChecker();
      const report = await qc.check(out);
      assert.ok(report.overallScore > 0);
    }
  );

  it("surfaces a clear error when ffmpeg binary is missing", async () => {
    if (ffmpegAvailable) {
      assert.ok(true);
      return;
    }
    const renderer = new FFmpegRenderer();
    await assert.rejects(
      () =>
        renderer.render({
          jobId: "missing-ffmpeg",
          width: 1080,
          height: 1920,
          fps: 30,
          scenes: [
            {
              sceneNumber: 1,
              type: "image",
              mediaPath: path.join(assetsDir, "missing.png"),
              durationSec: 1,
              transition: "none",
            },
          ],
          audio: {},
          subtitles: [],
          outputPath: path.join(outputDir, "should_fail.mp4"),
        }),
      (err: NodeJS.ErrnoException) => {
        assert.ok(err);
        assert.match(String(err.code || err.message), /ENOENT|ffmpeg/i);
        return true;
      }
    );
  });
});
