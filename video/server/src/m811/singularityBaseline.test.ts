import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { computeBaseline, updateBaseline } from "./singularityBaseline.js";
import { cleanRuntime, listRuntimeClean } from "./singularityRuntimeClean.js";
import type { TickMetric } from "./singularityMetrics.js";

function metric(overrides: Partial<TickMetric> = {}): TickMetric {
  return {
    ts: new Date().toISOString(),
    status: "TICK",
    planScore: 80,
    filesChanged: 1,
    tscOk: true,
    testsOk: true,
    durationMs: 1000,
    recovered: false,
    allowlistOk: true,
    ...overrides,
  };
}

describe("M8.11 singularity baseline", () => {
  it("computes a rolling baseline from recent metrics", () => {
    const baseline = computeBaseline([
      metric({ planScore: 70 }),
      metric({ planScore: 90 }),
      metric({ planScore: 80, status: "ACCEPTANCE_FAILED" }),
      metric({ planScore: 85, durationMs: 3000 }),
    ]);
    assert.equal(baseline.window, 20);
    assert.equal(baseline.ticks, 4);
    assert.equal(baseline.bestScore, 90);
    assert.equal(baseline.avgScore, 81.3);
    assert.equal(baseline.failureRate, 0.25);
    assert.equal(baseline.avgDurationMs, 1500);
  });

  it("writes baseline.json", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-baseline-"));
    try {
      const metricsPath = path.join(tmp, "metrics.jsonl");
      fs.writeFileSync(
        metricsPath,
        [metric({ planScore: 80 }), metric({ planScore: 90 })].map((m) => JSON.stringify(m)).join("\n") + "\n",
        "utf8",
      );
      const baselinePath = path.join(tmp, "baseline.json");
      const baseline = updateBaseline(metricsPath, baselinePath);
      assert.equal(baseline.ticks, 2);
      assert.equal(baseline.bestScore, 90);
      assert.ok(fs.existsSync(baselinePath));
      assert.equal(JSON.parse(fs.readFileSync(baselinePath, "utf8")).bestScore, 90);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("M8.11 runtime clean", () => {
  it("dry-run lists runtime but applies only generated runtime state", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-clean-"));
    try {
      const runtime = path.join(tmp, ".evolution/singularity");
      fs.mkdirSync(path.join(runtime, "post_tick_backup"), { recursive: true });
      fs.writeFileSync(path.join(runtime, "metrics.jsonl"), "{}\n");
      fs.writeFileSync(path.join(runtime, "waves.jsonl"), "{}\n");
      fs.writeFileSync(path.join(runtime, "post_tick_backup/x.txt"), "x");
      fs.mkdirSync(path.join(tmp, "server/src/m811"), { recursive: true });
      fs.writeFileSync(path.join(tmp, "server/src/m811/keep.ts"), "keep");
      fs.writeFileSync(path.join(tmp, "README.md"), "keep");

      const listed = listRuntimeClean(tmp);
      assert.ok(listed.deletable.includes(".evolution/singularity/metrics.jsonl"));
      assert.ok(listed.deletable.includes(".evolution/singularity/post_tick_backup/"));

      const cleaned = cleanRuntime(tmp, true);
      assert.ok(cleaned.applied.includes(".evolution/singularity/metrics.jsonl"));
      assert.ok(!fs.existsSync(path.join(runtime, "metrics.jsonl")));
      assert.ok(!fs.existsSync(path.join(runtime, "post_tick_backup")));
      assert.ok(fs.existsSync(path.join(tmp, "server/src/m811/keep.ts")));
      assert.ok(fs.existsSync(path.join(tmp, "README.md")));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});