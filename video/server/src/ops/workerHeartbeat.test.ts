import { describe, it, before, after, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import {
  beat,
  ensureTables,
  findStaleWorkers,
  listWorkers,
  markDead,
  recoverStaleWorkers,
  resetHeartbeatSingletonForTests,
  startHeartbeat,
  defaultWorkerId,
} from "./workerHeartbeat.js";

describe("workerHeartbeat", () => {
  let tmp = "";
  let dbPath = "";

  before(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "worker-hb-"));
    dbPath = path.join(tmp, "heartbeat.db");
    getDb(dbPath);
  });

  after(() => {
    resetHeartbeatSingletonForTests();
    try {
      closeDb(dbPath);
    } catch {
      /* ignore */
    }
    try {
      fs.rmSync(tmp, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  });

  beforeEach(() => {
    resetHeartbeatSingletonForTests();
    const db = getDb(dbPath);
    ensureTables(db);
    db.exec("DELETE FROM worker_heartbeats");
  });

  it("ensureTables creates worker_heartbeats and migration ledger id", () => {
    const db = getDb(dbPath);
    ensureTables(db);
    const table = db
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'worker_heartbeats'`)
      .get() as { name: string } | undefined;
    assert.equal(table?.name, "worker_heartbeats");

    const migration = db
      .prepare(`SELECT id FROM schema_migrations WHERE id = ?`)
      .get("2026-12-07-m18-worker-heartbeats") as { id: string } | undefined;
    assert.equal(migration?.id, "2026-12-07-m18-worker-heartbeats");
  });

  it("defaultWorkerId uses api-hostname-pid", () => {
    assert.equal(defaultWorkerId("hostA", 4242), "api-hostA-4242");
  });

  it("beat updates last_seen_at", () => {
    const db = getDb(dbPath);
    const workerId = "worker-beat-1";
    beat(workerId, { phase: "boot" }, db);

    const before = listWorkers(db).find((w) => w.worker_id === workerId);
    assert.ok(before);
    assert.equal(before!.status, "alive");
    assert.equal(before!.meta_json, JSON.stringify({ phase: "boot" }));

    const older = "2000-01-01T00:00:00.000Z";
    db.prepare(`UPDATE worker_heartbeats SET last_seen_at = ? WHERE worker_id = ?`).run(
      older,
      workerId
    );

    beat(workerId, { phase: "tick" }, db);
    const after = listWorkers(db).find((w) => w.worker_id === workerId);
    assert.ok(after);
    assert.ok(after!.last_seen_at > older);
    assert.equal(after!.meta_json, JSON.stringify({ phase: "tick" }));
    assert.equal(after!.started_at, before!.started_at);
  });

  it("findStaleWorkers detects old rows", () => {
    const db = getDb(dbPath);
    beat("fresh-worker", undefined, db);
    beat("stale-worker", undefined, db);

    db.prepare(`UPDATE worker_heartbeats SET last_seen_at = ? WHERE worker_id = ?`).run(
      "2000-01-01T00:00:00.000Z",
      "stale-worker"
    );

    const stale = findStaleWorkers(db, 60_000);
    assert.equal(stale.length, 1);
    assert.equal(stale[0]!.worker_id, "stale-worker");
    assert.equal(stale[0]!.status, "alive");
  });

  it("recoverStaleWorkers marks dead and returns the list", () => {
    const db = getDb(dbPath);
    beat("keep-alive", undefined, db);
    beat("zombie-1", undefined, db);
    beat("zombie-2", undefined, db);

    db.prepare(`UPDATE worker_heartbeats SET last_seen_at = ? WHERE worker_id = ?`).run(
      "2000-01-01T00:00:00.000Z",
      "zombie-1"
    );
    db.prepare(`UPDATE worker_heartbeats SET last_seen_at = ? WHERE worker_id = ?`).run(
      "2000-01-02T00:00:00.000Z",
      "zombie-2"
    );

    const recovered = recoverStaleWorkers(db, 60_000);
    assert.equal(recovered.length, 2);
    assert.deepEqual(
      recovered.map((r) => r.worker_id).sort(),
      ["zombie-1", "zombie-2"]
    );
    assert.ok(recovered.every((r) => r.status === "dead"));

    const rows = listWorkers(db);
    assert.equal(rows.find((r) => r.worker_id === "keep-alive")?.status, "alive");
    assert.equal(rows.find((r) => r.worker_id === "zombie-1")?.status, "dead");
    assert.equal(rows.find((r) => r.worker_id === "zombie-2")?.status, "dead");

    // Already-dead rows are not returned again
    assert.equal(findStaleWorkers(db, 60_000).length, 0);
    assert.equal(recoverStaleWorkers(db, 60_000).length, 0);
  });

  it("markDead sets status to dead", () => {
    const db = getDb(dbPath);
    beat("to-kill", undefined, db);
    markDead(db, "to-kill");
    const row = listWorkers(db).find((w) => w.worker_id === "to-kill");
    assert.equal(row?.status, "dead");
  });

  it("startHeartbeat writes a row and stop marks stopping (fake timers)", () => {
    mock.timers.enable({ apis: ["setInterval", "Date"], now: Date.parse("2026-12-07T04:00:00.000Z") });
    try {
      const db = getDb(dbPath);
      const handle = startHeartbeat({
        workerId: "api-test-1",
        intervalMs: 5000,
        db,
      });
      assert.equal(handle.workerId, "api-test-1");

      let row = listWorkers(db).find((w) => w.worker_id === "api-test-1");
      assert.ok(row);
      assert.equal(row!.status, "alive");
      const firstSeen = row!.last_seen_at;

      mock.timers.tick(5000);
      row = listWorkers(db).find((w) => w.worker_id === "api-test-1");
      assert.ok(row);
      assert.ok(row!.last_seen_at >= firstSeen);

      handle.stop();
      row = listWorkers(db).find((w) => w.worker_id === "api-test-1");
      assert.equal(row?.status, "stopping");

      // Singleton: second start after stop creates a new handle
      const again = startHeartbeat({ workerId: "api-test-1", intervalMs: 5000, db });
      assert.equal(again.workerId, "api-test-1");
      again.stop();
    } finally {
      mock.timers.reset();
      resetHeartbeatSingletonForTests();
    }
  });
});
