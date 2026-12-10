import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { closeDb, getDb } from "../db/index.js";
import { WorkflowEngine } from "./engine.js";
import {
  isGenericSeedTopic,
  pickAngledTopic,
  isFacelessFreeProduceMode,
  shouldSkipPublish,
  PIPELINE_AGENTS,
} from "./freePipelinePolicy.js";
import { splitScriptToScenes } from "./freeLivePipeline.js";
import { expectedAgentCount } from "../agents/agentRegistry.js";

const TEST_DB = path.resolve("C:/Project/video/server/data/free_pipeline_wire_test.db");

describe("splitScriptToScenes", () => {
  it("rejects Infinity/non-positive count", () => {
    const script = "Một. Hai. Ba. Bốn. Năm. Sáu.";
    assert.equal(splitScriptToScenes(script, Number.POSITIVE_INFINITY).length, 3);
    assert.equal(splitScriptToScenes(script, Number.NaN).length, 3);
    assert.equal(splitScriptToScenes(script, 0).length, 3);
    assert.equal(splitScriptToScenes(script, 4).length, 4);
  });
});

describe("freePipelinePolicy", () => {
  it("treats faceless and cinematic as faceless free-produce modes", () => {
    assert.equal(isFacelessFreeProduceMode("faceless"), true);
    assert.equal(isFacelessFreeProduceMode("faceless_free"), true);
    assert.equal(isFacelessFreeProduceMode("cinematic"), true);
    assert.equal(isFacelessFreeProduceMode("avatar"), false);
  });

  it("always skips publish on freeOnlyLive", () => {
    const r = shouldSkipPublish({
      freeOnlyLive: true,
      skipPublish: true,
      autoPublishEnv: "true",
    });
    assert.equal(r.skip, true);
    assert.ok(r.reason?.includes("TikTok") || r.reason?.includes("free_only"));
  });

  it("lists pipeline catalog agents", () => {
    assert.equal(PIPELINE_AGENTS.length, expectedAgentCount());
    assert.ok(PIPELINE_AGENTS.includes("GrowthOptimizerAgent"));
    const agents: readonly string[] = PIPELINE_AGENTS;
    assert.ok(!agents.includes("PublisherAgent"));
    assert.ok(!agents.includes("CharacterDesignerAgent"));
  });

  it("keeps specific seeds; only angles generic topics with overlap", () => {
    const specific = "VP43 smoke free produce thói quen";
    assert.equal(isGenericSeedTopic(specific), false);
    assert.equal(
      pickAngledTopic(specific, [
        { topic: "5 dấu hiệu bỏ thuốc lá cùng VP43", confidence: 0.95 },
        { topic: "thói quen đọc sách buổi sáng", confidence: 0.9 },
      ]),
      specific
    );

    assert.equal(isGenericSeedTopic("đọc sách"), true);
    assert.equal(
      pickAngledTopic("đọc sách", [
        { topic: "5 dấu hiệu bỏ thuốc lá", confidence: 0.99 },
        { topic: "Thói quen đọc sách 10 phút mỗi sáng", confidence: 0.85 },
      ]),
      "Thói quen đọc sách 10 phút mỗi sáng"
    );

    assert.equal(
      pickAngledTopic("đọc sách", [
        { topic: "Thói quen đọc sách NaN conf", confidence: Number.NaN },
        { topic: "Thói quen đọc sách tốt", confidence: 0.9 },
      ]),
      "Thói quen đọc sách tốt"
    );
  });

  it("scheduler pickTopic supports hands-off create (no human prompt)", async () => {
    const { dailyQuotaScheduler } = await import("../scheduler/dailyQuotaScheduler.js");
    const a = dailyQuotaScheduler.pickTopic(0);
    const b = dailyQuotaScheduler.pickTopic(1);
    assert.ok(a.length > 5);
    assert.ok(b.length > 5);
    assert.notEqual(a, b);
  });
});

describe("executePipeline freeOnlyLive wiring (mock path still returns agent log)", () => {
  let engine: WorkflowEngine;
  let previousDb: string | undefined;

  before(() => {
    process.env.AGENT_LLM = "off";
    previousDb = process.env.DATABASE_PATH;
    process.env.DATABASE_PATH = TEST_DB;
    process.env.COST_MODE = "free_only";
    closeDb();
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
    const db = getDb(TEST_DB);
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "u-free",
      "free@x.com",
      "Free"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("job-free-wire", "u-free", "wire topic", "created", "faceless", "vi");
    engine = new WorkflowEngine(TEST_DB);
  });

  after(() => {
    closeDb(TEST_DB);
    if (previousDb === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDb;
    if (fs.existsSync(TEST_DB)) fs.unlinkSync(TEST_DB);
  });

  it("mock executePipeline returns agent log without publish stage", async () => {
    const id = await engine.createWorkflow(
      "job-free-wire",
      "u-free",
      "wire topic",
      "faceless",
      "vi"
    );
    const result = await engine.executePipeline(id, "u-free", { skipPublish: true });
    assert.ok(result);
    assert.ok(Array.isArray(result!.agents));
    assert.ok(result!.agents.length >= expectedAgentCount());
    assert.ok(!result!.agents.some((a) => a.agent === "PublisherAgent"));
    const state = await engine.getWorkflow(id);
    assert.equal(state!.currentStage, "analytics");
    assert.ok(!state!.completedStages.includes("publishing"));
  });

  it("FreeProduceInput path creates workflow before live (dry structure)", async () => {
    const { FreeProductionPipeline } = await import("../pipeline/freeProductionPipeline.js");
    const p = new FreeProductionPipeline(TEST_DB);
    assert.ok(typeof p.produce === "function");
  });

  it("explicit topic preservation and async failure error persistence guards are wired", () => {
    const apiRoutesDir = path.resolve(path.dirname(TEST_DB), "../src/api/routes");
    const routesFiles = [path.resolve(path.dirname(TEST_DB), "../src/api/routes.ts")];
    if (fs.existsSync(apiRoutesDir)) {
      for (const f of fs.readdirSync(apiRoutesDir).sort()) {
        if (f.endsWith(".ts")) routesFiles.push(path.join(apiRoutesDir, f));
      }
    }
    const routesSrc = routesFiles.map((f) => fs.readFileSync(f, "utf8")).join("\n");
    const liveSrc = fs.readFileSync(
      path.resolve(path.dirname(TEST_DB), "../src/workflows/freeLivePipeline.ts"),
      "utf8"
    );
    const prodSrc = fs.readFileSync(
      path.resolve(path.dirname(TEST_DB), "../src/pipeline/freeProductionPipeline.ts"),
      "utf8"
    );
    assert.match(routesSrc, /if\s*\(\s*topicAutoPicked\s*&&\s*\(!topic\s*\|\|\s*topicTooClose/);
    assert.match(liveSrc, /if\s*\(\s*options\.topicAutoPicked\s*&&\s*topicTooClose/);
    assert.match(prodSrc, /error\.json/);
  });
});