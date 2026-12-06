import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  planAdaptiveConcurrency,
  resetAdaptiveConcurrencyCacheForTests,
  resolveAdaptiveConcurrency,
} from "./adaptiveConcurrency.js";
import type { HardwareProbe } from "./hardwareProbe.js";

function fakeHw(over: Partial<HardwareProbe> = {}): HardwareProbe {
  return {
    logicalCpus: 28,
    cpuModel: "Intel(R) Xeon(R) CPU E5-2680 v4 @ 2.40GHz",
    totalMemBytes: 64e9,
    freeMemBytes: 40e9,
    totalMemGb: 64,
    freeMemGb: 40,
    platform: "win32",
    arch: "x64",
    loadAvg: [0, 0, 0],
    gpu: {
      available: true,
      name: "NVIDIA GeForce GTX 1660",
      memoryTotalMiB: 6144,
      memoryUsedMiB: 2000,
      utilizationPct: 10,
      nvencLikely: true,
      source: "nvidia-smi",
    },
    probedAt: new Date().toISOString(),
    ...over,
  };
}

describe("adaptiveConcurrency", () => {
  beforeEach(() => {
    resetAdaptiveConcurrencyCacheForTests();
  });

  it("plans from probed cores/RAM without dual-socket hardcoding", () => {
    const plan = planAdaptiveConcurrency(fakeHw(), {});
    assert.ok(plan.renderConcurrency >= 2);
    assert.ok(plan.renderConcurrency <= 8);
    assert.ok(plan.sceneConcurrency >= 1 && plan.sceneConcurrency <= 4);
    assert.ok(plan.produceConcurrency >= 1);
    assert.equal(plan.preferNvenc, false);
    assert.ok(plan.rationale.some((r) => /cores\/6/.test(r)));
  });

  it("honors RENDER_CONCURRENCY override", () => {
    const plan = planAdaptiveConcurrency(fakeHw(), { RENDER_CONCURRENCY: "3" });
    assert.equal(plan.renderConcurrency, 3);
  });

  it("ignores h264_nvenc when GPU probe failed", () => {
    const plan = planAdaptiveConcurrency(
      fakeHw({
        gpu: {
          available: false,
          name: null,
          memoryTotalMiB: null,
          memoryUsedMiB: null,
          utilizationPct: null,
          nvencLikely: false,
          source: "none",
        },
      }),
      { RENDER_VIDEO_ENCODER: "h264_nvenc" }
    );
    assert.equal(plan.preferNvenc, false);
  });

  it("caps NVENC render concurrency on ≤6GB VRAM when enabled", () => {
    const plan = planAdaptiveConcurrency(fakeHw(), {
      RENDER_VIDEO_ENCODER: "h264_nvenc",
      RENDER_CONCURRENCY: "8",
    });
    assert.equal(plan.preferNvenc, true);
    assert.ok(plan.renderConcurrency <= 2);
  });

  it("NaN env overrides do not collapse to zero", () => {
    const plan = planAdaptiveConcurrency(fakeHw(), { RENDER_CONCURRENCY: "NaN" });
    assert.ok(plan.renderConcurrency >= 1);
  });

  it("resolveAdaptiveConcurrency caches briefly", () => {
    process.env.M17_SKIP_GPU_PROBE = "1";
    try {
      const a = resolveAdaptiveConcurrency(process.env, 1_000);
      const b = resolveAdaptiveConcurrency(process.env, 1_000 + 100);
      assert.equal(a.renderConcurrency, b.renderConcurrency);
    } finally {
      delete process.env.M17_SKIP_GPU_PROBE;
      resetAdaptiveConcurrencyCacheForTests();
    }
  });
});
