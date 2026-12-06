/**
 * M17.1 PromptIntelligenceCore tests — mock vs live MCP must stay distinguished.
 */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  PromptIntelligenceCore,
  getPromptIntelligenceCore,
  resetPromptIntelligenceCoreForTests,
} from "./promptIntelligenceCore.js";
import { PromptsChatMcpClient, resetPromptsChatMcpForTests } from "./promptsChatMcp.js";
import {
  clearVerifiedCacheForTests,
  writeVerifiedCache,
  readVerifiedCache,
} from "./promptVerifiedCache.js";
import {
  resetMcpCircuitBreakerForTests,
  recordMcpFailure,
  isMcpCircuitOpen,
  getMcpCircuitSnapshot,
} from "./promptCircuitBreaker.js";
import { PROMPT_INTEL_CORE_VERSION } from "./types.js";

describe("PromptIntelligenceCore", () => {
  const prevMode = process.env.PROMPTS_MCP_MODE;
  const prevIntel = process.env.AGENT_PROMPT_INTEL;
  const prevThresh = process.env.PROMPTS_MCP_BREAKER_THRESHOLD;

  beforeEach(() => {
    resetPromptIntelligenceCoreForTests();
    resetPromptsChatMcpForTests();
    resetMcpCircuitBreakerForTests();
    clearVerifiedCacheForTests();
    process.env.PROMPTS_MCP_MODE = "mock";
    delete process.env.AGENT_PROMPT_INTEL;
  });

  afterEach(() => {
    if (prevMode === undefined) delete process.env.PROMPTS_MCP_MODE;
    else process.env.PROMPTS_MCP_MODE = prevMode;
    if (prevIntel === undefined) delete process.env.AGENT_PROMPT_INTEL;
    else process.env.AGENT_PROMPT_INTEL = prevIntel;
    if (prevThresh === undefined) delete process.env.PROMPTS_MCP_BREAKER_THRESHOLD;
    else process.env.PROMPTS_MCP_BREAKER_THRESHOLD = prevThresh;
    clearVerifiedCacheForTests();
    resetMcpCircuitBreakerForTests();
  });

  it("mock MCP pack is labeled mcp_mock (never pretends live)", async () => {
    const core = new PromptIntelligenceCore();
    const pack = await core.resolveForPipeline({
      topic: "sleep debt tips",
      language: "vi",
      forceMock: true,
      skipCache: true,
      client: new PromptsChatMcpClient({ mock: true }),
    });
    assert.equal(pack.provenance.spendCents, 0);
    assert.equal(pack.provenance.coreVersion, PROMPT_INTEL_CORE_VERSION);
    assert.equal(pack.provenance.mcpMock, true);
    assert.ok(
      pack.provenance.sourceUsed === "mcp_mock" ||
        pack.provenance.sourceUsed === "local_library" ||
        pack.provenance.sourceUsed === "safe_default"
    );
    // Must never claim live when forceMock
    assert.notEqual(pack.provenance.sourceUsed, "mcp_live");
    assert.ok(pack.hints.scriptHint);
    assert.ok(pack.hints.researchHint);
    assert.ok(pack.hints.audioHint);
    assert.ok(pack.hints.growthHint);
    assert.ok(pack.hints.vsCameraHint);
    assert.ok(pack.evaluation.overallFit >= 0);
  });

  it("verified_cache tier wins before MCP", async () => {
    writeVerifiedCache({
      topic: "cache-topic-xyz",
      language: "vi",
      role: "script",
      hints: {
        scriptHint: "Cached script craft for short-form voiceover.",
        hookHint: "Cached hook craft naming a concrete pain.",
        visualHint: "Cached bright vertical still craft.",
        researchHint: "Cached research craft — no fake stats.",
        audioHint: "Cached audio pacing craft.",
        growthHint: "Cached growth metadata craft.",
        vsCameraHint: "Cached VS camera craft.",
      },
      sourceUsed: "local_library",
    });
    const hit = readVerifiedCache({ topic: "cache-topic-xyz", language: "vi", role: "script" });
    assert.ok(hit);

    const pack = await getPromptIntelligenceCore().resolveForPipeline({
      topic: "cache-topic-xyz",
      language: "vi",
      forceMock: true,
    });
    assert.equal(pack.provenance.sourceUsed, "verified_cache");
    assert.equal(pack.provenance.cacheHit, true);
    assert.ok(pack.hints.scriptHint?.includes("Cached script"));
  });

  it("AGENT_PROMPT_INTEL=off → safe_default with evidence", async () => {
    process.env.AGENT_PROMPT_INTEL = "off";
    const pack = await getPromptIntelligenceCore().resolveForPipeline({
      topic: "off mode topic",
      language: "en",
      skipCache: true,
      forceMock: true,
    });
    assert.equal(pack.provenance.sourceUsed, "safe_default");
    assert.ok(pack.provenance.warnings.some((w) => /off/i.test(w)));
    assert.ok(pack.hints.scriptHint);
  });

  it("circuit breaker opens after repeated failures", () => {
    process.env.PROMPTS_MCP_BREAKER_THRESHOLD = "2";
    resetMcpCircuitBreakerForTests();
    assert.equal(isMcpCircuitOpen(), false);
    recordMcpFailure("boom1");
    assert.equal(isMcpCircuitOpen(), false);
    recordMcpFailure("boom2");
    assert.equal(isMcpCircuitOpen(), true);
    const snap = getMcpCircuitSnapshot();
    assert.ok(snap.failures >= 2);
  });

  it("distinguishes mock client.isMock() from live client construction", () => {
    const mock = new PromptsChatMcpClient({ mock: true });
    assert.equal(mock.isMock(), true);
    // Live-constructed client is not mock unless env forces it — clear mock env
    delete process.env.PROMPTS_MCP_MODE;
    const liveShaped = new PromptsChatMcpClient({ mock: false });
    assert.equal(liveShaped.isMock(), false);
  });
});

describe("M17.1 live MCP verification gate (opt-in)", () => {
  it("documents how live is distinguished — skipped unless RUN_LIVE_PROMPTS_MCP=1", async () => {
    if (process.env.RUN_LIVE_PROMPTS_MCP !== "1") {
      assert.ok(true, "live MCP not requested — mock path covered above");
      return;
    }
    // Real network path — only when explicitly enabled; never fabricate liveOk
    delete process.env.PROMPTS_MCP_MODE;
    const { getPromptsApiKey } = await import("./promptsKey.js");
    const key = getPromptsApiKey();
    assert.ok(key, "live run requires key file/env (not printed)");
    const client = new PromptsChatMcpClient({ mock: false, timeoutMs: 15_000 });
    assert.equal(client.isMock(), false);
    const survey = await client.survey();
    assert.equal(survey.liveOk, true, "real MCP survey must succeed when RUN_LIVE_PROMPTS_MCP=1");
    assert.notEqual(survey.serverName, "prompts-chat-mock");
    const core = new PromptIntelligenceCore();
    const pack = await core.resolveForPipeline({
      topic: "short form video hook",
      language: "vi",
      skipCache: true,
      forceMock: false,
      client,
    });
    assert.equal(pack.provenance.mcpMock, false);
    assert.ok(
      pack.provenance.sourceUsed === "mcp_live" ||
        pack.provenance.sourceUsed === "local_library" ||
        pack.provenance.sourceUsed === "safe_default"
    );
    if (pack.provenance.sourceUsed === "mcp_live") {
      assert.equal(pack.provenance.mcpConnected, true);
    }
  });
});
