import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { getDb, closeDb } from "../db/index.js";
import { WorkflowEngine, PIPELINE_STAGES } from "./engine.js";

const TEST_DB_PATH = path.resolve("C:/Project/video/server/data/pipeline_nightly_test.db");

describe("Full multi-agent pipeline", () => {
  let engine: WorkflowEngine;

  before(() => {
    process.env.AGENT_LLM = "off";
    closeDb();
    const db = getDb(TEST_DB_PATH);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "u-pipe",
      "pipe@x.com",
      "Pipe"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("job-pipe-1", "u-pipe", "Nightly hardening", "created", "faceless", "en");
    engine = new WorkflowEngine(TEST_DB_PATH);
  });

  after(() => {
    closeDb(TEST_DB_PATH);
  });

  it("runs Manager through analytics stages", async () => {
    const id = await engine.createWorkflow("job-pipe-1", "u-pipe", "Nightly hardening", "faceless", "en");
    await engine.executePipeline(id, "u-pipe");
    const state = await engine.getWorkflow(id);
    assert.ok(state);
    assert.equal(state!.currentStage, "analytics");
    for (const stage of [
      "manager",
      "trend_hunt",
      "research",
      "script",
      "storyboard",
      "character_design",
      "visual_generation",
      "video_generation",
      "voice_generation",
      "qa",
      "metadata",
      "publishing",
      "analytics",
    ]) {
      assert.ok(state!.completedStages.includes(stage), `missing stage ${stage}`);
    }
    assert.ok(PIPELINE_STAGES.includes("research"));
    assert.ok(state!.data.script);
    assert.ok(state!.data.storyboard);
    assert.ok(state!.data.qa);
  });
});
