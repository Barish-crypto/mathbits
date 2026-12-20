/**
 * Làn A — caption đáy trọn mệnh đề (job Vacuum
 * m811_job_1797653445715_187e6d): caption đáy cụt vai trò
 * "Cơ chế nhân quả: Không khí", "Biến đổi tiếp theo:",
 * "Điều kiện quyết định:" vì chunker cắt tại dấu hai chấm của
 * objective/narration mang tiền tố beat storyboard, còn validator/QA
 * chỉ bắt cue đúng nguyên nhãn vai và chờ đủ 3 cue mới chặn.
 * Builder + downstream chunk + validator + QA audit/gate đều phải
 * cấm tiền tố vai trò; caption đáy chỉ là mệnh đề nội dung trọn nghĩa.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  hasCaptionRolePrefix,
  isCaptionChunkFragment,
  stripCaptionRolePrefixes,
  validateDesignPlan,
} from "./designPlan.js";
import {
  auditCaptionCueFragments,
  expandCaptionCuesToKaraoke,
  hasCaptionRolePrefix as hasDownstreamRolePrefix,
  splitKaraokeCaptionChunks,
  splitViralVietnameseCues,
} from "../m89/videoLocalization.js";
import { buildQaReport, type BuildQaReportInput } from "./qaReport.js";

const ROLE_CASES: Array<[string, string[]]> = [
  ["Cơ chế nhân quả: Không khí cản lông vũ", ["Không khí cản lông vũ"]],
  ["Biến đổi tiếp theo: Hút sạch không khí thả hai vật",
    ["Hút sạch không khí", "Thả hai vật"]],
  ["Điều kiện quyết định: Khối lượng ở cả hai vế",
    ["Khối lượng ở cả hai vế"]],
  ["Kiểm chứng lại: Vật nào chạm đất trước?", ["Vật nào chạm đất trước?"]],
  ["Giải thích: m tự triệt tiêu, a = g", ["M tự triệt tiêu, a = g"]],
  ["Kết quả: lông và búa chạm đất cùng lúc trong chân không",
    ["Lông và búa chạm đất", "Cùng lúc trong chân không"]],
  ["Cơ chế nhân quả:", []],
  ["Biến đổi tiếp theo", []],
];

const CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function vacuumBrief(): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "m811_job_1797653445715_187e6d",
    rawTopic: "Vacuum Fall Feather vs Hammer Quiz",
    normalizedTopic: "Vacuum Fall Feather vs Hammer Quiz",
    language: "vi",
    intent: "quiz",
    domain: "physics",
    subdomain: "vacuum_fall_quiz",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective:
      "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
    coreIdea: CLAIMS[0],
    claims: CLAIMS.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_vacuum_fall_quiz_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: ["Bi sắt & lông vũ trong chân không:"],
    excludedConcepts: ["bitcoin", "projectile motion"],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason:
        "Ngoài curated/thuật toán executable: chỉ làm explainer dựa trên claim canonical đã qua domain check, không khẳng định số liệu ngoài bằng chứng.",
    },
    provenance: [],
    createdAt: "2026-12-19T01:06:43.102Z",
  };
}

describe("caption đáy trọn mệnh đề, cấm tiền tố vai trò (làn A)", () => {
  it("chunkCaption gỡ tiền tố vai trò, không sinh chunk vai trần/cụt", () => {
    for (const [input, expected] of ROLE_CASES) {
      assert.deepEqual(chunkCaption(input), expected, input);
    }
    // Tiền tố vai trò giữa chuỗi (sau biên câu) cũng bị gỡ.
    assert.deepEqual(
      chunkCaption(
        "Không khí cản lông vũ. Biến đổi tiếp theo: hút sạch không khí rồi thả hai vật cùng lúc"
      ),
      ["Không khí cản lông vũ.", "Hút sạch không khí rồi", "Thả hai vật cùng lúc"]
    );
    // Mệnh đề thật mở đầu bằng từ vai trò nhưng không có dấu phân tách
    // vai trò thì giữ nguyên nội dung.
    assert.ok(chunkCaption("Kết quả là lông và búa chạm đất cùng lúc")
      .join(" ").includes("Kết quả là"));
    assert.equal(stripCaptionRolePrefixes("Lưu ý rằng không khí cản lông vũ"),
      "Lưu ý rằng không khí cản lông vũ");
  });

  it("hasCaptionRolePrefix/isCaptionChunkFragment bắt cue vai trò cụt", () => {
    for (const cue of [
      "Cơ chế nhân quả: Không khí",
      "Biến đổi tiếp theo:",
      "Điều kiện quyết định:",
      "Điều kiện quyết định: Khối lượng ở cả hai vế",
      "Hiểu lầm thường gặp",
      "Kết quả: lông và búa chạm đất cùng lúc",
    ]) {
      assert.ok(hasCaptionRolePrefix(cue), cue);
      assert.ok(hasDownstreamRolePrefix(cue), cue);
      assert.ok(isCaptionChunkFragment(cue), cue);
      assert.ok(
        auditCaptionCueFragments([{ text: cue }])
          .some((issue) => issue.includes("tiền tố vai trò")),
        cue
      );
    }
    for (const cue of [
      "Không khí cản lông vũ",
      "Khối lượng ở cả hai vế",
      "Kết quả là lông và búa chạm đất cùng lúc",
      "F = m·g nên a = g",
    ]) {
      assert.ok(!hasCaptionRolePrefix(cue), cue);
      assert.deepEqual(auditCaptionCueFragments([{ text: cue }]), [], cue);
    }
  });

  it("downstream karaoke/viral/expand không tái sinh chunk vai trò", () => {
    for (const [input] of ROLE_CASES) {
      for (const chunk of splitKaraokeCaptionChunks(input)) {
        assert.ok(!hasDownstreamRolePrefix(chunk), `${input} -> ${chunk}`);
      }
      for (const cue of splitViralVietnameseCues(input, 6)) {
        assert.ok(!hasDownstreamRolePrefix(cue.text), `${input} -> ${cue.text}`);
      }
    }
    assert.deepEqual(
      expandCaptionCuesToKaraoke([
        { startSec: 0, endSec: 2, text: "Biến đổi tiếp theo:" },
        { startSec: 2, endSec: 8, text: "Điều kiện quyết định: Khối lượng ở cả hai vế" },
      ]).map((cue) => cue.text),
      ["Khối lượng ở cả hai vế"]
    );
  });

  it("plan Vacuum builder: caption cues sạch tiền tố vai trò, validator proceed", () => {
    const brief = vacuumBrief();
    for (const formatOverride of ["B_hook_board", "C_explainer_voice"]) {
      const plan = buildDesignPlan({
        brief,
        durationTargetSec: 42,
        formatOverride,
        scriptHook: "Búa hay lông rơi trước?",
      } as any)!;
      assert.ok(plan, formatOverride);
      const cues = plan.scenes.flatMap((scene) => scene.captionCues);
      assert.ok(cues.length > 0, formatOverride);
      for (const cue of cues) {
        assert.ok(!hasCaptionRolePrefix(cue.text),
          `${formatOverride}: cue vai trò "${cue.text}"`);
      }
      assert.deepEqual(
        auditCaptionCueFragments(cues.map((cue) => ({ text: cue.text }))),
        [],
        formatOverride
      );
      const validation = validateDesignPlan(plan, brief);
      assert.equal(validation.gate, "proceed",
        `${formatOverride}: ${validation.errors.join("; ")}`);
    }
  });

  it("validator chặn CAPTION_ROLE_PREFIX kể cả một cue vai kèm nội dung cụt", () => {
    const brief = vacuumBrief();
    const plan = buildDesignPlan({
      brief,
      durationTargetSec: 42,
      formatOverride: "B_hook_board",
      scriptHook: "Búa hay lông rơi trước?",
    } as any)!;
    const scene = plan.scenes.find((sc) => sc.captionCues.length > 0)!;
    scene.captionCues[0] = {
      ...scene.captionCues[0]!,
      text: "Cơ chế nhân quả: Không khí",
    };
    const validation = validateDesignPlan(plan, brief);
    assert.ok(
      validation.errors.some((error) => error.includes("CAPTION_ROLE_PREFIX")),
      validation.errors.join("; ")
    );
  });

  it("QA publish gate chặn ngay một cue caption mang tiền tố vai trò", () => {
    const brief = vacuumBrief();
    const plan = buildDesignPlan({
      brief,
      durationTargetSec: 42,
      formatOverride: "B_hook_board",
      scriptHook: "Búa hay lông rơi trước?",
    } as any)!;
    const input = (designPlan: any): BuildQaReportInput => ({
      jobId: brief.jobId,
      designPlan,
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
      durationSec: 42,
      targetDurationSec: 42,
    });
    const cleanCodes = new Set(buildQaReport(input(plan)).issues.map((i) => i.code));
    assert.ok(!cleanCodes.has("CAPTION_PUBLISH_GATE"),
      `plan sạch bị chặn oan: ${[...cleanCodes].join(",")}`);

    const dirty = structuredClone(plan);
    const scene = dirty.scenes.find((sc) => sc.captionCues.length > 0)!;
    scene.captionCues[0]!.text = "Cơ chế nhân quả: Không khí";
    const dirtyReport = buildQaReport(input(dirty));
    assert.ok(
      dirtyReport.issues.some((issue) => issue.code === "CAPTION_PUBLISH_GATE"),
      dirtyReport.issues.map((issue) => issue.code).join(",")
    );
    assert.notEqual(dirtyReport.decision, "publishable");
  });
});
