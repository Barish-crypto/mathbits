import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  enrichVisualPromptForStock,
  estimateSpokenSec,
  isNonRetryableAgentError,
  normalizeSceneDurations,
  raceWithTimeout,
  spokenWordBudget,
  stockSearchQueryFromPrompt,
} from "./agentHelpers.js";
import { SPOKEN_WORDS_PER_SEC, wordBudgetForDurationSec } from "../pipeline/durationIntegrity.js";
import type { SceneSpec } from "./types.js";

describe("agentHelpers", () => {
  it("normalizeSceneDurations rejects NaN minSceneSec", () => {
    const scenes = [
      { role: "hook", text: "a", durationSec: 5 },
      { role: "visual", text: "b", durationSec: 5 },
      { role: "cta", text: "c", durationSec: 5 },
    ] as any;
    const out = normalizeSceneDurations(scenes, 30, Number.NaN);
    const sum = out.reduce((a, s) => a + s.durationSec, 0);
    assert.ok(Math.abs(sum - 30) < 0.05);
    for (const s of out) assert.ok(Number.isFinite(s.durationSec) && s.durationSec > 0);
  });

  it("normalizeSceneDurations sums to target", () => {
    const scenes: SceneSpec[] = [
      {
        sceneNumber: 1,
        description: "a",
        shotType: "close-up",
        durationSec: 10,
        visualPrompt: "x",
        audioCue: "a",
      },
      {
        sceneNumber: 2,
        description: "b",
        shotType: "medium",
        durationSec: 5,
        visualPrompt: "y",
        audioCue: "b",
      },
      {
        sceneNumber: 3,
        description: "c",
        shotType: "wide",
        durationSec: 100,
        visualPrompt: "z",
        audioCue: "c",
      },
    ];
    const out = normalizeSceneDurations(scenes, 60);
    const sum = out.reduce((a, s) => a + s.durationSec, 0);
    assert.ok(Math.abs(sum - 60) < 0.05, `sum=${sum}`);
    assert.equal(out.length, 3);
  });

  it("normalizeSceneDurations rejects Infinity durationSec weights", () => {
    const scenes = [
      { role: "hook", text: "a", durationSec: Number.POSITIVE_INFINITY },
      { role: "visual", text: "b", durationSec: Number.NaN },
      { role: "cta", text: "c", durationSec: -5 },
    ] as any;
    const out = normalizeSceneDurations(scenes, 30);
    const sum = out.reduce((a: number, s: { durationSec: number }) => a + s.durationSec, 0);
    assert.ok(Math.abs(sum - 30) < 0.05, `sum=${sum}`);
    for (const s of out) assert.ok(Number.isFinite(s.durationSec) && s.durationSec > 0);
  });

  it("spokenWordBudget mirrors durationIntegrity (~2.45 wps)", () => {
    assert.equal(spokenWordBudget(30), wordBudgetForDurationSec(30));
    assert.equal(spokenWordBudget(60), wordBudgetForDurationSec(60));
    assert.ok(spokenWordBudget(30) >= Math.round(30 * SPOKEN_WORDS_PER_SEC) - 1);
    assert.ok(spokenWordBudget(60) >= Math.round(60 * SPOKEN_WORDS_PER_SEC) - 1);
    assert.ok(spokenWordBudget(60) > spokenWordBudget(30));
  });

  it("stockSearchQueryFromPrompt returns English-biased query", () => {
    const q = stockSearchQueryFromPrompt({
      visualPrompt: "người đọc sách buổi sáng",
      topic: "đọc sách",
      language: "vi",
      sceneNumber: 1,
      role: "hook",
    });
    assert.match(q, /[a-z]/i);
    assert.ok(q.length >= 3);
  });

  it("enrichVisualPromptForStock adds no-text / bright when thin", () => {
    const e = enrichVisualPromptForStock("cảnh đẹp", { topic: "AI tools", sceneNumber: 2 });
    assert.match(e, /no text|bright|Stock/i);
  });

  it("isNonRetryableAgentError catches config/auth", () => {
    assert.equal(isNonRetryableAgentError(new Error("PIXABAY_API_KEY not configured")), true);
    assert.equal(isNonRetryableAgentError(new Error("timeout websocket")), false);
  });

  it("estimateSpokenSec scales with words", () => {
    const short = estimateSpokenSec("one two three four five");
    const long = estimateSpokenSec(Array(100).fill("word").join(" "));
    assert.ok(long > short);
  });

  it("estimateSpokenSec rejects NaN wordsPerSec", () => {
    const ok = estimateSpokenSec("one two three four five");
    const nanRate = estimateSpokenSec("one two three four five", Number.NaN);
    assert.equal(nanRate, ok);
    assert.ok(Number.isFinite(nanRate) && nanRate > 0);
  });

  it("raceWithTimeout rejects when slow", async () => {
    await assert.rejects(
      () =>
        raceWithTimeout(
          new Promise((r) => setTimeout(r, 200)),
          30,
          "SlowAgent"
        ),
      /timed out/
    );
  });
});
