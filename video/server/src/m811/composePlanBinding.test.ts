/**
 * Regression: sửa lớp compose sau bản thử A02/A05 — hook nguyên văn,
 * board đúng số của plan phải đi trọn chuỗi DesignPlan → binding →
 * storyboard/export options → viral bridge, không rơi ở adapter.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DesignPlan } from "./designPlan.js";
import { buildDesignPlanRenderBinding, designPlanExportOptions } from "./designPlanRender.js";
import { resolvePlanHookLines } from "../m89/viralMotionBridge.js";

function plan(): DesignPlan {
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_compose_fix",
    format: "B_hook_board",
    representation: "algorithm_board",
    rendererBinding: { engine: "diagram_renderer", modelId: "diagram", fallbackEngine: null },
    durationTargetSec: 22,
    hook: { text: "Xếp số mà không so sánh?", visual: "board", claimId: "claim_1", promise: "đếm rồi đổ ra" },
    payoff: { text: "1, 1, 2, 3, 4, 4, 5", claimId: "claim_2", atSec: 15 },
    scenes: [
      {
        sceneIndex: 0, startSec: 0, endSec: 2, objective: "Dãy chưa xếp", claimIds: ["claim_1"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: ["3 · 1 · 4 · 1 · 5 · 2 · 4"], grammar: "algorithm", labels: ["Dãy chưa xếp"] },
        narration: null, captionCues: [], overlayTexts: [], musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 1, startSec: 2, endSec: 22, objective: "Bảng đếm", claimIds: ["claim_2"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: ["Bảng đếm: 2 · 1 · 1 · 2 · 1"], grammar: "structure", labels: ["Năm ô đếm"] },
        narration: null, captionCues: [], overlayTexts: [], musicCue: null, transition: "cut",
      },
    ],
    overlayCues: [],
    audio: { mode: "music_only", loudnessTargetLufs: -14 },
    cover: { title: "Xếp số không so sánh", subtitle: "Counting Sort" },
    captionPost: { text: "Đếm rồi đổ ra.", hashtags: ["#MathBits", "#CountingSort", "#ThuatToan"] },
  } as unknown as DesignPlan;
}

describe("compose plan binding (hook/board đúng plan)", () => {
  it("binding + storyboard + export options mang hook và onScreenText nguyên vẹn", () => {
    const binding = buildDesignPlanRenderBinding(plan());
    assert.equal(binding.hookText, "Xếp số mà không so sánh?");
    assert.deepEqual(binding.visualOnScreenText, [
      ["3 · 1 · 4 · 1 · 5 · 2 · 4"],
      ["Bảng đếm: 2 · 1 · 1 · 2 · 1"],
    ]);
    assert.equal(binding.storyboard.hookText, "Xếp số mà không so sánh?");
    assert.deepEqual(binding.storyboard.scenes[0]!.onScreenText, ["3 · 1 · 4 · 1 · 5 · 2 · 4"]);
    assert.deepEqual(binding.storyboard.scenes[0]!.labels, ["Dãy chưa xếp"]);
    const opts = designPlanExportOptions(binding);
    assert.equal(opts.hookText, "Xếp số mà không so sánh?");
    assert.deepEqual(opts.visualOnScreenText?.[1], ["Bảng đếm: 2 · 1 · 1 · 2 · 1"]);
  });

  it("hook plan thắng hook suy từ topic; không có hook plan thì giữ hành vi cũ", () => {
    assert.deepEqual(
      resolvePlanHookLines("78² trong 5 giây?", "Bình phương số hai chữ số", "Bình phương", "vi"),
      ["78² trong 5 giây?"]
    );
    const fallback = resolvePlanHookLines(undefined, "Binary Search", "Binary Search", "vi");
    assert.ok(fallback.length >= 1 && fallback.join(" ").length > 0);
  });
});
