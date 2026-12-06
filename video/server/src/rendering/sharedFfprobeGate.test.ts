/**
 * Shared ffprobe gate — structural checks for classic + VP.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  evaluateSharedFfprobeGate,
  virtualStudioFfprobeGateOpts,
} from "./sharedFfprobeGate.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { writePpmFile } from "../virtualProduction/ppm.js";
import { encodeFramesToMp4 } from "../virtualProduction/framesToMp4.js";

describe("sharedFfprobeGate", () => {
  it("fails when file missing", async () => {
    const r = await evaluateSharedFfprobeGate({
      videoPath: path.join(os.tmpdir(), "no-such-shared-gate.mp4"),
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("missing_final_mp4"));
  });

  it("fails tiny non-media stubs", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shared-gate-"));
    const tiny = path.join(tmp, "tiny.mp4");
    fs.writeFileSync(tiny, Buffer.alloc(100, 1));
    const r = await evaluateSharedFfprobeGate({ videoPath: tiny, minBytes: 2048 });
    assert.equal(r.passed, false);
    assert.ok(
      r.failReasons.includes("final_mp4_too_small") ||
        r.failReasons.some((x) => /ffprobe/i.test(x))
    );
  });

  it("NaN minBytes falls back to default size floor", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shared-gate-nan-"));
    const tiny = path.join(tmp, "tiny.mp4");
    fs.writeFileSync(tiny, Buffer.alloc(100, 1));
    const r = await evaluateSharedFfprobeGate({
      videoPath: tiny,
      minBytes: Number.NaN,
      minWidth: Number.NaN,
      minHeight: Number.NaN,
    });
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.includes("final_mp4_too_small"));
  });

  it("passes a short H.264 VP-style encode (no audio required)", async () => {
    let ffmpegOk = true;
    try {
      execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    } catch {
      ffmpegOk = false;
    }
    if (!ffmpegOk) return;

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vp-gate-"));
    const w = 64;
    const h = 96;
    const fps = 24;
    const n = 24;
    for (let i = 0; i < n; i++) {
      const buf = Buffer.alloc(w * h * 3, 40 + (i % 50));
      writePpmFile(path.join(dir, `frame_${String(i).padStart(6, "0")}.ppm`), w, h, buf);
    }
    const out = path.join(dir, "out.mp4");
    await encodeFramesToMp4({ framesDir: dir, outputPath: out, fps });

    const r = await evaluateSharedFfprobeGate(virtualStudioFfprobeGateOpts(out, 1));
    assert.equal(r.passed, true, r.failReasons.join(","));
    assert.ok(r.durationSec != null && r.durationSec >= 0.8 && r.durationSec <= 1.4);
    assert.ok(r.videoCodec && /h264|avc1/i.test(r.videoCodec));
  });

  it("rejects duration target mismatch for VP opts", async () => {
    let ffmpegOk = true;
    try {
      execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    } catch {
      ffmpegOk = false;
    }
    if (!ffmpegOk) return;

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vp-gate-mismatch-"));
    const w = 64;
    const h = 96;
    const fps = 24;
    const n = 24;
    for (let i = 0; i < n; i++) {
      const buf = Buffer.alloc(w * h * 3, 90);
      writePpmFile(path.join(dir, `frame_${String(i).padStart(6, "0")}.ppm`), w, h, buf);
    }
    const out = path.join(dir, "out.mp4");
    await encodeFramesToMp4({ framesDir: dir, outputPath: out, fps });

    const r = await evaluateSharedFfprobeGate(virtualStudioFfprobeGateOpts(out, 10));
    assert.equal(r.passed, false);
    assert.ok(r.failReasons.some((x) => x.startsWith("duration_target_mismatch")));
  });
});
