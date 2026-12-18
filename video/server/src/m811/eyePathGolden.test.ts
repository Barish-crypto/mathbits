import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { buildSceneMotionGraphics } from "../m89/motionGraphics.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { buildDesignPlan, validateDesignPlan, eyePathTravel } from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import { runVisualFrameQa } from "./visualFrameQa.js";
import { planRepairActions, applyRepairActions, type QAReport } from "./qaReport.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

/**
 * Golden đường mắt: plan vẫn mang focal zones/travel làm metadata và
 * repair EYE_PATH_STATIC đổi focal thật, nhưng từ 2026-12-15 Abigail bỏ
 * nguyên tắc đường mắt làm cổng chặn (qaReport chỉ warning, chuẩn chặn là
 * hình trực quan đúng cơ chế + stage chiếm khung). MP4 thật đo tâm chuyển
 * động dịch chuyển (pathLength), không còn đòi >=3 vùng.
 */
const TOPIC = "Số π: đa giác 96 cạnh kẹp chặt một hằng số vô tỉ";
const FACTS = [
  "Archimedes dùng đa giác đều 96 cạnh nội tiếp và ngoại tiếp đường tròn để kẹp π giữa 223/71 và 22/7.",
  "Tăng số cạnh đa giác làm hai cận tiến gần nhau, nên π ≈ 3,1416 hiện ra từ hình học thuần túy.",
];
function selection(): M811TopicSelectionRecord {
  return {
    selectedTopic: TOPIC, normalizedTopic: TOPIC, domain: "mathematics", language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits", configuredNicheId: null,
    rationale: "eye path golden", rotationUsed: false, trendingClaimed: false,
    candidatesEvaluated: [], selectedAt: new Date().toISOString(),
  };
}
function semantic(): M810SemanticTruth {
  return {
    originalTopic: TOPIC, normalizedTopic: TOPIC, language: "vi", domain: "mathematics",
    subdomain: "mathematics", coreConcepts: [TOPIC], relatedConcepts: [], conceptDependencies: [],
    learningObjectives: ["Hiểu đa giác nội ngoại tiếp kẹp π thế nào"], relevantAlgorithms: [],
    relevantScientificModels: [], expectedVisualRepresentations: [], excludedConcepts: [],
    recommendedMode: "2D", confidence: 0.5, evidenceSource: "golden-test",
  };
}
function research(): M811ResearchRecord {
  return {
    topic: TOPIC, domain: "mathematics", establishedFacts: FACTS, modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [{ sourceId: "src_test", kind: "canonical_semantic_model", label: "golden", consulted: true }],
    domainVerificationChecks: [{ checkId: "golden_check", domain: "mathematics", statement: "golden", passed: true, basis: "golden" }],
    fabricatedCitations: false, completedAt: new Date().toISOString(),
  };
}
function piPlan() {
  const brief = buildTopicBrief({
    jobId: "job_eye_golden", selection: selection(), research: research(),
    semanticTruth: semantic(), p1Semantic: null, p1SemanticValid: false, language: "vi",
  });
  const plan = buildDesignPlan({
    brief, semanticTruth: semantic(), durationTargetSec: 28,
    formatOverride: "C_explainer_voice", audioMode: "voice_and_music",
  });
  assert.ok(plan);
  return { brief, plan: plan! };
}

describe("Eye-path golden — content revolves around eye movement", () => {
  it("plan: focal zones travel, caption anchors oppose focal, static path no longer blocks", () => {
    const { brief, plan } = piPlan();
    const v = validateDesignPlan(plan, brief);
    assert.ok(v.gate === "proceed", v.errors.join("; "));
    const zones = new Set(plan.scenes.map((s) => s.eyePath.focalZone));
    assert.ok(zones.size >= 3, `zones=${[...zones].join(",")}`);
    const travel = eyePathTravel(plan.scenes);
    assert.ok(travel >= 0.8, `eye travel=${travel}`);
    assert.ok(plan.scenes.every((s) => s.eyePath.rationale.includes("Mắt bám")));
    assert.ok(plan.scenes.flatMap((s) => s.captionCues).every((c) => c.anchor));
    // Contract vòng 3: stat payoff không lộ frame đầu — payoffEarly nằm
    // tại mốc payoff, anchorBadge chỉ hiện text thật từ startSec >=
    // payoff, trước đó placeholder "?".
    assert.ok(plan.payoffEarly && plan.payoffEarly.atSec >= plan.payoff.atSec,
      `payoffEarly=${plan.payoffEarly?.atSec} payoff=${plan.payoff.atSec}`);
    assert.ok(plan.anchorBadge && plan.anchorBadge.text.includes("96"), JSON.stringify(plan.anchorBadge));
    assert.ok((plan.anchorBadge!.startSec ?? -1) >= plan.payoff.atSec,
      JSON.stringify(plan.anchorBadge));
    assert.equal(plan.anchorBadge!.placeholderText, "?");
    assert.ok(plan.challengeEnding && /Thử thách/.test(plan.challengeEnding.text));
    assert.ok(plan.scenes.flatMap((s) => s.captionCues).some((c) => c.highlight));
    assert.equal(plan.series?.label, "P1");
    assert.ok(/chọn A hay B/.test(plan.endingChoice?.text ?? ""));
    assert.ok((plan.summaryFrame?.lines.length ?? 0) >= 2);
    assert.ok(plan.captionPost.hashtags.length <= 3);
    console.log(`eye plan zones=${[...zones].join(">")} travel=${travel}`);
    // Đường mắt tĩnh không còn bị chặn cứng (bỏ nguyên tắc đường mắt
    // 2026-12-15): validator cho qua, QA chỉ warning EYE_PATH_STATIC.
    const staticPlan = structuredClone(plan);
    for (const s of staticPlan.scenes) {
      s.eyePath = { ...s.eyePath, focalZone: "center", focalPoint: { x: 0.5, y: 0.44 } };
    }
    const sv = validateDesignPlan(staticPlan, brief);
    assert.equal(sv.gate, "proceed", sv.errors.join("; "));
  });

  it("repair EYE_PATH_STATIC flips focal zones and caption anchors", () => {
    const { plan } = piPlan();
    const report = {
      jobId: plan.jobId, round: 1, overallScore: 70,
      issues: [{
        issueId: "qa_issue_eye", dimension: "visual", severity: "error",
        code: "EYE_PATH_STATIC", sceneIndex: null, message: "static",
        evidenceRef: "visualFrameQa.eyePath", autoRepairable: true,
        repairKind: "eye_path", target: "designPlan.scenes[].eyePath",
      }],
    } as unknown as QAReport;
    const { actions } = planRepairActions(report, plan, null);
    assert.equal(actions.length, 1);
    const { plan: repaired, applied } = applyRepairActions(plan, actions, null);
    assert.equal(applied.length, 1);
    assert.notDeepEqual(
      repaired.scenes.map((s) => s.eyePath.focalZone),
      plan.scenes.map((s) => s.eyePath.focalZone)
    );
  });

  it("real MP4: motion centroid travels across zones", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Tìm kiếm nhị phân Binary Search" });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eye-path-golden-"));
    const parts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const scene = exp.scenes[i % exp.scenes.length]!;
      const { lavfiSource, vf } = buildSceneMotionGraphics({
        experience: exp, scene, sceneIndex: i, totalScenes: 6,
        sceneDurationSec: 1.5, sceneStartOffsetSec: i * 1.5, totalDurationSec: 9,
        width: 540, height: 960, fps: 24,
        metrics: [["MỐC", `${i + 1}/3`]],
      });
      const part = path.join(dir, `scene${i}.mp4`);
      execFileSync(getFFmpegCommand(),
        ["-hide_banner", "-y", "-f", "lavfi", "-i", lavfiSource, "-vf", vf,
         "-t", "1.5", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", part],
        { stdio: "pipe", timeout: 120_000 });
      parts.push(part);
    }
    const list = path.join(dir, "list.txt");
    fs.writeFileSync(list, parts.map((p) => `file '${p}'`).join("\n"));
    const mp4 = path.join(dir, "joined.mp4");
    execFileSync(getFFmpegCommand(),
      ["-hide_banner", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", mp4],
      { stdio: "pipe", timeout: 60_000 });
    const qa = await runVisualFrameQa({ mp4Path: mp4, sceneCount: 6, durationSec: 9 });
    console.log(`eye mp4 centroids=${JSON.stringify(qa.eyePath?.sceneCentroids)} pathLength=${qa.eyePath?.pathLength} distinctZones=${qa.eyePath?.distinctZones}`);
    assert.ok(qa.eyePath, "eyePath measured");
    assert.ok((qa.eyePath!.pathLength ?? 0) >= 0.35, `pathLength=${qa.eyePath!.pathLength}`);
    assert.ok((qa.eyePath!.distinctZones ?? 0) >= 1, `distinctZones=${qa.eyePath!.distinctZones}`);
  });
});
