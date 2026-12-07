import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  AGENT_CATALOG,
  expectedAgentCount,
  listAgentClassNames,
  getAgentByClassName,
} from "./agentRegistry.js";
import { assertZeroCostRouting, routeTableForAllAgents, resolveModelRoute } from "./modelRouting.js";
import {
  createCollaborationContext,
  recordHandoff,
  requireHandoffs,
  FREE_PATH_HANDOFF_KEYS,
} from "./collaboration.js";
import { lessonsFromQaFailures, recordAndPatch, loadLessons } from "./selfImprove.js";
import { beginOrchestration, applySelfImproveFromQa, catalogStages } from "./orchestration.js";

describe("M15.5 agent intelligence", () => {
  before(() => {
    process.env.AGENT_LLM = "off";
    process.env.COST_MODE = "free_only";
  });

  it("catalog discovers exactly 12 agents with known class names", () => {
    assert.equal(expectedAgentCount(), 12);
    assert.equal(AGENT_CATALOG.length, 12);
    const names = listAgentClassNames();
    for (const n of [
      "ManagerAgent",
      "TrendHunterAgent",
      "ResearchAgent",
      "ScriptwriterAgent",
      "StoryboardAgent",
      "CharacterDesignerAgent",
      "VisualGeneratorAgent",
      "VideoGeneratorAgent",
      "VoiceEditorAgent",
      "QAInspectorAgent",
      "GrowthOptimizerAgent",
      "PublisherAgent",
    ]) {
      assert.ok(names.includes(n), `missing ${n}`);
      assert.ok(getAgentByClassName(n));
    }
  });

  it("model routing is $0 only", () => {
    const routes = routeTableForAllAgents();
    assert.equal(routes.length, 12);
    assertZeroCostRouting(routes);
    for (const r of routes) {
      assert.equal(r.costUsd, 0);
      assert.ok(["freellmapi", "template", "pipeline_live", "none"].includes(r.provider));
    }
    const pub = resolveModelRoute(getAgentByClassName("PublisherAgent")!);
    assert.equal(pub.provider, "none");
  });

  it("collaboration handoffs validate", () => {
    const ctx = createCollaborationContext({
      jobId: "j1",
      workflowId: "w1",
      topic: "t",
      language: "vi",
      mode: "faceless",
      durationTargetSec: 60,
    });
    recordHandoff(ctx, {
      fromAgent: "ManagerAgent",
      toAgent: "TrendHunterAgent",
      key: "plan",
      status: "ready",
      payload: ["manager"],
    });
    assert.equal(requireHandoffs(ctx, ["plan"]).ok, true);
    assert.deepEqual(requireHandoffs(ctx, ["script"]).missing, ["script"]);
    assert.ok(FREE_PATH_HANDOFF_KEYS.includes("qa"));
  });

  it("self-improve derives duration lesson from QA fail", () => {
    const lessons = lessonsFromQaFailures({
      jobId: "j-fail",
      fails: [{ checkType: "duration_target", details: "duration_target_mismatch actual=30 target=60" }],
    });
    assert.equal(lessons.length, 1);
    assert.equal(lessons[0].category, "duration");
    assert.equal(lessons[0].agent, "ScriptwriterAgent");
    assert.match(lessons[0].fixHint, /2\.45 wps/);
  });

  it("prompt patches target Scriptwriter for next-job inject", async () => {
    const { promptPatchesFromLessons } = await import("./selfImprove.js");
    const lessons = lessonsFromQaFailures({
      jobId: "j-next",
      fails: [{ checkType: "duration_target", details: "undershoot short word budget" }],
    });
    const patches = promptPatchesFromLessons(lessons, "ScriptwriterAgent");
    assert.ok(patches.length >= 1);
    assert.match(patches[0], /\[lesson:duration\]/);
    // Duration lessons also surface for Storyboard inject (same filter path).
    const story = promptPatchesFromLessons(lessons, "StoryboardAgent");
    assert.ok(story.length >= 1);
  });

  it("self-improve persists lessons locally", () => {
    const storePath = path.resolve("C:/Project/video/server/data/agent_lessons_test.json");
    try {
      if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
      const report = recordAndPatch({
        jobId: "j2",
        fails: [{ checkType: "subtitle_sync", details: "subtitle_past_media end=61 media=59" }],
        storePath,
      });
      assert.equal(report.lessonsAdded, 1);
      assert.ok(report.promptPatches.length >= 1);
      const loaded = loadLessons(storePath);
      assert.ok(loaded.length >= 1);
      assert.equal(loaded[loaded.length - 1].category, "subtitle");
    } finally {
      if (fs.existsSync(storePath)) fs.unlinkSync(storePath);
    }
  });

  it("orchestration begin + applySelfImprove", () => {
    const orch = beginOrchestration({
      jobId: "j3",
      workflowId: "w3",
      topic: "demo",
      language: "vi",
      mode: "faceless",
      durationTargetSec: 60,
    });
    assert.equal(orch.agentCount, 12);
    assert.equal(orch.routes.length, 12);
    assert.equal(catalogStages().length, 12);
    const none = applySelfImproveFromQa({
      jobId: "j3",
      qaPassed: true,
      results: [{ checkType: "ok", passed: true }],
    });
    assert.equal(none, null);
  });
});
