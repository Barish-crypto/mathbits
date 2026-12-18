/**
 * Golden tests lát cắt 4: DesignPlan lái render/packaging thật.
 * Binary Search "1.000.000 số, chỉ 20 lần đoán" làm mẫu chuẩn A/B/C.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DesignPlan } from "./designPlan.js";
import {
  buildDesignPlanRenderBinding,
  designPlanExportOptions,
  resolveDesignPlanPackaging,
} from "./designPlanRender.js";
import { applyRepairActions } from "./qaReport.js";
import { matchExpectedTexts } from "./ocrEvidence.js";
import {
  buildCaptionCuesSrt,
  parseLoudnormAnalysis,
  resampleSceneDurationProfile,
  resolveExportSceneDurations,
} from "../m89/renderBindingHelpers.js";
import type { M87ComposedExperience } from "../m87/types.js";

function plan(format: DesignPlan["format"]): DesignPlan {
  const duration = 90; // mặc định 90s mọi format (Abigail 2026-12-15)
  const payoffAt = duration - 5;
  const isC = format === "C_explainer_voice";
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_golden",
    topicBriefRef: "job_golden",
    format,
    representation: "algorithm_board",
    rendererBinding: { engine: "binary_search", modelId: "binary_search", fallbackEngine: null },
    durationTargetSec: duration,
    hook: { text: "1.000.000 số. 20 lần đoán.", visual: "dải ô", claimId: "claim_core", promise: "20 lần đoán" },
    payoff: { text: "20 lần đoán. Hết.", claimId: "claim_core", atSec: payoffAt },
    loopOrCommentPrompt: "Số của bạn cần mấy lần đoán?",
    scenes: [
      {
        sceneIndex: 0, startSec: 0, endSec: 2, objective: "hook", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["1.000.000 số"] },
        narration: isC ? "Một triệu số, chỉ hai mươi lần đoán." : null,
        captionCues: isC ? [{ startSec: 0, endSec: 2, text: "Một triệu số, 20 lần đoán" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "hook", text: "1.000.000 số. 20 lần đoán.", startSec: 0, endSec: 2, safeZone: "top", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 1, startSec: 2, endSec: payoffAt, objective: "loại nửa", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["loại một nửa"] },
        narration: isC ? "Mỗi lần đoán loại bỏ một nửa còn lại." : null,
        captionCues: isC ? [{ startSec: 2, endSec: 6, text: "Mỗi lần đoán loại một nửa" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: [], musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 2, startSec: payoffAt, endSec: duration - 3, objective: "payoff", claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["2^20 > 1.000.000"] },
        narration: isC ? "Hai mũ hai mươi lớn hơn một triệu." : null,
        captionCues: isC ? [{ startSec: payoffAt, endSec: payoffAt + 2, text: "2^20 > 1.000.000" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "payoff", text: "20 lần đoán. Hết.", startSec: payoffAt, endSec: duration - 3, safeZone: "center", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 3, startSec: duration - 3, endSec: duration, objective: "comment", claimIds: [],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [], grammar: "algorithm", labels: ["20 lần đoán"] },
        narration: isC ? "Số của bạn cần mấy lần đoán?" : null,
        captionCues: isC ? [{ startSec: duration - 3, endSec: duration, text: "Số của bạn cần mấy lần?" }] : [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: format === "A_music_only" ? [] : [
          { role: "comment_prompt", text: "Số của bạn cần mấy lần đoán?", startSec: duration - 3, endSec: duration, safeZone: "bottom", claimId: null },
        ],
        musicCue: null, transition: "cut",
      },
    ],
    overlayCues: format === "A_music_only" ? [] : [
      { fromSec: 0, toSec: 2, text: "1.000.000 số. 20 lần đoán.", role: "hook" },
      { fromSec: payoffAt, toSec: duration - 3, text: "20 lần đoán. Hết.", role: "payoff" },
      { fromSec: duration - 3, toSec: duration, text: "Số của bạn cần mấy lần đoán?", role: "comment" },
    ],
    audio: {
      mode: isC ? "voice_and_music" : "music_only",
      voiceId: isC ? "vi-VN-HoaiMyNeural" : null,
      musicPolicy: "local_attributed",
      loudnessTargetLufs: -14,
    },
    cover: { title: "20 lần đoán", subtitle: null },
    captionPost: { text: "1.000.000 số, 20 lần đoán?", hashtags: ["#MathBits", "#STEM", "#BinarySearch"] },
    accuracyNotes: [],
    confidence: 0.9,
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

describe("designPlanRender golden (lát 4)", () => {
  it("format A/B/C lái duration, audio, overlay, narration/caption khác nhau thật", () => {
    const a = buildDesignPlanRenderBinding(plan("A_music_only"));
    const b = buildDesignPlanRenderBinding(plan("B_hook_board"));
    const c = buildDesignPlanRenderBinding(plan("C_explainer_voice"));
    assert.equal(a.durationTargetSec, 90);
    assert.equal(b.durationTargetSec, 90);
    assert.equal(c.durationTargetSec, 90);
    assert.equal(a.audioMode, "music_only");
    assert.equal(c.audioMode, "voice_and_music");
    assert.deepEqual(a.overlayCues, []);
    assert.deepEqual(b.overlayCues, [], "hook/payoff/comment chữ lớn giữa khung bị gỡ khi render");
    assert.equal(a.narrationText, null);
    assert.ok(c.narrationText?.includes("hai mươi lần đoán"));
    assert.ok(c.captionCues.length >= 4);
    assert.equal(a.experienceType, "guided_simulation");
    const optsC = designPlanExportOptions(c);
    assert.equal(optsC.narrationText, c.narrationText);
    assert.deepEqual(optsC.sceneDurationsSec, [2, 83, 2, 3]);
    const optsA = designPlanExportOptions(a);
    assert.equal(optsA.textOverlay, undefined);
    assert.equal(optsA.captionCues, undefined);
  });

  it("overlay tường minh của người dùng vẫn thắng plan", () => {
    const binding = buildDesignPlanRenderBinding(plan("B_hook_board"), {
      explicitTextOverlay: [{ fromSec: 0, toSec: 1, text: "Của tôi", role: "hook" }],
    });
    assert.equal(binding.overlayCues[0]?.text, "Của tôi");
  });

  it("scene duration profile resample giữ nhịp hook ngắn/body dài khi compose lệch số scene", () => {
    const resampled = resampleSceneDurationProfile([2, 17, 2, 3], 3);
    assert.equal(resampled.length, 3);
    assert.ok(resampled[1]! > resampled[0]!, JSON.stringify(resampled));
    const exp = {
      scenes: [{ durationSec: 6 }, { durationSec: 6 }, { durationSec: 6 }],
    } as unknown as M87ComposedExperience;
    const durations = resolveExportSceneDurations(exp, {
      targetDurationSec: 24,
      sceneDurationsSec: [2, 17, 2, 3],
    });
    assert.equal(durations.length, 3);
    assert.ok(Math.abs(durations.reduce((x, y) => x + y, 0) - 24) < 0.05, JSON.stringify(durations));
    assert.ok(durations[1]! > durations[0]! * 2, JSON.stringify(durations));
    // Không có profile: hành vi cũ nguyên vẹn (scale authored).
    const legacy = resolveExportSceneDurations(exp, { targetDurationSec: 24 });
    assert.deepEqual(legacy, [8, 8, 8]);
  });

  it("caption cues DesignPlan thành SRT đúng timeline", () => {
    const srt = buildCaptionCuesSrt([
      { startSec: 2, endSec: 6, text: "Mỗi lần đoán loại một nửa" },
      { startSec: 0, endSec: 2, text: "Một triệu số" },
    ]);
    assert.ok(srt.indexOf("Một triệu số") < srt.indexOf("Mỗi lần đoán"));
    assert.ok(srt.includes("00:00:02,000 --> 00:00:06,000"));
  });

  it("packaging: cover/captionPost của plan thắng legacy, plan hỏng thì fallback", () => {
    const fallback = {
      title: "Tiêu đề cũ dài",
      description: "mô tả cũ",
      hashtagLine: "#Cu",
      captionBody: "mô tả cũ\n#Cu",
    };
    const good = resolveDesignPlanPackaging(plan("B_hook_board"), fallback);
    assert.equal(good.source, "design_plan");
    assert.equal(good.title, "20 lần đoán");
    assert.ok(good.captionBody.includes("#BinarySearch"));
    const broken = plan("B_hook_board");
    broken.cover.title = "Tiêu đề này dài hơn năm từ chắc chắn";
    assert.equal(resolveDesignPlanPackaging(broken, fallback).source, "legacy");
    assert.equal(resolveDesignPlanPackaging(null, fallback).source, "legacy");
  });

  it("repair payoff dịch cue + biên scene thật, không chỉ đổi atSec", () => {
    const before = plan("B_hook_board");
    const { plan: repaired, applied } = applyRepairActions(before, [
      {
        actionId: "r1", jobId: "job_test", round: 1, issueId: "issue_payoff_late",
        kind: "scene_duration", target: "payoff.atSec",
        before: String(before.payoff.atSec), after: "15",
        appliedBy: "deterministic", applied: false, revalidated: false,
        resolved: false, scoreBefore: 80, scoreAfter: null,
        createdAt: new Date().toISOString(),
      },
    ], null);
    assert.equal(applied.length, 1);
    assert.equal(repaired.payoff.atSec, 15);
    const payoffCue = repaired.overlayCues.find((c) => c.role === "payoff");
    assert.equal(payoffCue?.fromSec, 15);
    const binding = buildDesignPlanRenderBinding(repaired);
    assert.ok(binding.sceneDurationsSec[1]! < buildDesignPlanRenderBinding(before).sceneDurationsSec[1]!);
  });

  it("loudnorm parser + OCR matcher không bịa bằng chứng", () => {
    const parsed = parseLoudnormAnalysis(
      'ffmpeg log\n{\n\t"input_i" : "-14.20",\n\t"input_tp" : "-1.50",\n\t"input_lra" : "5.10"\n}\n'
    );
    assert.deepEqual(parsed, { loudnessLufs: -14.2, truePeakDbtp: -1.5, loudnessRangeLu: 5.1 });
    assert.equal(parseLoudnormAnalysis("no json here"), null);
    const matched = matchExpectedTexts(
      ["20 lần đoán. Hết.", "Không có trên hình này"],
      "20 lan doan het"
    );
    assert.deepEqual(matched.found, ["20 lần đoán. Hết."]);
    assert.equal(matched.missing.length, 1);
  });
});
