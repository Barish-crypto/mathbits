import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, closeDb } from "../db/index.js";
import { ScriptwriterAgent } from "./scriptwriter.js";
import { StoryboardAgent } from "./storyboard.js";
import { VisualGeneratorAgent } from "./visualGenerator.js";
import { VoiceEditorAgent } from "./voiceEditor.js";
import { QAInspectorAgent } from "./qaInspector.js";
import { BaseAgent } from "./base.js";
import type { AgentContext } from "./types.js";

describe("agent reliability upgrades", () => {
  before(() => {
    process.env.AGENT_LLM = "off";
    process.env.AGENT_VISUAL = "off";
    process.env.AGENT_TTS = "off";
    closeDb();
    const db = getDb("/tmp/scratchpad/agent_reliability.db");
    db.prepare("INSERT OR IGNORE INTO users (id, email, name) VALUES (?, ?, ?)").run(
      "u-rel",
      "rel@x.com",
      "Rel"
    );
    db.prepare(
      "INSERT OR IGNORE INTO video_jobs (id, user_id, topic, status, mode, language) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("j-rel", "u-rel", "reliability", "created", "faceless", "vi");
  });

  const ctx: AgentContext = {
    jobId: "j-rel",
    workflowId: "w-rel",
    userId: "u-rel",
    budgetCents: 10000,
    spentCents: 0,
    logger: () => {},
  };

  it("ScriptwriterAgent fallback scales with durationTargetSec (not stuck ~30s)", async () => {
    const agent = new ScriptwriterAgent();
    const short = await agent.execute(
      { topic: "đọc sách", research: "", language: "vi", mode: "faceless", durationTargetSec: 30 },
      ctx
    );
    const long = await agent.execute(
      { topic: "đọc sách", research: "", language: "vi", mode: "faceless", durationTargetSec: 60 },
      ctx
    );
    assert.equal(short.success, true);
    assert.equal(long.success, true);
    const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
    const shortN = words(
      `${short.data!.script.hook} ${short.data!.script.body} ${short.data!.script.cta}`
    );
    const longN = words(
      `${long.data!.script.hook} ${long.data!.script.body} ${long.data!.script.cta}`
    );
    assert.ok(longN > shortN, `expected 60s script longer: ${longN} vs ${shortN}`);
    assert.ok(longN >= 150, `60s budget should be substantial, got ${longN}`);
  });

  it("StoryboardAgent normalizes scene durations to target", async () => {
    const agent = new StoryboardAgent();
    const result = await agent.execute(
      {
        script: "Hook tip. Body tip two. Body tip three. Call to action now.",
        durationTarget: 60,
        topic: "AI tools",
        language: "en",
        sceneCount: 4,
      },
      ctx
    );
    assert.equal(result.success, true);
    const scenes = result.data!.storyboard.scenes;
    const sum = scenes.reduce((a, s) => a + s.durationSec, 0);
    assert.ok(Math.abs(sum - 60) < 0.1, `sum=${sum}`);
    assert.equal(result.data!.storyboard.totalDurationSec, 60);
    for (const s of scenes) {
      assert.match(s.visualPrompt, /bright|no text|photoreal|Stock|subject/i);
    }
  });

  it("VisualGeneratorAgent prefers liveAssets over mock", async () => {
    const agent = new VisualGeneratorAgent();
    const result = await agent.execute(
      {
        scenes: [{ sceneNumber: 1, visualPrompt: "desk laptop" }],
        liveAssets: [
          { sceneNumber: 1, url: "file:///tmp/real.jpg", prompt: "desk laptop" },
        ],
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.assets[0].url, "file:///tmp/real.jpg");
    assert.ok(!result.data!.assets[0].url.startsWith("mock://"));
  });

  it("VoiceEditorAgent uses durationTargetSec (not hardcoded 30)", async () => {
    const agent = new VoiceEditorAgent();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "voice-agent-"));
    const result = await agent.execute(
      {
        script: "Một hai ba bốn năm. Sáu bảy tám chín mười. Theo dõi để xem tiếp.",
        language: "vi",
        durationTargetSec: 45,
        workDir: tmp,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.voice.durationSec, 45);
    assert.ok((result.data!.subtitleCueCount || 0) >= 1);
    assert.ok(result.data!.voice.subtitleUrl.includes("agent_voice_subs.srt"));
    assert.ok(fs.existsSync(path.join(tmp, "agent_voice_subs.srt")));
  });

  it("VoiceEditorAgent prefers liveVoice duration", async () => {
    const agent = new VoiceEditorAgent();
    const result = await agent.execute(
      {
        script: "Hello world tip one. Tip two follows. Follow for more.",
        language: "en",
        durationTargetSec: 60,
        liveVoice: {
          audioUrl: "file:///tmp/voice.mp3",
          subtitleUrl: "file:///tmp/subs.srt",
          durationSec: 58.2,
          provider: "edge_tts",
        },
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.voice.durationSec, 58.2);
    assert.equal(result.data!.providerHints?.[0], "edge_tts");
  });

  it("VoiceEditorAgent rejects non-finite liveVoice durationSec", async () => {
    const agent = new VoiceEditorAgent();
    const result = await agent.execute(
      {
        script: "Hello world tip one. Tip two follows. Follow for more.",
        language: "en",
        durationTargetSec: 45,
        liveVoice: {
          audioUrl: "file:///tmp/voice.mp3",
          subtitleUrl: "file:///tmp/subs.srt",
          durationSec: Number.POSITIVE_INFINITY,
          provider: "edge_tts",
        },
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.voice.durationSec, 45);
  });

  it("VoiceEditorAgent rejects non-finite durationTargetSec", async () => {
    const agent = new VoiceEditorAgent();
    const result = await agent.execute(
      {
        script: "One tip. Two tip. Three tip. Follow for more habits tonight.",
        language: "en",
        durationTargetSec: Number.POSITIVE_INFINITY,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.ok(Number.isFinite(result.data!.voice.durationSec));
    assert.ok(result.data!.voice.durationSec! >= 15);
    assert.ok(result.data!.voice.durationSec! <= 120);
  });

  it("QAInspectorAgent fails non-finite actualDurationSec", async () => {
    const agent = new QAInspectorAgent();
    const result = await agent.execute(
      {
        videoJobId: "j-nan-dur",
        checks: ["duration"],
        expectedDurationSec: 60,
        actualDurationSec: Number.POSITIVE_INFINITY,
        videoPath: undefined,
      },
      ctx
    );
    assert.equal(result.success, true);
    const row = result.data!.results.find((r) => r.checkType === "duration_target");
    assert.ok(row);
    assert.equal(row!.passed, false);
    assert.match(row!.details || "", /non-finite/);
  });

  it("QAInspectorAgent fails duration_target mismatch", async () => {
    const agent = new QAInspectorAgent();
    const result = await agent.execute(
      {
        videoJobId: "j-rel",
        checks: ["duration"],
        expectedDurationSec: 60,
        actualDurationSec: 30,
        liveResults: [{ checkType: "file_exists", passed: true, details: "ok" }],
        productionSuccess: true,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.passed, false);
    assert.ok(result.data!.results.some((r) => r.checkType === "duration_target" && !r.passed));
  });

  it("QAInspectorAgent fails subtitle past media", async () => {
    const agent = new QAInspectorAgent();
    const result = await agent.execute(
      {
        videoJobId: "j-rel",
        checks: ["audio"],
        liveResults: [{ checkType: "audio", passed: true, details: "ok" }],
        productionSuccess: true,
        subtitleEndSec: 40,
        mediaDurationSec: 30,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(result.data!.passed, false);
    assert.ok(result.data!.results.some((r) => r.checkType === "subtitle_sync" && !r.passed));
  });

  it("QAInspectorAgent ignores non-finite mediaDuration for subtitle_sync", async () => {
    const agent = new QAInspectorAgent();
    const result = await agent.execute(
      {
        videoJobId: "j-rel",
        checks: ["audio"],
        liveResults: [{ checkType: "audio", passed: true, details: "ok" }],
        productionSuccess: true,
        subtitleEndSec: 10,
        mediaDurationSec: Number.POSITIVE_INFINITY,
      },
      ctx
    );
    assert.equal(result.success, true);
    assert.equal(
      result.data!.results.some((r) => r.checkType === "subtitle_sync"),
      false
    );
  });

  it("agents report promptVersion 1.3 catalog", async () => {
    const sw = new ScriptwriterAgent();
    const sb = new StoryboardAgent();
    const qa = new QAInspectorAgent();
    // Agent class versions are independent of the prompt catalog version:
    // classes were bumped (1.4.1/1.4.1/1.4.3) while PRODUCTION_PROMPT_VERSION
    // in prompts/productionPrompts.ts remains "prod-prompts-v1.3".
    assert.equal(sw.version, "1.4.1");
    assert.equal(sb.version, "1.4.1");
    assert.equal(qa.version, "1.4.3");
    const script = await sw.execute(
      { topic: "ngủ ngon", research: "", language: "vi", mode: "faceless", durationTargetSec: 30 },
      ctx
    );
    assert.equal(script.success, true);
    assert.equal(script.data!.promptVersion, "prod-prompts-v1.3");
    const board = await sb.execute(
      {
        script: "Hook tip. Body tip. CTA follow.",
        durationTarget: 45,
        topic: "ngủ ngon",
        language: "vi",
        sceneCount: 3,
      },
      ctx
    );
    assert.equal(board.success, true);
    assert.equal(board.data!.promptVersion, "prod-prompts-v1.3");
  });

  it("BaseAgent does not retry non-retryable errors", async () => {
    class BoomAgent extends BaseAgent<{ x: number }, { y: number }> {
      name = "BoomAgent";
      version = "1.0.0";
      timeoutMs = 5000;
      maxRetries = 3;
      calls = 0;
      protected async executeInternal(): Promise<{ y: number }> {
        this.calls++;
        throw new Error("PIXABAY_API_KEY not configured");
      }
    }
    const agent = new BoomAgent();
    const result = await agent.execute({ x: 1 }, ctx);
    assert.equal(result.success, false);
    assert.equal(agent.calls, 1);
  });
});
