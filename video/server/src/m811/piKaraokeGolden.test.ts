import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { M87ExperienceComposerEngine } from "../m87/index.js";
import { buildSceneMotionGraphics } from "../m89/motionGraphics.js";
import { splitKaraokeCaptionChunks } from "../m89/videoLocalization.js";
import { getFFmpegCommand } from "../utils/platform.js";
import { buildDesignPlan, validateDesignPlan, auditOnScreenText } from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

/**
 * Golden hướng video mẫu π Abigail gửi 2026-12-15, áp vào dọc 9:16:
 * hook nghịch lý ở cover/caption, cảnh ngắn đổi hình, caption karaoke
 * cụm 2-4 từ vàng đậm viền đen vùng dưới-trung tâm, mốc số verified
 * (96 cạnh) nhấn ngắn hạn, không chữ Hán sót, không stock lệch nội dung.
 * Claim π dùng đa giác nội/ngoại tiếp của Archimedes — kiểm chứng được:
 * đa giác 96 cạnh cho 223/71 < π < 22/7.
 */
const TOPIC = "Số π: đa giác 96 cạnh kẹp chặt một hằng số vô tỉ";
const FACTS = [
  "Archimedes dùng đa giác đều 96 cạnh nội tiếp và ngoại tiếp đường tròn để kẹp π giữa 223/71 và 22/7.",
  "Tăng số cạnh đa giác làm hai cận tiến gần nhau, nên π ≈ 3,1416 hiện ra từ hình học thuần túy.",
];

function selection(): M811TopicSelectionRecord {
  return {
    selectedTopic: TOPIC,
    normalizedTopic: TOPIC,
    domain: "mathematics",
    language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE",
    configuredBrandId: "mathbits",
    configuredNicheId: null,
    rationale: "pi karaoke golden",
    rotationUsed: false,
    trendingClaimed: false,
    candidatesEvaluated: [],
    selectedAt: new Date().toISOString(),
  };
}
function semantic(): M810SemanticTruth {
  return {
    originalTopic: TOPIC,
    normalizedTopic: TOPIC,
    language: "vi",
    domain: "mathematics",
    subdomain: "mathematics",
    coreConcepts: [TOPIC],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: ["Hiểu đa giác nội ngoại tiếp kẹp π thế nào"],
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "golden-test",
  };
}
function research(): M811ResearchRecord {
  return {
    topic: TOPIC,
    domain: "mathematics",
    establishedFacts: FACTS,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_test", kind: "canonical_semantic_model", label: "golden", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "golden_check", domain: "mathematics", statement: "golden", passed: true, basis: "golden" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

describe("Pi karaoke golden — sample direction on 9:16", () => {
  it("plan: short scenes, karaoke caption chunks, verified milestone, no stray CJK", () => {
    const brief = buildTopicBrief({
      jobId: "job_pi_golden",
      selection: selection(),
      research: research(),
      semanticTruth: semantic(),
      p1Semantic: null,
      p1SemanticValid: false,
      language: "vi",
    });
    const plan = buildDesignPlan({
      brief,
      semanticTruth: semantic(),
      durationTargetSec: 28,
      formatOverride: "C_explainer_voice",
      audioMode: "voice_and_music",
    });
    assert.ok(plan);
    const v = validateDesignPlan(plan!, brief);
    assert.ok(v.gate === "proceed", v.errors.join("; "));
    // Nhịp cảnh ngắn: không scene nào đứng yên quá 7s ở video 28s.
    assert.ok(plan!.scenes.length >= 6, `scenes=${plan!.scenes.length}`);
    assert.ok(plan!.scenes.every((s) => s.endSec - s.startSec <= 7.01));
    // Caption karaoke cụm 2-4 từ (cho phép 5 khi giữ cụm từ ghép).
    const cues = plan!.scenes.flatMap((s) => s.captionCues);
    assert.ok(cues.length >= 6, `caption cues=${cues.length}`);
    assert.ok(
      cues.every((c) => c.text.trim().split(/\s+/).length <= 5),
      cues.map((c) => c.text).join(" / ")
    );
    // Mốc số verified nhấn ngắn hạn, truy về claim.
    assert.ok(plan!.milestones!.some((m) => m.text.includes("96")), JSON.stringify(plan!.milestones));
    assert.ok(plan!.milestones!.every((m) => m.durationSec <= 2.5));
    assert.ok(plan!.overlayCues.every((c) => c.role === "label" || c.role === "milestone"));
    // Chữ Hán sót bị chặn ở audit chữ trên hình.
    assert.ok(auditOnScreenText("Số π 圆周率", "vi").length > 0);
    // Chunker không cắt giữa cụm từ ghép.
    const chunks = splitKaraokeCaptionChunks("Đa giác nội tiếp kẹp chặt hằng số pi từ hai phía", 4);
    assert.ok(chunks.every((c) => c.split(/\s+/).length <= 4), chunks.join(" / "));
  });

  it("renders a real frame: gold karaoke caption in lower safe zone, dark stage", async () => {
    const composer = new M87ExperienceComposerEngine();
    const exp = await composer.composeFromTopic({ topic: "Mô phỏng Monte Carlo ước lượng số Pi" });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pi-karaoke-golden-"));
    const { lavfiSource, vf, renderedTexts, safeZoneLayout } = buildSceneMotionGraphics({
      experience: exp,
      scene: exp.scenes[0]!,
      sceneIndex: 0,
      totalScenes: 3,
      sceneDurationSec: 3,
      sceneStartOffsetSec: 0,
      totalDurationSec: 9,
      width: 540,
      height: 960,
      fps: 24,
      metrics: [["CÔNG THỨC", "π ≈ 4·(N_in/N)"]],
    });
    // Caption vàng đậm viền đen trong filtergraph thật.
    assert.match(vf, /fontcolor=0xfacc15/);
    assert.match(vf, /bordercolor=black/);
    assert.equal(safeZoneLayout.tiktokSafeZoneCompliant, true);
    assert.ok(renderedTexts.length > 0);
    const mp4 = path.join(dir, "scene.mp4");
    execFileSync(
      getFFmpegCommand(),
      ["-hide_banner", "-y", "-f", "lavfi", "-i", lavfiSource, "-vf", vf,
       "-t", "3", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", mp4],
      { stdio: "pipe", timeout: 120_000 }
    );
    // Trích frame thật, đếm pixel vàng caption ở vùng dưới-trung tâm.
    const raw = execFileSync(
      getFFmpegCommand(),
      ["-hide_banner", "-ss", "1.5", "-i", mp4, "-frames:v", "1",
       "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
      { timeout: 60_000, maxBuffer: 16 * 1024 * 1024 }
    );
    assert.equal(raw.length, 540 * 960 * 3);
    let gold = 0;
    let dark = 0;
    for (let y = 0; y < 960; y++) {
      for (let x = 0; x < 540; x++) {
        const i = (y * 540 + x) * 3;
        const r = raw[i]!, g = raw[i + 1]!, b = raw[i + 2]!;
        if (y > 960 * 0.6 && y < 960 * 0.82 && r > 180 && g > 140 && b < 110) gold++;
        if (r < 40 && g < 50 && b < 80) dark++;
      }
    }
    assert.ok(gold > 200, `gold caption pixels=${gold}`);
    assert.ok(dark / (540 * 960) > 0.3, `dark cinematic fraction=${dark / (540 * 960)}`);
  });
});
