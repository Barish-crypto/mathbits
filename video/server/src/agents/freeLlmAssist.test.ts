import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractJson, splitHookBodyCta, agentLlmEnabled } from "./freeLlmAssist.js";

describe("freeLlmAssist", () => {
  it("extractJson parses fenced and raw objects", () => {
    const a = extractJson<{ hook: string }>('{"hook":"Hi"}');
    assert.equal(a?.hook, "Hi");
    const b = extractJson<{ x: number }>("```json\n{\"x\":1}\n```");
    assert.equal(b?.x, 1);
    const c = extractJson("not json");
    assert.equal(c, null);
  });

  it("splitHookBodyCta splits spoken lines", () => {
    const r = splitHookBodyCta("Hook one. Body two tips here. Follow now!");
    assert.equal(r.hook, "Hook one.");
    assert.match(r.body, /Body/);
    assert.match(r.cta, /Follow/);
  });

  it("agentLlmEnabled respects AGENT_LLM=off", () => {
    const prev = process.env.AGENT_LLM;
    process.env.AGENT_LLM = "off";
    assert.equal(agentLlmEnabled(), false);
    if (prev === undefined) delete process.env.AGENT_LLM;
    else process.env.AGENT_LLM = prev;
  });

  it("extractJson recovers object from noisy prefix", () => {
    const r = extractJson<{ hook: string }>('Sure!\n{"hook":"Go","body":"Do it"}');
    assert.equal(r?.hook, "Go");
  });
});
