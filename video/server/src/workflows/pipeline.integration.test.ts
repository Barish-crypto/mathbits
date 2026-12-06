import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { WorkflowEngine } from "./engine.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/m8_pipeline_test.db");

describe("WorkflowEngine integration", () => {
  let engine: WorkflowEngine;
  let previousDbPath: string | undefined;

  before(() => {
    process.env.AGENT_LLM = "off";
    previousDbPath = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = TEST_DB;
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    const db = getDb(TEST_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "u-pipe",
      "pipe@example.com",
      "Pipe"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("job-pipe", "u-pipe", "pipeline topic", "created", "faceless", "en");
    engine = new WorkflowEngine(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (previousDbPath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDbPath;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("executePipeline runs full multi-agent chain to analytics", async () => {
    const workflowId = await engine.createWorkflow("job-pipe", "u-pipe", "pipeline topic", "faceless", "en");
    await engine.executePipeline(workflowId, "u-pipe");
    const state = await engine.getWorkflow(workflowId);
    assert.ok(state);
    assert.equal(state.currentStage, "analytics");
    assert.ok(state.completedStages.includes("manager"));
    assert.ok(state.completedStages.includes("research"));
    assert.ok(state.completedStages.includes("analytics"));
    assert.ok((state.data as { manager?: unknown }).manager);
  });

  it("refuse executePipeline for unknown workflow", async () => {
    await assert.rejects(() => engine.executePipeline("missing-wf", "u-pipe"), /Workflow not found/);
  });

  it("preserves pause flag across stage updates", async () => {
    const workflowId = await engine.createWorkflow("job-pipe", "u-pipe", "pause topic", "faceless", "en");
    await engine.pause(workflowId);
    await engine.updateStage(workflowId, "script", { note: "paused-update" });
    const state = await engine.getWorkflow(workflowId);
    assert.equal(state?.paused, true);
    assert.equal(state?.currentStage, "script");
    assert.equal((state?.data as { note?: string }).note, "paused-update");
  });
});
