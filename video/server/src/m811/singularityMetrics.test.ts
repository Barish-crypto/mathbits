import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_ROLLBACK_POLICY,
  evaluateMetrics,
  type TickMetric,
} from "./singularityMetrics.js";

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

describe("M8.11 singularity metrics rollback", () => {
  it("does not rollback on healthy or recovered ticks", () => {
    const result = evaluateMetrics([
      metric({ planScore: 80 }),
      metric({ planScore: 85, status: "RECOVERED", recovered: true }),
      metric({ planScore: 90 }),
    ]);
    assert.equal(result.rollback, false);
    assert.equal(result.consecutiveFailures, 0);
    assert.equal(result.scoreDrop, 0);
  });

  it("rolls back when the score drops more than the threshold", () => {
    const result = evaluateMetrics([
      metric({ planScore: 80 }),
      metric({ planScore: 70 }),
      metric({ planScore: 60 }),
    ]);
    assert.equal(result.rollback, true);
    assert.equal(result.scoreDrop, 20);
    assert.match(result.reason, /score drop 20/);
  });

  it("does not rollback on an exactly-threshold score drop", () => {
    const result = evaluateMetrics([
      metric({ planScore: 80 }),
      metric({ planScore: 70 }),
    ], { ...DEFAULT_ROLLBACK_POLICY, maxScoreDrop: 10 });
    assert.equal(result.rollback, false);
    assert.equal(result.scoreDrop, 10);
  });

  it("rolls back after two consecutive acceptance failures", () => {
    const result = evaluateMetrics([
      metric({ planScore: 90 }),
      metric({ planScore: 90, status: "ACCEPTANCE_FAILED" }),
      metric({ planScore: 90, status: "ACCEPTANCE_FAILED" }),
    ]);
    assert.equal(result.rollback, true);
    assert.equal(result.consecutiveFailures, 2);
    assert.match(result.reason, /consecutive failures/);
  });

  it("does not count recovered ticks as failures", () => {
    const result = evaluateMetrics([
      metric({ planScore: 90 }),
      metric({ planScore: 90, status: "RECOVERED", recovered: true }),
      metric({ planScore: 90, status: "ACCEPTANCE_FAILED" }),
    ]);
    assert.equal(result.rollback, false);
    assert.equal(result.consecutiveFailures, 1);
  });
});