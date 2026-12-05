import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { getDb, closeDb } from "../db/index.js";
import { WorkflowEngine } from "./engine.js";

const TEST_DB_PATH = "/tmp/scratchpad/test_reel.db";

describe("WorkflowEngine", () => {
  let engine: WorkflowEngine;

  before(() => {
    closeDb();
    const db = getDb(TEST_DB_PATH);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run("u1", "u1@x.com", "U1");
    db.prepare("INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)").run("j1", "u1", "t", "created", "faceless", "en");
    engine = new WorkflowEngine(TEST_DB_PATH);
  });

  after(() => {
    closeDb();
  });

  it("creates workflow", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    assert.ok(id);
    const state = await engine.getWorkflow(id);
    assert.equal(state?.currentStage, "created");
  });

  it("updates stage", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    await engine.updateStage(id, "research", { foo: "bar" });
    const state = await engine.getWorkflow(id);
    assert.equal(state?.currentStage, "research");
    assert.ok(state?.completedStages.includes("research"));
    assert.equal((state?.data as any).foo, "bar");
  });

  it("pause/resume/cancel", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    await engine.pause(id);
    assert.equal((await engine.getWorkflow(id))?.paused, true);
    await engine.resume(id);
    assert.equal((await engine.getWorkflow(id))?.paused, false);
    await engine.cancel(id);
    assert.equal((await engine.getWorkflow(id))?.cancelled, true);
  });
});
