import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  currentProcessScope,
  runWithProcessScope,
  trackedExecFile,
} from "./trackedExec.js";
import { trackedScopeCount, resetChildProcessRegistryForTests } from "./childProcessRegistry.js";

describe("trackedExec", () => {
  it("propagates AsyncLocalStorage scope", async () => {
    resetChildProcessRegistryForTests();
    await runWithProcessScope("scope-x", async () => {
      assert.equal(currentProcessScope(), "scope-x");
    });
    assert.equal(currentProcessScope(), undefined);
  });

  it("runs node -e and registers under scope briefly", async () => {
    resetChildProcessRegistryForTests();
    await runWithProcessScope("exec-scope", async () => {
      const r = await trackedExecFile(process.execPath, ["-e", "process.stdout.write('ok')"], {
        timeout: 10_000,
      });
      assert.equal(r.stdout, "ok");
    });
    // process should have exited and cleaned registry
    assert.equal(trackedScopeCount("exec-scope"), 0);
  });

  it("times out and rejects", async () => {
    await assert.rejects(
      () =>
        trackedExecFile(process.execPath, ["-e", "setTimeout(()=>{}, 5000)"], {
          timeout: 50,
          scope: "timeout-scope",
        }),
      /timed out/i
    );
  });
});
