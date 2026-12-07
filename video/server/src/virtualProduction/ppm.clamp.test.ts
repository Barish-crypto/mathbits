/**
 * PPM geometry clamps — no ffmpeg required.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { allocRgb, clampPpmDim, fillRgb, setPixel, writePpmFile } from "./ppm.js";

describe("ppm clamps", () => {
  it("clampPpmDim rejects NaN/non-positive", () => {
    assert.equal(clampPpmDim(64, 1), 64);
    assert.equal(clampPpmDim(Number.NaN, 8), 8);
    assert.equal(clampPpmDim(0, 8), 8);
    assert.equal(clampPpmDim(-2, 8), 8);
    assert.equal(clampPpmDim(Number.NaN, Number.POSITIVE_INFINITY), 1);
  });

  it("alloc/write never emit NaN headers", () => {
    const buf = allocRgb(Number.NaN, Number.NaN);
    assert.equal(buf.length, 3);
    fillRgb(buf, Number.NaN, 10, 20);
    assert.equal(buf[0], 0);
    assert.equal(buf[1], 10);
    assert.equal(buf[2], 20);
    setPixel(buf, Number.NaN, Number.NaN, 0, 1, 2, 3);
    const tmp = path.join(os.tmpdir(), `ppm-nan-${Date.now()}.ppm`);
    writePpmFile(tmp, Number.NaN, Number.NaN, buf);
    const raw = fs.readFileSync(tmp, "utf8");
    assert.match(raw, /^P6\n1 1\n255\n/);
    assert.ok(!raw.includes("NaN"));
    fs.unlinkSync(tmp);
  });
});
