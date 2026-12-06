import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  acquireProduceSlot,
  getActiveProducePipelines,
  getProduceWaiters,
  releaseProduceSlot,
  resetProduceConcurrencyGateForTests,
} from "./produceConcurrencyGate.js";
import { resetAdaptiveConcurrencyCacheForTests } from "./adaptiveConcurrency.js";

describe("produceConcurrencyGate", () => {
  beforeEach(() => {
    resetProduceConcurrencyGateForTests();
    resetAdaptiveConcurrencyCacheForTests();
  });

  it("queues when at PRODUCE_CONCURRENCY cap", async () => {
    process.env.PRODUCE_CONCURRENCY = "1";
    process.env.M17_SKIP_GPU_PROBE = "1";
    resetAdaptiveConcurrencyCacheForTests();
    try {
      await acquireProduceSlot(process.env);
      assert.equal(getActiveProducePipelines(), 1);
      let secondDone = false;
      const second = acquireProduceSlot(process.env).then(() => {
        secondDone = true;
      });
      await new Promise((r) => setTimeout(r, 20));
      assert.equal(secondDone, false);
      assert.equal(getProduceWaiters(), 1);
      releaseProduceSlot();
      await second;
      assert.equal(secondDone, true);
      assert.equal(getActiveProducePipelines(), 1);
      releaseProduceSlot();
      assert.equal(getActiveProducePipelines(), 0);
    } finally {
      delete process.env.PRODUCE_CONCURRENCY;
      delete process.env.M17_SKIP_GPU_PROBE;
      resetProduceConcurrencyGateForTests();
      resetAdaptiveConcurrencyCacheForTests();
    }
  });
});
