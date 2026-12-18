/**
 * Golden tests lát cắt 6: DesignPlan storyboard lái compose thật —
 * scene count/timing/representation từ plan, hết SCENE_COUNT_MISMATCH
 * trong đường plan hợp lệ.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyStoryboardDirective, type StoryboardDirective } from "./storyboardAdapter.js";
import type { M87ComposedExperience, M87ComposedScene } from "./types.js";

function scene(i: number): M87ComposedScene {
  return {
    sceneId: `exp-sc-${i + 1}`,
    order: i + 1,
    title: `Scene ${i + 1}`,
    purpose: "template",
    learningObjectiveId: "obj_1",
    conceptsCovered: [`concept_${i + 1}`],
    executionPolicy: "fixed_duration",
    durationSec: 6,
    layout: "fullscreen_visualization",
    visualComposition: {
      renderMode: "2d",
      visualizationType: "template_viz",
      primaryVisualElement: "board",
      linkedToRealModel: false,
      spatial3DSummary: { mode: "2d", rationale: "test", webglFallbackMode: "2d" },
    },
    modelBinding: null,
    narrationSegments: [
      {
        segmentId: `exp-sc-${i + 1}-nar-1`,
        sceneId: `exp-sc-${i + 1}`,
        order: 1,
        text: `Lời dẫn scene ${i + 1} kết thúc tại đây.`,
        startSec: 0,
        endSec: 6,
        voiceProfile: "default",
        audioStatus: "fallback_text_only",
        providerName: "text_only",
        audioFilePath: null,
      },
    ],
    subtitleCues: [],
    interactionPoints: [],
    entryCondition: "experience_start",
    exitCondition: "elapsed:6s",
    transitionIn: "cut",
    transitionOut: "crossfade",
  } as M87ComposedScene;
}

function experience(sceneCount: number): M87ComposedExperience {
  const scenes = Array.from({ length: sceneCount }, (_, i) => scene(i));
  return {
    schemaVersion: "m8.7.v1",
    experienceId: "exp_test",
    title: "Binary Search",
    description: "test",
    topic: "Binary Search",
    domain: "algorithms",
    audienceLevel: "intermediate",
    templateId: "algorithm_explanation",
    semanticContext: {} as M87ComposedExperience["semanticContext"],
    learningObjectives: [
      {
        objectiveId: "obj_1",
        statement: "Hiểu binary search",
        targetConcepts: scenes.map((s) => s.conceptsCovered[0]!),
        masteryClaimAllowed: false,
        assessmentHint: "Kiểm tra bằng câu hỏi dự đoán số lần đoán tối đa",
      },
    ],
    scenes,
    timeline: {
      playbackState: "IDLE",
      currentSceneIndex: 0,
      currentSceneId: scenes[0]!.sceneId,
      currentTimeSec: 0,
      totalEstimatedDurationSec: sceneCount * 6,
      playbackSpeed: 1,
      waitingForUserInteraction: false,
      sceneTimeRanges: scenes.map((s, i) => ({
        sceneId: s.sceneId,
        sceneIndex: i,
        startSec: i * 6,
        endSec: (i + 1) * 6,
        executionPolicy: s.executionPolicy,
      })),
      lastSyncedAt: new Date().toISOString(),
    },
    audioTracks: [],
    controllerSessions: {},
    activeControllerSessionId: null,
    parameterBindings: [],
    orchestrationSkillsUsed: [],
    failures: [],
    validation: {} as M87ComposedExperience["validation"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as M87ComposedExperience;
}

const directive: StoryboardDirective = {
  representation: "algorithm_board",
  format: "B_hook_board",
  scenes: [
    { sceneIndex: 0, startSec: 0, endSec: 2, objective: "Hook 1.000.000 số", claimIds: ["claim_1"], onScreenText: ["1.000.000 số"], narration: null },
    { sceneIndex: 1, startSec: 2, endSec: 17, objective: "Loại một nửa mỗi lần đoán", claimIds: ["claim_1"], onScreenText: [], narration: null },
    { sceneIndex: 2, startSec: 17, endSec: 21, objective: "Payoff 20 lần đoán", claimIds: ["claim_1"], onScreenText: ["20 lần đoán"], narration: null },
    { sceneIndex: 3, startSec: 21, endSec: 24, objective: "Comment prompt", claimIds: [], onScreenText: [], narration: null },
  ],
};

describe("storyboard adapter (DesignPlan lái compose)", () => {
  it("plan 4 scene gộp compose 6 scene: count/timing/representation theo plan", () => {
    const { experience: adapted, applied } = applyStoryboardDirective(experience(6), directive);
    assert.equal(applied, true);
    assert.equal(adapted.scenes.length, 4);
    assert.deepEqual(adapted.scenes.map((s) => s.durationSec), [2, 15, 4, 3]);
    assert.equal(adapted.timeline.totalEstimatedDurationSec, 24);
    assert.equal(adapted.timeline.sceneTimeRanges.length, 4);
    assert.ok(adapted.scenes.every((s) => s.visualComposition.visualizationType === "algorithm_board"));
    assert.equal(adapted.scenes[0]!.visualComposition.primaryVisualElement, "1.000.000 số");
    // Concept của scene bị gộp không mất.
    const concepts = adapted.scenes.flatMap((s) => s.conceptsCovered);
    assert.equal(new Set(concepts).size, 6);
    // Subtitle cue không vượt duration scene mới.
    for (const s of adapted.scenes) {
      for (const cue of s.subtitleCues) assert.ok(cue.endSec <= s.durationSec + 0.01);
    }
  });

  it("plan 4 scene tách compose 2 scene: sceneId duy nhất, timing theo plan", () => {
    const { experience: adapted, applied } = applyStoryboardDirective(experience(2), directive);
    assert.equal(applied, true);
    assert.equal(adapted.scenes.length, 4);
    assert.equal(new Set(adapted.scenes.map((s) => s.sceneId)).size, 4);
    assert.deepEqual(adapted.scenes.map((s) => s.durationSec), [2, 15, 4, 3]);
  });


  it("music-only: caption từ onScreenText của plan, không kế thừa narration template tiếng Anh; hook nguyên văn cảnh đầu", () => {
    const exp = experience(4);
    for (const s of exp.scenes) {
      s.narrationSegments[0]!.text =
        "Welcome to the interactive lesson. We connect the core concepts back to real-world systems.";
    }
    const { experience: adapted, applied } = applyStoryboardDirective(exp, {
      ...directive,
      hookText: "Xếp số mà không so sánh?",
      scenes: directive.scenes.map((s, i) =>
        i === 1 ? { ...s, onScreenText: ["Đếm: 1→2 · 2→1 · 3→1"] } : s
      ),
    });
    assert.equal(applied, true);
    assert.equal(adapted.scenes[0]!.title, "Xếp số mà không so sánh?");
    assert.equal(adapted.scenes[0]!.visualComposition.primaryVisualElement, "Xếp số mà không so sánh?");
    for (const s of adapted.scenes) {
      assert.ok(s.narrationSegments.every((n) => !/Welcome|We connect|real-world/i.test(n.text)),
        "segment text-only phải là chữ plan, không phải template");
      const caption = s.subtitleCues.map((c) => c.text).join(" ");
      assert.ok(!/Welcome|We connect|real-world/i.test(caption), `caption lọt template: ${caption}`);
    }
    assert.match(adapted.scenes[1]!.subtitleCues.map((c) => c.text).join(" "), /Đếm: 1→2/);
  });

  it("directive hỏng/thiếu: giữ nguyên compose, applied=false trung thực", () => {
    const exp = experience(3);
    assert.equal(applyStoryboardDirective(exp, null).applied, false);
    const bad = applyStoryboardDirective(exp, {
      representation: "diagram",
      scenes: [{ sceneIndex: 0, startSec: 5, endSec: 5, objective: "x", claimIds: [], onScreenText: [], narration: null }],
    });
    assert.equal(bad.applied, false);
    assert.equal(bad.experience.scenes.length, 3);
  });
});
