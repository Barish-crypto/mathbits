import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import {
  registerChild,
  killScope,
  trackedScopeCount,
  resetChildProcessRegistryForTests,
  killAllTracked,
} from "./childProcessRegistry.js";

function fakeChild(): ChildProcess & EventEmitter {
  const ee = new EventEmitter() as ChildProcess & EventEmitter;
  (ee as { killed: boolean }).killed = false;
  (ee as { exitCode: number | null }).exitCode = null;
  (ee as { pid: number }).pid = 4242;
  (ee as { kill: (s?: NodeJS.Signals) => boolean }).kill = function kill() {
    (this as { killed: boolean }).killed = true;
    this.emit("exit", 1, "SIGTERM");
    return true;
  };
  return ee;
}

describe("childProcessRegistry", () => {
  beforeEach(() => {
    resetChildProcessRegistryForTests();
  });

  it("registers and kills scope children", () => {
    const c = fakeChild();
    registerChild("job-a", c);
    assert.equal(trackedScopeCount("job-a"), 1);
    const n = killScope("job-a", "SIGTERM");
    assert.equal(n, 1);
    assert.equal(c.killed, true);
  });

  it("killAllTracked signals every scope", () => {
    const a = fakeChild();
    const b = fakeChild();
    registerChild("a", a);
    registerChild("b", b);
    assert.equal(killAllTracked("SIGTERM"), 2);
  });

  it("ignores empty scope", () => {
    assert.equal(killScope("missing"), 0);
  });
});
