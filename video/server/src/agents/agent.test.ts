import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { getDb, closeDb } from "../db/index.js";
import { ManagerAgent } from "./manager.js";
import { TrendHunterAgent } from "./trendHunter.js";
import { ResearchAgent } from "./research.js";
import { ScriptwriterAgent } from "./scriptwriter.js";
import { StoryboardAgent } from "./storyboard.js";
import { CharacterDesignerAgent } from "./characterDesigner.js";
import { VisualGeneratorAgent } from "./visualGenerator.js";
import { VideoGeneratorAgent } from "./videoGenerator.js";
import { VoiceEditorAgent } from "./voiceEditor.js";
import { QAInspectorAgent } from "./qaInspector.js";
import { GrowthOptimizerAgent } from "./growthOptimizer.js";
import { PublisherAgent } from "./publisher.js";

describe("All 12 Agents", () => {
  before(() => {
    // Deterministic unit tests — no live FreeLLM calls
    process.env.AGENT_LLM = "off";
    closeDb();
    const db = getDb("/tmp/scratchpad/agent_test.db");
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run("u1", "u1@x.com", "U1");
    db.prepare("INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)").run("j1", "u1", "test topic", "created", "faceless", "en");
  });

  const ctx = {
    jobId: "j1",
    workflowId: "w1",
    userId: "u1",
    budgetCents: 10000,
    spentCents: 0,
    logger: (level: string, msg: string, meta?: Record<string, unknown>) => {},
  };

  it("ManagerAgent", async () => {
    const agent = new ManagerAgent();
    const result = await agent.execute({ jobId: "j1", userId: "u1", topic: "test", mode: "faceless", language: "en" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.workflowId);
  });

  it("TrendHunterAgent", async () => {
    const agent = new TrendHunterAgent();
    const result = await agent.execute({ topic: "AI", language: "en" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.trends?.length);
  });

  it("ResearchAgent", async () => {
    const agent = new ResearchAgent();
    const result = await agent.execute({ topic: "AI", language: "en" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.claims?.length);
  });

  it("ScriptwriterAgent", async () => {
    const agent = new ScriptwriterAgent();
    const result = await agent.execute({ topic: "AI", research: "research data", language: "en", mode: "faceless" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.script?.hook);
  });

  it("StoryboardAgent", async () => {
    const agent = new StoryboardAgent();
    const result = await agent.execute({ script: "test script", durationTarget: 30 }, ctx);
    assert.equal(result.success, true);
    const scenes = result.data?.storyboard?.scenes;
    assert.ok(Array.isArray(scenes) && scenes.length >= 3);
    const sum = scenes!.reduce((a, s) => a + s.durationSec, 0);
    assert.ok(Math.abs(sum - 30) < 0.1, `scene durations must sum to target, got ${sum}`);
  });

  it("CharacterDesignerAgent", async () => {
    const agent = new CharacterDesignerAgent();
    const result = await agent.execute({ userId: "u1", mode: "faceless", topic: "AI" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.characters?.length);
  });

  it("VisualGeneratorAgent", async () => {
    const agent = new VisualGeneratorAgent();
    const result = await agent.execute({ scenes: [{ sceneNumber: 1, visualPrompt: "test" }] }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.assets?.length);
  });

  it("VideoGeneratorAgent", async () => {
    const agent = new VideoGeneratorAgent();
    const result = await agent.execute({ assets: [{ sceneNumber: 1, url: "mock://test.png" }] }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.clips?.length);
  });

  it("VoiceEditorAgent", async () => {
    const agent = new VoiceEditorAgent();
    const result = await agent.execute(
      { script: "test script for voice", language: "en", durationTargetSec: 20 },
      ctx
    );
    assert.equal(result.success, true);
    assert.ok(result.data?.voice?.audioUrl);
    assert.equal(result.data?.voice?.durationSec, 20);
  });

  it("QAInspectorAgent", async () => {
    const agent = new QAInspectorAgent();
    const result = await agent.execute(
      {
        videoJobId: "j1",
        checks: ["resolution", "audio"],
        liveResults: [
          { checkType: "resolution", passed: true, details: "ok" },
          { checkType: "audio", passed: true, details: "ok" },
        ],
        productionSuccess: true,
        expectedDurationSec: 30,
        actualDurationSec: 30,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.ok(result.data?.results?.length);
    assert.equal(result.data?.passed, true);
  });

  it("GrowthOptimizerAgent", async () => {
    const agent = new GrowthOptimizerAgent();
    const result = await agent.execute({ topic: "AI", script: "test", platform: "tiktok" }, ctx);
    assert.equal(result.success, true);
    assert.ok(result.data?.metadata?.title);
  });

  it("PublisherAgent", async () => {
    const agent = new PublisherAgent();
    const result = await agent.execute(
      {
        videoJobId: "j1",
        platform: "tiktok",
        metadata: { title: "test", description: "test", hashtags: [] },
        videoUrl: "mock://video.mp4",
        dryRun: true,
      },
      ctx
    );
    assert.equal(result.success, true);
    // Dry-run must NOT claim a real social post
    assert.equal(result.data?.result?.success, false);
    assert.equal(result.data?.dryRun, true);
    // OAuth activation smoke wired (no platform post)
    assert.ok(Array.isArray(result.data?.oauth));
    assert.equal(result.data?.oauth?.length, 3);
    assert.ok(result.data?.oauth?.some((o) => o.platform === "tiktok"));
  });

  it("PublisherAgent skip still returns oauth smoke", async () => {
    const agent = new PublisherAgent();
    const result = await agent.execute(
      {
        videoJobId: "j1",
        platform: "tiktok",
        metadata: { title: "test", description: "test", hashtags: [] },
        videoUrl: "mock://video.mp4",
        skip: true,
        skipReason: "free_only — không publish TikTok/social",
        dryRun: true,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data?.skipped, true);
    assert.equal(result.data?.dryRun, true);
    assert.equal(result.data?.result?.success, false);
    assert.ok((result.data?.oauth || []).length === 3);
  });

  it("ManagerAgent plan respects duration + skips", async () => {
    const agent = new ManagerAgent();
    const result = await agent.execute(
      {
        jobId: "j1",
        userId: "u1",
        topic: "test",
        mode: "faceless",
        language: "en",
        durationTargetSec: 60,
        skipCharacter: true,
        skipPublish: true,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data?.durationTargetSec, 60);
    assert.ok(result.data?.skipStages?.includes("character_design"));
    assert.ok(result.data?.skipStages?.includes("publishing"));
    assert.ok(!result.data?.plan.includes("character_design"));
  });

  it("VideoGeneratorAgent prefers liveClips", async () => {
    const agent = new VideoGeneratorAgent();
    // mock:// skips local existence check; file:// paths must exist on disk.
    const result = await agent.execute(
      {
        assets: [{ sceneNumber: 1, url: "mock://x.png" }],
        liveClips: [
          {
            sceneNumber: 1,
            clipUrl: "mock://out.mp4",
            provider: "ffmpeg_local",
            jobId: "r1",
          },
        ],
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data?.clips[0].provider, "ffmpeg_local");
    assert.ok(result.data?.clips[0].clipUrl.includes("out.mp4"));
  });

  it("CharacterDesignerAgent faceless brand kit", async () => {
    const agent = new CharacterDesignerAgent();
    const result = await agent.execute(
      { userId: "u1", mode: "faceless", topic: "AI tips", language: "vi", facelessBrandKit: true },
      ctx
    );
    assert.equal(result.success, true);
    assert.ok(result.data?.characters?.length);
    assert.ok(result.data?.brandKit?.palette?.length);
  });
});
