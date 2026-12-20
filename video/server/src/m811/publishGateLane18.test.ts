import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildQaReport, type BuildQaReportInput } from "./qaReport.js";

/**
 * Làn 18 — cổng publishable TikTok.
 * Fixture mô phỏng job ISS thật (m811_job_1797638342061_0cfe0f):
 * QA cũ chấm 95 publishable cho video 90s music-only xoay vòng 4 claim,
 * nhãn template/mảnh, caption vai/placeholder, payoff 80s, cover cụt,
 * caption thừa "1.". Cổng mới phải chặn và trần điểm 84.
 */
function issLikePlan(): any {
  const objectives = [
    "Không trọng lực trên ISS",
    "Hiểu lầm thường gặp: vận tốc quỹ đạo ≈ ? km/s",
    "Cơ chế nhân quả: Ở độ cao 400 km của trạm ISS",
    "Biến đổi tiếp theo: ISS bay ngang ? km/s nên rơi trượt vòng",
  ];
  const scenes = Array.from({ length: 15 }, (_, i) => ({
    sceneIndex: i,
    startSec: i * 6,
    endSec: i * 6 + 6,
    objective: objectives[i % objectives.length],
    claimIds: [`claim_${(i % 4) + 1}`],
    visual: {
      kind: "concept_explainer",
      description: "sơ đồ quỹ đạo",
      onScreenText: [],
      grammar: "concept",
      labels: [],
      layoutMode: "mechanism_full",
      mechanism: {
        primitive: "process_flow",
        claimId: `claim_${(i % 4) + 1}`,
        elements: ["tốc quỹ đạo", "dẫn Trái Đất", "iSS bay ngang"],
        process: `lực làm vật đổi chuyển động giai đoạn ${i}`,
        graph: {
          nodes: [
            { id: "a", kind: "orbit", label: "vật thể trên quỹ đạo quay" },
            { id: "b", kind: "concept_node", label: "tốc quỹ đạo" },
            { id: "c", kind: "bar_compare", label: "so sánh tốc quỹ đạo và tốc quỹ đạo" },
          ],
          edges: [
            { from: "a", to: "b", relation: "connects" },
            { from: "b", to: "c", relation: "connects" },
          ],
        },
      },
      textAnchors: [{
        text: "Trạm ISS liên tục rơi quanh Trái Đất",
        element: "tốc quỹ đạo",
        mechanism: "rơi quanh Trái Đất",
        claimId: `claim_${(i % 4) + 1}`,
      }],
      events: [
        { label: "trạng thái đổi dần" },
        { label: "Khi biến đổi tiếp diễn: trạng thái đổi dần" },
        { label: "Khi trạng thái rõ dần: trạng thái đổi dần" },
        { label: "Khi đối chiếu kết quả: trạng thái đổi dần" },
      ],
    },
    narration: null,
    captionCues: [
      { text: "Hiểu lầm thường gặp:", startSec: i * 6, endSec: i * 6 + 2 },
      { text: "≈ ? km/s", startSec: i * 6 + 2, endSec: i * 6 + 4 },
      { text: "Km/s nên rơi trượt vòng", startSec: i * 6 + 4, endSec: i * 6 + 6 },
    ],
    eyePath: { focalZone: "center", focalPoint: { x: 0.5, y: 0.4 }, motionKind: "sweep", motionDirection: "left_to_right", captionAnchor: "lower_right", rationale: "x" },
    overlayTexts: [],
    musicCue: null,
    transition: "cut",
  }));
  return {
    schemaVersion: "design-plan.v1",
    jobId: "job_iss",
    topicBriefRef: "job_iss",
    format: "B_hook_board",
    representation: "concept_explainer",
    rendererBinding: { engine: null, modelId: null, fallbackEngine: null },
    durationTargetSec: 90,
    hook: { text: "Không trọng lực trên ISS? SAI!", visual: "ISS", claimId: "claim_1", promise: "1" },
    payoff: { text: "vận tốc quỹ đạo ≈ 7,66 km/s.", claimId: "claim_1", atSec: 80 },
    loopOrCommentPrompt: "Bạn từng tin điều ngược lại không?",
    scenes,
    overlayCues: [],
    anchorBadge: { text: "27.600 km/h", claimId: "claim_1", zone: "upper_right", startSec: 80, placeholderText: "?" },
    payoffEarly: { text: "vận tốc quỹ đạo ≈ 7,66 km/s.", claimId: "claim_1", atSec: 80 },
    challengeEnding: { text: "Bạn đoán sao?", claimId: "claim_1" },
    audio: { mode: "music_only", voiceId: null, musicPolicy: "local_attributed", loudnessTargetLufs: -14 },
    cover: { title: "Tốc quỹ đạo", subtitle: null },
    captionPost: {
      text: "Không trọng lực trên ISS? SAI! 1. Bạn từng tin điều ngược lại không?",
      hashtags: ["#MathBits", "#astronomy", "#issmicrogravity"],
    },
    accuracyNotes: [],
    confidence: 0.75,
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

function goodEvidence(plan: any): BuildQaReportInput {
  return {
    jobId: "job_iss",
    designPlan: plan,
    designPlanValidation: { valid: true, gate: "proceed", errors: [], warnings: [] },
    m88QualityReport: {
      weightedScore: 100,
      categoryScores: [{ category: "semantic_correctness", score: 100 }],
      releaseGate: { decision: "APPROVED" },
      criticalIssues: [],
      warnings: [],
    },
    unifiedVerification: {
      status: "PASS", shouldAutoPublishToTikTok: true,
      highCount: 0, mediumCount: 0, lowCount: 0,
      layersRun: ["scientific_fact_check", "subtitle_localization"],
      issues: [], summary: "ok", checkedAt: new Date().toISOString(),
    } as any,
    visualFrameQa: {
      status: "PASSED", openingLuma: 36, openingNotBlack: true,
      avgSceneDelta: 9.54, scenesVisuallyDistinct: true,
      motionDelta: 16.83, motionDetected: true,
      sampledTimestampsSec: [0.5, 1.5], sampledFrameCount: 90,
      blackSeconds: [], duplicateSeconds: [], lowMotionSeconds: [3.5],
      freezeSegments: [], longestFreezeSec: 0, frozenRatio: 0,
      layoutQa: { truncatedCount: 0, truncatedSamples: [] },
      stageOccupancyFraction: 0.136, placeholderMosaic: false,
      warnings: [], checkedAt: new Date().toISOString(),
    } as any,
    audio: {
      actualAudioMode: "music_only", voiceUsed: false, musicAvailable: true,
      fallbackReason: "EDGE_TTS_UNAVAILABLE", loudnessLufs: -14.04, truePeakDbtp: -4.08,
    },
    safeZoneCompliant: true,
    packaging: {
      coverPresent: true, captionPresent: true, hashtagsCount: 3,
      musicAttributionPresent: true, commentPromptPresent: true,
    },
    durationSec: 90,
    targetDurationSec: 90,
  };
}

describe("publish gate TikTok (làn 18)", () => {
  it("job ISS-like: không publishable, trần 84, đủ mã cổng", () => {
    const report = buildQaReport(goodEvidence(issLikePlan()));
    assert.notEqual(report.decision, "publishable");
    assert.ok(report.overallScore <= 84, `score=${report.overallScore}`);
    const codes = new Set(report.issues.map((i) => i.code));
    for (const code of [
      "CONTENT_CYCLE_REPEATED",
      "VISUAL_STRUCTURE_REPEATED",
      "STEP_LABEL_TEMPLATE_REPEATED",
      "STEP_LABEL_WITHIN_SCENE_REPEAT",
      "CAPTION_CYCLE_REPEATED",
      "LABEL_FRAGMENT_PUBLISH_GATE",
      "CAPTION_PUBLISH_GATE",
      "DURATION_FORMAT_MISMATCH",
      "PAYOFF_TOO_LATE_FOR_TIKTOK",
      "COVER_TITLE_FRAGMENT",
      "CAPTION_ENUMERATION_FRAGMENT",
    ]) {
      assert.ok(codes.has(code), `thiếu mã ${code}: ${[...codes].join(",")}`);
    }
  });

  it("video ngắn music-only tiến triển thật không bị cổng mới chặn oan", () => {
    const plan = issLikePlan();
    plan.durationTargetSec = 30;
    plan.payoff.atSec = 24;
    plan.anchorBadge.startSec = 24;
    plan.payoffEarly.atSec = 24;
    plan.cover.title = "Không trọng lực trên ISS?";
    plan.cover.hero = { pictograms: [{ element: "trạm ISS", icon: "satellite", label: "trạm ISS" }], textOnly: false, hookText: "Không trọng lực trên ISS?" };
    plan.captionPost.text = "SAI! Bạn từng tin điều ngược lại không?";
    plan.scenes = plan.scenes.slice(0, 5).map((sc: any, i: number) => ({
      ...sc,
      startSec: i * 6,
      endSec: i * 6 + 6,
      objective: [
        "ISS vẫn chịu trọng lực ở độ cao 400 km",
        "Trạm rơi tự do quanh Trái Đất",
        "Vận tốc ngang giữ trạm không chạm đất",
        "Phi hành gia và trạm rơi cùng gia tốc",
        "Cảm giác không trọng lượng là rơi liên tục",
      ][i],
      visual: {
        ...sc.visual,
        mechanism: {
          ...sc.visual.mechanism,
          elements: ["trạm ISS", "Trái Đất", "vận tốc quỹ đạo"],
          graph: {
            nodes: [
              { id: "a", kind: ["orbit", "particle_field", "arrow_flow", "concept_node", "bar_compare"][i], label: "trạm ISS" },
              { id: "b", kind: "concept_node", label: "Trái Đất" },
            ],
            edges: [{ from: "a", to: "b", relation: "connects" }],
          },
        },
        textAnchors: [{
          text: "Trạm ISS liên tục rơi quanh Trái Đất",
          element: "trạm ISS",
          mechanism: "rơi quanh Trái Đất",
          claimId: "claim_1",
        }],
        events: [{ label: `Chặng ${i + 1}: trạm rơi quanh Trái Đất` }],
      },
      captionCues: [{ text: "Trạm ISS vẫn chịu trọng lực", startSec: i * 6, endSec: i * 6 + 3 }],
    }));
    const input = goodEvidence(plan);
    input.durationSec = 30;
    input.targetDurationSec = 30;
    const report = buildQaReport(input);
    const gateCodes = report.issues.map((i) => i.code).filter((c) =>
      /CONTENT_CYCLE|VISUAL_STRUCTURE|STEP_LABEL_TEMPLATE|LABEL_FRAGMENT|CAPTION_PUBLISH|DURATION_FORMAT|PAYOFF_TOO_LATE|COVER_TITLE|CAPTION_ENUMERATION/.test(c));
    assert.deepEqual(gateCodes, []);
  });
});
