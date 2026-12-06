import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  XFADE_DURATION_SEC,
  allocateSceneDurations,
  buildSceneImagePrompt,
  clampTargetDurationSec,
  compensateSceneDurationsForXfade,
  countXfadeTransitions,
  sceneRoleForIndex,
  wrapCaption,
} from "./sceneTiming.js";

describe("sceneTiming", () => {
  it("assigns hook / visual / cta roles", () => {
    assert.equal(sceneRoleForIndex(0, 3), "hook");
    assert.equal(sceneRoleForIndex(1, 3), "visual");
    assert.equal(sceneRoleForIndex(2, 3), "cta");
    assert.equal(sceneRoleForIndex(Number.NaN, Number.NaN), "hook");
  });

  it("clamps target duration into 15–120s (M15.4; legacy max was 30)", () => {
    assert.equal(clampTargetDurationSec(8), 15);
    assert.equal(clampTargetDurationSec(22), 22);
    assert.equal(clampTargetDurationSec(40), 40);
    assert.equal(clampTargetDurationSec(60), 60);
    assert.equal(clampTargetDurationSec(120), 120);
    assert.equal(clampTargetDurationSec(200), 120);
    assert.equal(clampTargetDurationSec(0), 15);
    // Explicit legacy window still works when caller passes maxSec=30
    assert.equal(clampTargetDurationSec(40, 15, 30), 30);
    assert.equal(clampTargetDurationSec(40, Number.NaN, Number.NaN), 40);
  });

  it("allocates scene durations summing to TTS target", () => {
    const texts = [
      "Hook ngắn gây chú ý ngay lập tức!",
      "Hai mẹo cụ thể để làm đúng từ ngày đầu.",
      "Follow để xem phần tiếp theo nhé!",
    ];
    const durs = allocateSceneDurations(texts, 20, 3);
    assert.equal(durs.length, 3);
    const sum = durs.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 20) < 0.05, `sum=${sum}`);
    for (const d of durs) assert.ok(d >= 3 - 0.01, `scene too short: ${d}`);
  });

  it("allocateSceneDurations / clamp reject NaN totals", () => {
    assert.equal(clampTargetDurationSec(Number.NaN), 15);
    const durs = allocateSceneDurations(["a", "bb", "ccc"], Number.NaN, 2.5);
    assert.equal(durs.length, 3);
    for (const d of durs) {
      assert.ok(Number.isFinite(d) && d >= 2.5 - 0.01, `non-finite or short: ${d}`);
    }
    const sum = durs.reduce((a, b) => a + b, 0);
    assert.ok(Number.isFinite(sum) && sum >= 7.4, `sum=${sum}`);
  });

  it("compensateSceneDurationsForXfade skips NaN scene durations", () => {
    const out = compensateSceneDurationsForXfade(
      [10, Number.NaN, 9],
      ["none", "fade", "fade"],
      Number.NaN
    );
    assert.deepEqual(out, [10, 0, 9]);
    const ok = compensateSceneDurationsForXfade([10, 10, 9], ["none", "fade", "fade"]);
    assert.ok(Number.isFinite(ok[2]!) && ok[2]! > 9);
  });

  it("compensates xfade overlap so post-fade length ≈ planned voice", () => {
    const planned = [10, 10, 9.3]; // 29.3 like flake job
    const transitions = ["none", "fade", "fade"];
    assert.equal(countXfadeTransitions(transitions), 2);
    const compensated = compensateSceneDurationsForXfade(planned, transitions);
    const sumComp = compensated.reduce((a, b) => a + b, 0);
    const afterXfade = sumComp - 2 * XFADE_DURATION_SEC;
    assert.ok(Math.abs(afterXfade - 29.3) < 0.02, `afterXfade=${afterXfade}`);
    // Without compensation, 2×0.28 would drop ffprobe ~0.56 below voice → ±1s flake
    assert.ok(compensated[2] > planned[2]);
  });

  it("prefers storyboard visualPrompt when provided", () => {
    const p = buildSceneImagePrompt({
      topic: "ngủ ngon",
      sceneText: "ignored",
      role: "hook",
      visualPrompt: "cozy bedroom lamp warm light person journaling before sleep",
    });
    assert.match(p, /cozy bedroom/);
    assert.match(p, /no black screen/i);
  });

  it("builds bright non-black image prompts with role", () => {
    const p = buildSceneImagePrompt({
      topic: "tiết kiệm tiền",
      sceneText: "Bắt đầu từ hôm nay",
      role: "hook",
      styleHint: "finance tips vertical",
      language: "vi",
    });
    assert.match(p, /hook/i);
    assert.match(p, /no black screen/i);
    assert.match(p, /tiết kiệm tiền/);
  });

  it("wraps captions to at most two lines", () => {
    const wrapped = wrapCaption(
      "Đây là một câu caption khá dài để kiểm tra việc xuống dòng trên màn hình dọc TikTok",
      36
    );
    assert.ok(wrapped.includes("\n") || wrapped.length <= 72);
    assert.ok(wrapped.split("\n").length <= 2);
  });
});
