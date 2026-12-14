import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan, auditOnScreenText } from "./designPlan.js";
import { buildDesignPlanRenderBinding } from "./designPlanRender.js";
import { buildTopicBrief } from "./topicBrief.js";
import { conductAutonomousResearch } from "./topicAndResearch.js";
import { buildQaReport, planRepairActions, applyRepairActions } from "./qaReport.js";
import { overlayBoardOverlapIssues, validateOverlayCues } from "../m89/textOverlay.js";
import { splitViralVietnameseCues, auditCaptionCueFragments } from "../m89/videoLocalization.js";
import { resolveVisualAtomsEnabled, resolveVisualAtomsMotif } from "../m89/viralMotionBridge.js";
import { findCuratedStemSpec } from "../m87/curatedStemRegistry.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811TopicSelectionRecord } from "./types.js";

/**
 * Golden regression từ video thật job M8.11 "Blood Blue Veins Myth"
 * (2026-12-14): hook overlay "Blood Blue Veins Myth: Hb-O₂ đỏ tươi |?"
 * đè board, mosaic checkerboard che cảnh 1, comment prompt đè chip,
 * caption mảnh "không phải màu ống nghiệm." — QA vẫn cho qua.
 */
const TOPIC = "Blood Blue Veins Myth";

function semantic(): M810SemanticTruth {
  return {
    originalTopic: TOPIC,
    normalizedTopic: TOPIC,
    language: "vi",
    domain: "biology",
    subdomain: "biology",
    coreConcepts: [TOPIC],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: [`Hiểu ý cốt lõi của ${TOPIC}`],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "golden-test",
  };
}

function selection(): M811TopicSelectionRecord {
  return {
    selectedTopic: TOPIC,
    normalizedTopic: TOPIC,
    domain: "biology",
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "golden test",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
}

function veinBriefAndPlan() {
  const sem = semantic();
  const research = conductAutonomousResearch(sem);
  const brief = buildTopicBrief({
    jobId: "job_vein_myth",
    selection: selection(),
    research,
    semanticTruth: sem,
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  });
  const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 18 });
  return { brief, plan, research };
}

describe("Golden: myth máu tĩnh mạch xanh (video thật 2026-12-14)", () => {
  it("research fact không mang title Anh + dấu | lên claim", () => {
    const { research, brief } = veinBriefAndPlan();
    for (const fact of research.establishedFacts) {
      assert.ok(!fact.includes("|"), fact);
    }
    assert.ok(!brief.coreIdea.includes("|"), brief.coreIdea);
    assert.ok(!brief.coreIdea.startsWith("Blood Blue Veins Myth:"), brief.coreIdea);
  });

  it("hook/payoff/overlay tiếng Việt, không ký tự rác, validator proceed", () => {
    const { brief, plan } = veinBriefAndPlan();
    assert.ok(plan);
    const v = validateDesignPlan(plan!, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    for (const text of [plan!.hook.text, plan!.payoff.text, ...plan!.overlayCues.map((c) => c.text)]) {
      assert.ok(!text.includes("|"), text);
      assert.deepEqual(auditOnScreenText(text, "vi"), [], text);
    }
    assert.ok(!/Blood|Blue|Veins|Myth/.test(plan!.hook.text), plan!.hook.text);
    assert.ok(!/Blood|Blue|Veins|Myth/.test(plan!.payoff.text), plan!.payoff.text);
  });

  it("không chữ hook/payoff giữa khung; hình trực quan chiếm stage", () => {
    const { plan } = veinBriefAndPlan();
    assert.ok(plan);
    assert.ok(plan!.overlayCues.every((c) => c.role === "label"), JSON.stringify(plan!.overlayCues));
    // Hình học thật: cue chữ lớn kiểu cũ chồng stage/pills của board viral.
    const legacyCues = [
      { fromSec: 0, toSec: 2, text: plan!.hook.text, role: "hook" as const },
      { fromSec: 15, toSec: 18, text: plan!.loopOrCommentPrompt, role: "comment" as const },
    ];
    assert.ok(overlayBoardOverlapIssues(legacyCues, 1080, 1920).length > 0);
    assert.ok(
      validateOverlayCues(legacyCues, {
        width: 1080, height: 1920, durationSec: 18, boardProvidesText: true,
      }).length > 0
    );
    const curated = findCuratedStemSpec(TOPIC);
    assert.ok(curated?.viralHookLines?.length);
    const binding = buildDesignPlanRenderBinding(plan!, {
      boardProvidesHookCaption: Boolean(curated?.viralHookLines?.length),
    });
    assert.deepEqual(binding.overlayCues, []);
    assert.ok(binding.notes.some((n) => n.includes("tắt overlay")));
  });

  it("mosaic generic tắt, caption scene curated nguyên câu", () => {
    assert.equal(resolveVisualAtomsMotif(TOPIC), "generic");
    assert.equal(resolveVisualAtomsEnabled("myth_vs_fact", "concept_map", "generic"), false);
    assert.equal(resolveVisualAtomsEnabled("myth_vs_fact", "concept_map", "brain"), true);
    const curated = findCuratedStemSpec(TOPIC)!;
    for (const scene of curated.scenes) {
      const cues = splitViralVietnameseCues(scene.script, 6, 68);
      assert.deepEqual(auditCaptionCueFragments(cues), [], JSON.stringify(cues));
      for (const cue of cues) {
        assert.ok(!cue.text.startsWith("không phải màu ống nghiệm"), cue.text);
        assert.ok(!cue.text.startsWith("ánh xanh"), cue.text);
      }
    }
  });

  it("QA chặn bản lỗi mô phỏng và repair sửa được overlay/caption", () => {
    const { brief, plan } = veinBriefAndPlan();
    assert.ok(plan);
    const bad = structuredClone(plan!);
    bad.hook.text = "Blood Blue Veins Myth: Hb-O₂ đỏ tươi |?";
    bad.payoff.text = "Blood Blue Veins Myth: Hb-O₂ đỏ tươi | deoxy-Hb.";
    bad.overlayCues = [
      { fromSec: 0, toSec: 2, text: bad.hook.text, role: "hook" },
      { fromSec: 11, toSec: 15, text: bad.payoff.text, role: "payoff" },
    ];
    bad.scenes[0]!.captionCues = [
      { startSec: 0, endSec: 2, text: "Sơ đồ xanh/đỏ giúp nhớ chiều máu" },
      { startSec: 2, endSec: 4, text: "không phải màu ống nghiệm." },
    ];
    const report = buildQaReport({
      jobId: bad.jobId,
      topicBrief: brief,
      designPlan: bad,
      visualFrameQa: {
        status: "WARN",
        openingLuma: 40,
        openingNotBlack: true,
        avgSceneDelta: 5,
        scenesVisuallyDistinct: true,
        motionDelta: 2,
        motionDetected: true,
        sampledTimestampsSec: [0.5],
        placeholderMosaic: true,
        saturatedBoardFraction: 0.533,
        warnings: ["placeholder"],
        checkedAt: new Date().toISOString(),
      },
    });
    assert.notEqual(report.decision, "publishable");
    const codes = report.issues.map((i) => i.code);
    assert.ok(codes.includes("ON_SCREEN_TEXT_GARBAGE"), codes.join(","));
    assert.ok(codes.includes("BIG_CENTER_TEXT"), codes.join(","));
    assert.ok(codes.includes("CAPTION_FRAGMENT"), codes.join(","));
    assert.ok(codes.includes("VISUAL_PLACEHOLDER_MOSAIC"), codes.join(","));
    assert.ok(
      report.issues.filter((i) => i.code === "ON_SCREEN_TEXT_GARBAGE")
        .every((i) => i.severity === "critical")
    );

    const { actions } = planRepairActions(report, bad, brief);
    const { plan: repaired, applied } = applyRepairActions(bad, actions, brief);
    assert.ok(applied.length > 0, "repair phải áp được ít nhất một action");
    assert.ok(repaired.overlayCues.every((c) => c.role === "label"), JSON.stringify(repaired.overlayCues));
    assert.ok(repaired.overlayCues.every((c) => !c.text.includes("|")));
    const captionTexts = repaired.scenes[0]!.captionCues.map((c) => c.text);
    assert.ok(captionTexts.every((t) => !t.startsWith("không phải")), captionTexts.join(" / "));
  });
});
