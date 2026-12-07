import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import { computeImageDHash, computeVideoFrameDHash, dHashFromGray9x8, hammingHex } from "./dhash.js";

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("dHash", () => {
  it("encodes left>right bits and measures distance", () => {
    const rising = Buffer.alloc(72);
    const falling = Buffer.alloc(72);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 9; c++) {
        rising[r * 9 + c] = c * 20;
        falling[r * 9 + c] = 200 - c * 20;
      }
    }
    assert.equal(dHashFromGray9x8(rising), "0000000000000000");
    assert.equal(dHashFromGray9x8(falling), "ffffffffffffffff");
    assert.equal(hammingHex("0000000000000000", "ffffffffffffffff"), 64);
    assert.equal(hammingHex("00ff", "00fe"), 1);
    assert.equal(hammingHex("abc", "abcd"), 64);
    assert.equal(dHashFromGray9x8(Buffer.alloc(10)), null);
  });

  const hasFfmpeg = ffmpegAvailable();
  let dir = "";
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "dhash-"));
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("hashes real images and video frames", { skip: !hasFfmpeg }, async () => {
    const ff = getFFmpegCommand();
    const a = path.join(dir, "a.png");
    const b = path.join(dir, "b.png");
    const v = path.join(dir, "v.mp4");
    execFileSync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240", "-frames:v", "1", a]);
    execFileSync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "mandelbrot=s=320x240", "-frames:v", "1", b]);
    execFileSync(ff, ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x240:d=1", "-pix_fmt", "yuv420p", v]);
    const ha = await computeImageDHash(a);
    const ha2 = await computeImageDHash(a);
    const hb = await computeImageDHash(b);
    const hv = await computeVideoFrameDHash(v, 0);
    assert.match(ha!, /^[0-9a-f]{16}$/);
    assert.equal(hammingHex(ha!, ha2!), 0);
    assert.ok(hammingHex(ha!, hb!) > 10, `different images should differ, got ${hammingHex(ha!, hb!)}`);
    assert.ok(hammingHex(ha!, hv!) <= 8, `same picture in video should match, got ${hammingHex(ha!, hv!)}`);
    assert.equal(await computeImageDHash(path.join(dir, "missing.png")), null);
  });
});
