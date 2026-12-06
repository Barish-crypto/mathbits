/**
 * M18 AutonomousOperationsCore — auth gates, emergency flag, live probe snapshot, mocked heal.
 */
import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { probeHardware } from "../perf/hardwareProbe.js";
import {
  AutonomousOperationsCore,
  assertOpsMutationAllowed,
} from "./autonomousOperationsCore.js";
import { ensureTables as ensureHeartbeatTables } from "./workerHeartbeat.js";
import { ensureTables as ensureCheckpointTables } from "./jobCheckpoints.js";

describe("M18 AutonomousOperationsCore", () => {
  let tmp = "";
  let dbPath = "";
  let prevDbPath: string | undefined;
  let core: AutonomousOperationsCore;

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m18-aoc-"));
    dbPath = path.join(tmp, "ops.db");
    prevDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = dbPath;
    getDb(dbPath);
    ensureHeartbeatTables(getDb(dbPath));
    ensureCheckpointTables(getDb(dbPath));
  });

  after(() => {
    try {
      core?.stop();
    } catch {
      /* ignore */
    }
    try {
      closeDb(dbPath);
    } catch {
      /* ignore */
    }
    if (prevDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = prevDbPath;
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  beforeEach(() => {
    core = new AutonomousOperationsCore(dbPath);
  });

  it("assertOpsMutationAllowed / pause requires admin or owner", async () => {
    assert.throws(
      () => assertOpsMutationAllowed(null),
      (e: unknown) =>
        e instanceof Error &&
        (e as { statusCode?: number }).statusCode === 403 &&
        /owner\/admin/i.test(e.message)
    );
    assert.throws(
      () => assertOpsMutationAllowed({ id: "v1", role: "viewer" }),
      (e: unknown) =>
        e instanceof Error && (e as { statusCode?: number }).statusCode === 403
    );

    await assert.rejects(
      () => core.globalPause({ id: "viewer-1", role: "viewer" }, "test"),
      (e: unknown) =>
        e instanceof Error && (e as { statusCode?: number }).statusCode === 403
    );

    const snap = await core.globalPause({ id: "admin-1", role: "admin" }, "unit-test");
    assert.equal(snap.globalPaused, true);
  });

  it("emergency stop sets flag and blocks resume until cleared", async () => {
    const owner = { id: "owner-1", role: "owner" as const };
    const stopped = await core.emergencyStop(owner, "unit");
    assert.equal(stopped.emergencyStopped, true);
    assert.equal(core.isEmergencyStopped(), true);

    await assert.rejects(
      () => core.globalResume(owner),
      (e: unknown) =>
        e instanceof Error &&
        (e as { statusCode?: number }).statusCode === 409 &&
        /emergency/i.test(e.message)
    );

    const cleared = await core.clearEmergencyStop(owner);
    assert.equal(cleared.emergencyStopped, false);
    assert.equal(core.isEmergencyStopped(), false);
  });

  it("snapshot returns hardware from probe (not hardcoded dual-xeon)", async () => {
    const probed = probeHardware();
    const snap = await core.snapshot();
    assert.equal(snap.hardware.logicalCpus, probed.logicalCpus);
    assert.equal(snap.hardware.cpuModel, probed.cpuModel);
    assert.ok(snap.hardware.cpuModel.length > 0);
    assert.ok(!/dual[- ]?xeon/i.test(snap.hardware.cpuModel));
    assert.ok(typeof snap.hardware.totalMemGb === "number");
    assert.ok(Number.isFinite(snap.hardware.totalMemGb));
    assert.ok(snap.dbIntegrity.path.includes("ops.db") || snap.dbIntegrity.path === path.resolve(dbPath));
  });

  it("heal mocked=true is record_only and never claims real recovery", async () => {
    const result = await core.heal(
      { id: "admin-2", role: "admin" },
      { trigger: "stall", mocked: true, reason: "demo" }
    );
    assert.equal(result.mocked, true);
    assert.equal(result.action, "record_only");
    assert.match(String(result.detail.note || ""), /MOCKED/i);
    assert.ok(result.action !== "reconcile_stale");
  });
});
