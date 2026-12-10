import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

/**
 * REGRESSION m811_job_1796942888134_e6efcb (experience.mp4, Neural Attention Transformer).
 *
 * Reviewed defects:
 *  1. Hook promised a pronoun-resolution example the visuals never show ("ChatGPT ... đại từ").
 *  2. Transformer scenes showed NN training chips ("KỶ HUẤN LUYỆN 0→24", "TỔNG TRỌNG SỐ z1")
 *     because the Transformer scene was bound to the feed-forward NN simulation outputs.
 *  3. Scripts were ~27–33 words per 6 s scene (≈4.5–5.5 words/s), too fast for subtitles.
 *  4. Overclaims ("bước nhảy vọt", "Song song 100%") without evidence on screen.
 */
describe("REGRESSION m811_job_1796942888134_e6efcb: Transformer scene clarity", () => {
  const MAX_WORDS_PER_SECOND = 3.5;
  const SCENE_DURATION_SEC = 6;
  const TRANSFORMER_KEYS = ["tf_qkv_tokens", "tf_scaled_attention", "tf_multihead_llm"] as const;

  const mockExperience = {
    topic: "Neural Attention Transformer",
    title: "Neural Attention Transformer",
    domain: "ai",
  } as any;

  async function localizeKey(key: string, index: number) {
    const { localizeSceneContent } = await import("./videoLocalization.js");
    const scene = {
      sceneId: `test-sc-${index + 1}-${key}`,
      title: `Step ${index + 1}`,
      purpose: "Generic purpose",
      durationSec: SCENE_DURATION_SEC,
      conceptsCovered: [],
      subtitleCues: [],
    } as any;
    return localizeSceneContent(scene, mockExperience, index, "vi");
  }

  it("subtitles stay at or below 3.5 words/second for every Transformer scene", async () => {
    for (let i = 0; i < TRANSFORMER_KEYS.length; i++) {
      const key = TRANSFORMER_KEYS[i]!;
      const localized = await localizeKey(key, i);
      const text = localized.subtitleCues.map((c) => c.text).join(" ");
      const words = text.split(/\s+/).filter(Boolean).length;
      const rate = words / SCENE_DURATION_SEC;
      assert.ok(
        rate <= MAX_WORDS_PER_SECOND,
        `${key} is ${words} words in ${SCENE_DURATION_SEC}s (${rate.toFixed(2)} w/s) — too fast: "${text}"`
      );
    }
  });

  it("hook no longer claims a pronoun example the Transformer visual does not show", async () => {
    const first = await localizeKey("tf_qkv_tokens", 0);
    const text = `${first.title} ${first.subtitleCues.map((c) => c.text).join(" ")}`;
    assert.doesNotMatch(text, /ChatGPT|đại từ/i);
    assert.match(text, /Query/);
    assert.match(text, /Key/);
    assert.match(text, /Value/);
  });

  it("multi-head scene no longer claims a 'bước nhảy vọt' overclaim", async () => {
    const last = await localizeKey("tf_multihead_llm", 2);
    const text = last.subtitleCues.map((c) => c.text).join(" ");
    assert.doesNotMatch(text, /bước nhảy vọt/i);
    assert.match(text, /song song/i);
  });

  it("Transformer stat chips never come from the NN simulation outputs", async () => {
    const { shouldUseSimulationStatPills } = await import("./viralMotionBridge.js");
    // NN training outputs (epoch / z10 / a10) must not reach a Transformer scene.
    assert.equal(shouldUseSimulationStatPills("transformer", 3), false);
    // Other modes keep their simulation-driven chips.
    assert.equal(shouldUseSimulationStatPills("ai", 3), true);
    assert.equal(shouldUseSimulationStatPills("crypto" as any, 2), true);
    // Too few simulation outputs still falls back to curated chips.
    assert.equal(shouldUseSimulationStatPills("ai", 1), false);
  });

  it("renderer no longer prints the unsupported 'Song song 100%' metric", () => {
    const pySource = fs.readFileSync(path.join(process.cwd(), "src", "m89", "viralMotionRenderer.py"), "utf8");
    assert.doesNotMatch(pySource, /Song song 100%/);
  });
});
