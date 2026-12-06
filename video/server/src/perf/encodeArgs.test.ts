import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { finalVideoEncodeArgs, sceneEncodeArgs } from "./encodeArgs.js";

describe("encodeArgs", () => {
  it("defaults final encode to libx264 fast CRF 23 vertical size", () => {
    const p = finalVideoEncodeArgs({ preferNvenc: false }, { fps: 30, width: 1080, height: 1920 });
    assert.equal(p.codec, "libx264");
    assert.equal(p.claim, "cpu-libx264");
    assert.ok(p.args.includes("1080x1920"));
    assert.ok(p.args.includes("fast"));
  });

  it("emits nvenc args only when preferNvenc", () => {
    const p = finalVideoEncodeArgs({ preferNvenc: true }, { fps: 30, width: 1080, height: 1920 });
    assert.equal(p.codec, "h264_nvenc");
    assert.equal(p.claim, "host-nvenc-experimental");
    assert.ok(p.args.includes("h264_nvenc"));
  });

  it("scene encodes stay ultrafast libx264", () => {
    const a = sceneEncodeArgs(30);
    assert.ok(a.includes("ultrafast"));
    assert.ok(a.includes("libx264"));
  });
});
