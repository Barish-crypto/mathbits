import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTIVE_JOB_STORAGE_KEY,
  QUICK_SAMPLE_TOPICS,
  statusTone,
  TERMINAL_STATUSES,
} from "../components/create-studio/types";

describe("create-studio shared helpers & contracts", () => {
  it("maps lifecycle and verification statuses to deterministic badge tones", () => {
    assert.match(statusTone("COMPLETED"), /emerald/);
    assert.match(statusTone("SCIENTIFICALLY_VERIFIED"), /emerald/);
    assert.match(statusTone("PARTIAL"), /amber/);
    assert.match(statusTone("RUNNING"), /cyan/);
    assert.match(statusTone("FAILED"), /rose/);
    assert.match(statusTone("UNKNOWN_STATE"), /gray/);
  });

  it("defines complete terminal status set and storage key", () => {
    assert.equal(ACTIVE_JOB_STORAGE_KEY, "mathbits_m671_active_create_job_id");
    for (const s of ["COMPLETED", "FAILED", "PARTIAL", "BLOCKED", "CANCELLED"]) {
      assert.equal(TERMINAL_STATUSES.has(s), true);
    }
    assert.equal(TERMINAL_STATUSES.has("RUNNING"), false);
    assert.ok(QUICK_SAMPLE_TOPICS.length >= 6);
  });
});
