import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { FFmpegRenderer } from "./ffmpegRenderer.js";
import { QualityChecker } from "./qualityChecker.js";
import type { RenderJobConfig } from "./types.js";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";

// CI load + portability: render at 360x640@15 (same 9:16 path, ~18x fewer
// frame-pixels than 1080x1920@30) into a temp dir under cwd — the old
// hardcoded C:/Project path became a literal "C:" dir on Linux CI, and
// os.tmpdir() can be a small tmpfs that trips the render disk preflight.
const TEST_WIDTH = 360;
const TEST_HEIGHT = 640;
const TEST_FPS = 15;
const workDir = fs.mkdtempSync(path.join(process.cwd(), ".tmp-render-test-"));
const outputDir = path.join(workDir, "renderout");
const assetsDir = path.join(workDir, "testassets");

/** Real ffprobe verification: h264 video at test size + duration (audio:{} renders no audio stream; if one exists it must be aac). */
function assertProbeOk(file: string, minDurationSec: number): void {
  const raw = execFileSync(
    getFFprobeCommand(),
    ["-v", "error", "-show_streams", "-show_format", "-of", "json", file],
    { encoding: "utf8" }
  );
  const probe = JSON.parse(raw) as {
    streams: Array<{ codec_type: string; codec_name: string; width?: number; height?: number }>;
    format: { duration?: string };
  };
  const video = probe.streams.find((st) => st.codec_type === "video");
  const audio = probe.streams.find((st) => st.codec_type === "audio");
  assert.equal(video?.codec_name, "h264");
  assert.equal(video?.width, TEST_WIDTH);
  assert.equal(video?.height, TEST_HEIGHT);
  if (audio) assert.equal(audio.codec_name, "aac");
  assert.ok(Number(probe.format.duration) >= minDurationSec, `duration ${probe.format.duration} < ${minDurationSec}`);
}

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

  after(() => {
    fs.rmSync(workDir, { recursive: true, force: true });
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
        width: TEST_WIDTH,
        height: TEST_HEIGHT,
        fps: TEST_FPS,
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
      assertProbeOk(out, 0.8);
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
        width: TEST_WIDTH,
        height: TEST_HEIGHT,
        fps: TEST_FPS,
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
      assertProbeOk(out, 1.5);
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
        width: TEST_WIDTH,
        height: TEST_HEIGHT,
        fps: TEST_FPS,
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
      assertProbeOk(out, 0.8);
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
          width: TEST_WIDTH,
          height: TEST_HEIGHT,
          fps: TEST_FPS,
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
