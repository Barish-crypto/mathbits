import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { getDb, closeDb } from "../db/index.js";
import { WorkflowEngine } from "./engine.js";

describe("WorkflowEngine - Full Pipeline", () => {
  let engine: WorkflowEngine;

  before(() => {
    closeDb();
    const db = getDb("/tmp/scratchpad/workflow_test.db");
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run("u1", "u1@x.com", "U1");
    db.prepare("INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)").run("j1", "u1", "t", "created", "faceless", "en");
    engine = new WorkflowEngine("/tmp/scratchpad/workflow_test.db");
  });

  after(() => closeDb());

  it("creates and executes workflow", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    assert.ok(id);
    const state = await engine.getWorkflow(id);
    assert.equal(state?.currentStage, "created");
    assert.equal(state?.paused, false);
    assert.equal(state?.cancelled, false);
  });

  it("updates stage with data", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    await engine.updateStage(id, "research", { result: "done" });
    const state = await engine.getWorkflow(id);
    assert.equal(state?.currentStage, "research");
    assert.ok(state?.completedStages.includes("research"));
    assert.equal((state?.data as any).result, "done");
  });

  it("pauses and resumes", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    await engine.pause(id);
    assert.equal((await engine.getWorkflow(id))?.paused, true);
    await engine.resume(id);
    assert.equal((await engine.getWorkflow(id))?.paused, false);
  });

  it("cancels workflow", async () => {
    const id = await engine.createWorkflow("j1", "u1", "t", "faceless", "en");
    await engine.cancel(id);
    assert.equal((await engine.getWorkflow(id))?.cancelled, true);
  });

  it("handles non-existent workflow", async () => {
    const state = await engine.getWorkflow("non-existent-id");
    assert.equal(state, null);
  });
});
