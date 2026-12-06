import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  validateCreateVideoJob,
  validateCreateRenderJob,
  validatePublishVideo,
} from "./validation.js";

describe("validateCreateVideoJob", () => {
  it("accepts minimal valid topic", () => {
    const result = validateCreateVideoJob({ topic: "AI trends" });
    assert.equal(result.topic, "AI trends");
    assert.equal(result.mode, undefined);
  });

  it("accepts full payload with enums", () => {
    const result = validateCreateVideoJob({
      topic: "Shorts idea",
      mode: "avatar",
      language: "vi",
      durationTarget: 45,
      userId: "user-1",
      projectId: "proj-1",
    });
    assert.equal(result.mode, "avatar");
    assert.equal(result.language, "vi");
    assert.equal(result.durationTarget, 45);
  });

  it("rejects missing topic", () => {
    assert.throws(() => validateCreateVideoJob({}), /topic/);
  });

  it("rejects non-object body", () => {
    assert.throws(() => validateCreateVideoJob(null), /object/);
  });

  it("rejects invalid mode", () => {
    assert.throws(() => validateCreateVideoJob({ topic: "x", mode: "live" }), /mode/);
  });

  it("rejects duration out of free-path 15–120 range", () => {
    assert.throws(
      () => validateCreateVideoJob({ topic: "x", durationTarget: 999 }),
      /durationTarget/
    );
    assert.throws(
      () => validateCreateVideoJob({ topic: "x", durationTarget: 10 }),
      /durationTarget/
    );
    assert.throws(
      () => validateCreateVideoJob({ topic: "x", durationTarget: 200 }),
      /durationTarget/
    );
  });

  it("drops NaN durationTarget instead of throwing", () => {
    const result = validateCreateVideoJob({ topic: "x", durationTarget: Number.NaN });
    assert.equal(result.durationTarget, undefined);
  });
});

describe("validateCreateRenderJob", () => {
  it("accepts valid render job with defaults", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      scenes: [
        { sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 2 },
      ],
      outputPath: "/out/video.mp4",
    });
    assert.equal(result.width, 1080);
    assert.equal(result.height, 1920);
    assert.equal(result.fps, 30);
    assert.equal(result.scenes.length, 1);
  });

  it("validates subtitle entries", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      scenes: [
        { sceneNumber: 1, type: "video", mediaPath: "/a.mp4", durationSec: 3, transition: "fade" },
      ],
      subtitles: [{ text: "Hello", startSec: 0, endSec: 2 }],
      outputPath: "/out/v.mp4",
    });
    assert.equal(result.subtitles?.[0]?.text, "Hello");
  });

  it("rejects missing videoJobId", () => {
    assert.throws(
      () =>
        validateCreateRenderJob({
          scenes: [],
          outputPath: "/out.mp4",
        }),
      /videoJobId/
    );
  });

  it("rejects invalid scene type", () => {
    assert.throws(
      () =>
        validateCreateRenderJob({
          videoJobId: "j1",
          scenes: [{ sceneNumber: 1, type: "gif", mediaPath: "/a", durationSec: 1 }],
          outputPath: "/out.mp4",
        }),
      /type/
    );
  });

  it("accepts vertical short dimensions 1080x1920", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      width: 1080,
      height: 1920,
      fps: 30,
      scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 1 }],
      outputPath: "/out/v.mp4",
    });
    assert.equal(result.width, 1080);
    assert.equal(result.height, 1920);
  });

  it("drops non-finite musicVolume instead of storing NaN", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 1 }],
      audio: { musicVolume: Number.NaN },
      outputPath: "/out/v.mp4",
    });
    assert.equal(result.audio?.musicVolume, undefined);
  });

  it("NaN width/height/fps fall back to defaults", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      width: Number.NaN,
      height: Number.NaN,
      fps: Number.NaN,
      scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 1 }],
      outputPath: "/out/v.mp4",
    });
    assert.equal(result.width, 1080);
    assert.equal(result.height, 1920);
    assert.equal(result.fps, 30);
  });

  it("rejects subtitle cues with endSec before startSec", () => {
    assert.throws(
      () =>
        validateCreateRenderJob({
          videoJobId: "job-1",
          scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 2 }],
          subtitles: [{ text: "bad", startSec: 2, endSec: 1 }],
          outputPath: "/out/v.mp4",
        }),
      /endSec must be >= startSec/
    );
  });

  it("accepts fractional scene/subtitle seconds; clamps musicVolume 0–1", () => {
    const result = validateCreateRenderJob({
      videoJobId: "job-1",
      scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 2.5 }],
      subtitles: [{ text: "Hi", startSec: 0.25, endSec: 1.75 }],
      audio: { musicVolume: 0.4 },
      outputPath: "/out/v.mp4",
    });
    assert.equal(result.scenes[0].durationSec, 2.5);
    assert.equal(result.subtitles?.[0]?.startSec, 0.25);
    assert.equal(result.audio?.musicVolume, 0.4);
    assert.throws(
      () =>
        validateCreateRenderJob({
          videoJobId: "job-1",
          scenes: [{ sceneNumber: 1, type: "image", mediaPath: "/a.png", durationSec: 1 }],
          audio: { musicVolume: 1.5 },
          outputPath: "/out/v.mp4",
        }),
      /musicVolume/
    );
  });
});

describe("validatePublishVideo", () => {
  it("accepts tiktok publish payload", () => {
    const result = validatePublishVideo({
      videoJobId: "job-1",
      platform: "tiktok",
      title: "My reel",
      hashtags: ["ai", "shorts"],
      dryRun: true,
    });
    assert.equal(result.platform, "tiktok");
    assert.deepEqual(result.hashtags, ["ai", "shorts"]);
    assert.equal(result.dryRun, true);
  });

  it("rejects unsupported platform", () => {
    assert.throws(
      () =>
        validatePublishVideo({
          videoJobId: "job-1",
          platform: "facebook",
          title: "x",
        }),
      /platform/
    );
  });

  it("rejects empty title", () => {
    assert.throws(
      () =>
        validatePublishVideo({
          videoJobId: "job-1",
          platform: "youtube",
          title: "",
        }),
      /title/
    );
  });
});
