import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { virtualStudioNumericBody } from "./virtualStudioBody.js";

describe("virtualStudioNumericBody", () => {
  it("applies defaults and coerces NaN", () => {
    const b = virtualStudioNumericBody({ durationSec: "nope", mode: "true3d" }, { defaultDurationSec: 4 });
    assert.equal(b.durationSec, 4);
    assert.equal(b.mode, "true3d");
    assert.equal(b.fps, 24);
    assert.equal(b.width, 540);
    assert.equal(b.useFreeLlm, true);
  });

  it("reads finite numbers from body", () => {
    const b = virtualStudioNumericBody(
      { topic: "t", durationSec: 6, fps: 30, width: 720, height: 1280, useFreeLlm: false },
      { defaultDurationSec: 4 }
    );
    assert.equal(b.topic, "t");
    assert.equal(b.durationSec, 6);
    assert.equal(b.fps, 30);
    assert.equal(b.width, 720);
    assert.equal(b.height, 1280);
    assert.equal(b.useFreeLlm, false);
  });
});
