import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildQaReport,
  planRepairActions,
  applyRepairActions,
  runQaRepairLoop,
  type BuildQaReportInput,
} from "./qaReport.js";
import { buildSceneVisualEvents, type DesignPlan } from "./designPlan.js";
import type { TopicBrief } from "./topicBrief.js";

function brief(): TopicBrief {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "job_golden",
    rawTopic: "Binary Search",
    normalizedTopic: "binary search",
    language: "vi",
    intent: "number_story",
    domain: "computer_science",
    subdomain: "algorithms",
    audience: { level: "student", assumedKnowledge: [] },
    learningObjective: "Hiểu vì sao 20 lần đoán đủ cho 1.000.000 số",
    coreIdea: "Mỗi lần đoán loại một nửa, 2^20 > 1.000.000",
    claims: [
      {
        claimId: "claim_core",
        text: "20 lần đoán đủ cho 1.000.000 số vì 2^20 > 1.000.000",
        kind: "quantity",
        verifiability: "executable",
        evidenceRef: "engine:binary_search",
        confidence: 0.99,
        mustShowOnScreen: true,
      },
    ],
    misconceptions: [],
    excludedConcepts: [],
    ambiguities: [],
    representationCandidates: [
      { kind: "algorithm_board", feasibility: 0.95, reason: "engine sẵn có" },
    ],
    coverage: { mode: "curated", confidence: 0.95, downgrade: "none", downgradeReason: null },
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

function plan(hookText = "1.000.000 số. 20 lần đoán."): DesignPlan {
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_golden",
    topicBriefRef: "job_golden",
    format: "B_hook_board",
    representation: "algorithm_board",
    rendererBinding: { engine: "binary_search", modelId: null, fallbackEngine: null },
    durationTargetSec: 24,
    hook: { text: hookText, visual: "dải ô", claimId: "claim_core", promise: "20 lần đoán" },
    payoff: { text: "20 lần đoán. Hết.", claimId: "claim_core", atSec: 19 },
    loopOrCommentPrompt: "Số của bạn cần mấy lần đoán?",
    scenes: [
      {
        sceneIndex: 0, startSec: 0, endSec: 12, objective: "loại nửa",
        claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: [hookText], grammar: "algorithm", labels: ["1.000.000 số"], layoutMode: "mechanism_full", mechanism: { primitive: "algorithm_board", claimId: "claim_core", elements: ["1.000.000 số", "loại một nửa"], process: "mỗi lần đoán loại một nửa khoảng tìm kiếm" }, textAnchors: [{ text: "1.000.000 số", element: "1.000.000 số", mechanism: "mỗi lần đoán loại một nửa", claimId: "claim_core" }], events: buildSceneVisualEvents({ spanSec: 12, grammar: "algorithm", labels: ["1.000.000 số", "loại một nửa"] }) },
        narration: null,
        captionCues: [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: [
          { role: "hook", text: hookText, startSec: 0, endSec: 2, safeZone: "top", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
      {
        sceneIndex: 1, startSec: 12, endSec: 24, objective: "payoff",
        claimIds: ["claim_core"],
        visual: { kind: "algorithm_board", description: "board", onScreenText: ["20 lần đoán. Hết."], grammar: "algorithm", labels: ["20 lần đoán"], layoutMode: "zoom_callout", mechanism: { primitive: "algorithm_board", claimId: "claim_core", elements: ["20 lần đoán"], process: "2^20 phủ hết 1.000.000 số" }, textAnchors: [{ text: "20 lần đoán", element: "20 lần đoán", mechanism: "2^20 phủ hết 1.000.000 số", claimId: "claim_core" }], events: buildSceneVisualEvents({ spanSec: 12, grammar: "algorithm", labels: ["20 lần đoán", "2^20 > 1.000.000"] }) },
        narration: null,
        captionCues: [],
        eyePath: { focalZone: "upper_left", focalPoint: { x: 0.3, y: 0.3 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "Mắt bám sweep" },
        overlayTexts: [
          { role: "payoff", text: "20 lần đoán. Hết.", startSec: 19, endSec: 24, safeZone: "center", claimId: "claim_core" },
        ],
        musicCue: null, transition: "cut",
      },
    ],
    // Không hook/payoff chữ lớn giữa khung: overlay chỉ nhãn ngắn.
    overlayCues: [
      { fromSec: 6, toSec: 9, text: "Mỗi lần loại một nửa", role: "label" },
    ],
    audio: { mode: "music_only", voiceId: null, musicPolicy: "local_attributed", loudnessTargetLufs: -14 },
    cover: { title: "20 lần đoán", subtitle: null },
    captionPost: { text: "1.000.000 số, 20 lần đoán?", hashtags: ["#MathBits", "#STEM", "#BinarySearch"] },
    accuracyNotes: [],
    confidence: 0.9,
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

function goodInput(overrides: Partial<BuildQaReportInput> = {}): BuildQaReportInput {
  return {
    jobId: "job_golden",
    round: 0,
    mp4Sha256: "abc123",
    topicBrief: brief(),
    designPlan: plan(),
    designPlanValidation: { valid: true, gate: "proceed", errors: [], warnings: [] },
    m88QualityReport: {
      weightedScore: 92,
      overallEvidenceCoverage: 0.95,
      criticalIssues: [],
      warnings: [],
      categoryScores: [
        { category: "semantic_correctness", score: 95 },
        { category: "scientific_and_algorithm_correctness", score: 96 },
      ],
      releaseGate: { decision: "APPROVED" },
    },
    unifiedVerification: {
      status: "PASS",
      shouldAutoPublishToTikTok: true,
      highCount: 0, mediumCount: 0, lowCount: 0,
      layersRun: ["scientific_fact_check", "subtitle_localization", "visual_frame_qa"],
      issues: [],
      summary: "ok",
      checkedAt: new Date().toISOString(),
    },
    visualFrameQa: {
      status: "PASSED",
      openingLuma: 80, openingNotBlack: true,
      avgSceneDelta: 12, scenesVisuallyDistinct: true,
      motionDelta: 3, motionDetected: true,
      sampledTimestampsSec: [0, 1, 2, 6, 18],
      layoutQa: { truncatedCount: 0, truncatedSamples: [] },
      warnings: [],
      checkedAt: new Date().toISOString(),
    },
    grokVisionQa: null,
    p1FrameVerification: {
      schemaVersion: "p1.verification.v1",
      mode: "light", sceneCount: 2,
      passedFields: 8, failedFields: 0, unavailableFields: 0, notApplicableFields: 0,
      overallStatus: "PASS", scenes: [], generatedAt: new Date().toISOString(),
    },
    scorecard: {
      score: 95,
      dimensions: [{ id: "technical", status: "PASS", score: 100, detail: "1080x1920" }],
      blockers: [],
    },
    audio: {
      actualAudioMode: "music_only", voiceUsed: false, musicAvailable: true,
      fallbackReason: null, loudnormApplied: true, loudnessLufs: -14.2, truePeakDbtp: -1.5,
    },
    subtitleTiming: null,
    safeZoneCompliant: true,
    packaging: {
      coverPresent: true, captionPresent: true, hashtagsCount: 3,
      musicAttributionPresent: true, commentPromptPresent: true,
    },
    durationSec: 24,
    targetDurationSec: 24,
    ...overrides,
  };
}

describe("qaReport golden", () => {
  it("pass: đủ bằng chứng tốt thì publishable ≥85", () => {
    const report = buildQaReport(goodInput());
    assert.equal(report.schemaVersion, "qa-report.v1");
    assert.ok(report.overallScore >= 85, `score=${report.overallScore}`);
    assert.equal(report.decision, "publishable");
    assert.ok(report.evidenceCoverage >= 0.85);
    assert.equal(report.dimensions.length, 6);
    assert.equal(report.dimensions.reduce((s, d) => s + d.maxScore, 0), 100);
  });

  it("UNAVAILABLE bằng chứng bắt buộc thì không publishable và bị trần 84", () => {
    const report = buildQaReport(goodInput({ visualFrameQa: null, m88QualityReport: null }));
    assert.ok(report.overallScore <= 84, `score=${report.overallScore}`);
    assert.notEqual(report.decision, "publishable");
    assert.ok(report.scoreCapReason?.includes("Thiếu bằng chứng bắt buộc"));
    const unavailable = report.dimensions.flatMap((d) => d.checks)
      .filter((c) => c.status === "UNAVAILABLE");
    assert.ok(unavailable.length > 0);
  });

  it("fail không sửa được: claim cốt lõi unverifiable", () => {
    const b = brief();
    b.claims[0].verifiability = "unverifiable";
    b.claims[0].evidenceRef = null;
    const report = buildQaReport(goodInput({ topicBrief: b }));
    assert.equal(report.decision, "fail");
    assert.ok(report.issues.some((i) => i.code === "CORE_CLAIM_UNVERIFIABLE" && !i.autoRepairable));
  });

  it("fail sửa được: hook quá dài → planner rút ngắn giữ số liệu → pass", async () => {
    const longHook = "Đoán một số trong một triệu số chỉ cần đúng hai mươi lần đoán thôi bạn ơi";
    const badPlan = plan(longHook);
    const initial = buildQaReport(goodInput({ designPlan: badPlan }));
    assert.equal(initial.decision, "repair");
    assert.ok(initial.issues.some((i) => i.autoRepairable));

    const planned = planRepairActions(initial, badPlan, brief());
    assert.ok(planned.actions.length > 0);
    const { plan: repaired, applied } = applyRepairActions(badPlan, planned.actions, brief());
    assert.ok(applied.length > 0);
    assert.ok(repaired.hook.text.split(" ").length <= 9);

    const loop = await runQaRepairLoop({
      initialPlan: badPlan,
      initialReport: initial,
      brief: brief(),
      evaluate: async (p, round) => buildQaReport(goodInput({ designPlan: p, round })),
    });
    assert.equal(loop.stoppedReason, "publishable");
    assert.ok(loop.finalReport.overallScore >= 85);
    assert.ok(loop.actions.every((a) => a.revalidated));
  });

  it("khoá claim: rút ngắn làm mất số liệu của claim đã kiểm chứng thì bị bỏ qua", () => {
    const numericHook = "Một triệu số 1000000 cần 20 lần đoán thật sự không thể tin nổi đâu bạn";
    const p = plan(numericHook);
    const report = buildQaReport(goodInput({ designPlan: p }));
    const planned = planRepairActions(report, p, brief());
    const hookActions = planned.actions.filter((a) => a.kind === "hook_rewrite" || a.kind === "overlay_text");
    for (const a of hookActions) {
      assert.ok(a.after.includes("1000000") && a.after.includes("20"),
        `action làm mất số liệu: ${a.after}`);
    }
  });

  it("vòng lặp dừng đúng giới hạn 3 vòng và giữ best-so-far khi không cải thiện", async () => {
    const longHook = "Đoán một số trong một triệu số chỉ cần đúng hai mươi lần đoán thôi bạn ơi";
    const badPlan = plan(longHook);
    const initial = buildQaReport(goodInput({ designPlan: badPlan }));
    let evaluations = 0;
    const loop = await runQaRepairLoop({
      initialPlan: badPlan,
      initialReport: initial,
      brief: brief(),
      maxRounds: 99,
      evaluate: async (p, round) => {
        evaluations += 1;
        // Giả lập re-render không cải thiện: luôn trả report ban đầu (round mới).
        return { ...initial, round };
      },
    });
    assert.ok(evaluations <= 3, `evaluations=${evaluations}`);
    assert.ok(loop.roundsUsed <= 3);
    assert.equal(loop.bestScore, initial.overallScore);
    assert.equal(loop.finalReport.overallScore, initial.overallScore);
  });

  it("caption timing hỏng là lỗi sửa được và apply clamp được", () => {
    const p = plan();
    p.format = "C_explainer_voice";
    p.scenes[0].captionCues = [
      { startSec: 0, endSec: 30, text: "Câu một" },
      { startSec: 2, endSec: 3, text: "" },
      { startSec: 5, endSec: 4, text: "Câu ngược" },
    ];
    const report = buildQaReport(goodInput({
      designPlan: p,
      subtitleTiming: {
        cueCount: 3, malformedCues: 1, emptyCues: 1, lastCueEndSec: 30,
        expectedDurationSec: 24, actualDurationSec: 24, cuesPastDuration: true, maxCueEndSec: 30,
      },
    }));
    const issue = report.issues.find((i) => i.code === "CAPTION_TIMING_INVALID");
    assert.ok(issue?.autoRepairable);
    const planned = planRepairActions(report, p, brief());
    const { plan: repaired, applied } = applyRepairActions(p, planned.actions, brief());
    assert.ok(applied.some((a) => a.kind === "caption_timing"));
    for (const scene of repaired.scenes) {
      for (const cue of scene.captionCues) {
        assert.ok(cue.endSec <= 24 && cue.endSec > cue.startSec && cue.text.trim().length > 0);
      }
    }
  });

  it("lát 4: Format C thiếu thoại thật thì FAIL trung thực, không fake success", () => {
    const p = plan();
    p.format = "C_explainer_voice";
    p.audio = { mode: "voice_and_music", voiceId: "vi-VN-HoaiMyNeural", musicPolicy: "local_attributed", loudnessTargetLufs: -14 };
    const report = buildQaReport(goodInput({
      designPlan: p,
      audio: {
        actualAudioMode: "music_only", voiceUsed: false, musicAvailable: true,
        fallbackReason: "TTS_UNAVAILABLE", loudnormApplied: true,
        loudnessLufs: -14.1, truePeakDbtp: -1.5,
      },
    }));
    assert.ok(report.issues.some((i) => i.code === "FORMAT_C_VOICE_MISSING"));
    assert.notEqual(report.decision, "publishable");
  });

  it("lát 4: loudness đo sau render ngoài -14±1 thì issue sửa được bằng audio_mix", () => {
    const report = buildQaReport(goodInput({
      audio: {
        actualAudioMode: "music_only", voiceUsed: false, musicAvailable: true,
        fallbackReason: null, loudnormApplied: true,
        loudnessLufs: -20.5, truePeakDbtp: -3,
      },
    }));
    const issue = report.issues.find((i) => i.code === "LOUDNESS_OFF_TARGET");
    assert.ok(issue?.autoRepairable, JSON.stringify(report.issues));
    const planned = planRepairActions(report, plan(), brief());
    const mix = planned.actions.find((a) => a.kind === "audio_mix");
    assert.ok(mix);
    // Repair phải bù delta đo được (clamp -11), không đặt lại -14 no-op.
    assert.equal(mix!.after, "-11");
    const { plan: repaired, applied } = applyRepairActions(plan(), planned.actions, brief());
    assert.ok(applied.some((a) => a.kind === "audio_mix"));
    assert.equal(repaired.audio.loudnessTargetLufs, -11);
  });

  it("lát 4: OCR unavailable là bằng chứng thiếu, không mặc định PASS", () => {
    const report = buildQaReport(goodInput({
      ocr: {
        status: "UNAVAILABLE", tool: null, framesChecked: 0,
        expectedTexts: ["20 lần đoán"], foundTexts: [],
        detail: "tesseract không có trên máy này", checkedAt: new Date().toISOString(),
      },
    }));
    const text = report.dimensions.find((d) => d.id === "text");
    assert.ok(text?.checks.some((c) => c.checkId === "ocr_on_screen_text" && c.status === "UNAVAILABLE"));
    assert.ok(report.layersUnavailable.some((u) => u.layer === "ocr"));
  });
});
