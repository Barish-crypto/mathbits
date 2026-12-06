import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampFovDeg, projectPoint } from "./vpMath";

describe("vpMath client projection parity invariants", () => {
  it("clamps FOV", () => {
    assert.equal(clampFovDeg(5), 10);
    assert.equal(clampFovDeg(200), 120);
  });

  it("FOV change alters projected coords", () => {
    const cam = {
      position: { x: 0, y: 1.2, z: 4 },
      lookAt: { x: 0, y: 1, z: 0 },
      fovDeg: 30,
    };
    const p = { x: 0.6, y: 1, z: 0 };
    const a = projectPoint(p, cam, 9 / 16);
    const b = projectPoint(p, { ...cam, fovDeg: 75 }, 9 / 16);
    assert.ok(a.visible && b.visible);
    assert.ok(Math.abs(a.x - b.x) > 1e-4 || Math.abs(a.y - b.y) > 1e-4);
  });
});
