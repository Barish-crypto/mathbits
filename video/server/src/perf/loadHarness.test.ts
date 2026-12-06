import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import { clampLoadEncodeDurationSec, runEncodeLoadLevel } from "./loadHarness.js";

function hasFfmpeg(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("loadHarness", () => {
  it("clampLoadEncodeDurationSec rejects NaN/Infinity", () => {
    assert.equal(clampLoadEncodeDurationSec(1.5), 1.5);
    assert.equal(clampLoadEncodeDurationSec(Number.NaN), 2);
    assert.equal(clampLoadEncodeDurationSec(Number.POSITIVE_INFINITY), 2);
    assert.equal(clampLoadEncodeDurationSec(0), 2);
    assert.equal(clampLoadEncodeDurationSec(-1, 3), 3);
  });

  it(
    "level=1 reports queued vs completed for synthetic encode",
    { skip: !hasFfmpeg() },
    async () => {
      const outDir = path.resolve("data/m17_baseline/load_test_unit");
      fs.mkdirSync(outDir, { recursive: true });
      const report = await runEncodeLoadLevel({
        level: 1,
        poolSize: 1,
        outDir,
        durationSec: 1,
      });
      assert.equal(report.queued, 1);
      assert.equal(report.completed + report.failed, 1);
      assert.ok(report.wallMs > 0);
      assert.match(report.note, /synthetic encode only/i);
      if (report.completed === 1) {
        assert.ok(report.p50Ms != null && report.p50Ms > 0);
        assert.ok(report.jobsPerHourCompleted != null && report.jobsPerHourCompleted > 0);
      }
    }
  );
});
