/**
 * Audit QA làn C — Vacuum m811_job_1797653445715_187e6d (QA artifact
 * publishable 93) + băng nổi m811_job_1797653688404_a204c4 (QA artifact
 * fail 90, critical duy nhất VISUAL_PLACEHOLDER_MOSAIC saturated=0.6).
 *
 * Artifact trong data/ bị gitignore: fixture brief embed tại đây (claims/
 * objective khớp topic_brief.json của hai job), bề mặt chữ render quan sát
 * trên qa_frames_tiktok embed thành hằng số có mốc giây. Test chỉ thêm
 * audit, không sửa builder/renderer/gate.
 *
 * Bệnh ghim + trạng thái cổng hiện tại:
 * 1. Caption tiền tố vai trò cụt (Vacuum, frame 3.5/9.5/15.5s): caption
 *    đáy vàng "Cơ chế nhân quả: Không khí", "Biến đổi tiếp theo:",
 *    "Điều kiện quyết định:". Lúc bắt đầu audit cả karaoke/audit/
 *    validator đều lọt; làn sửa đã chặn tận gốc trong lúc audit
 *    (2026-12-19): karaoke/chunkCaption bỏ tiền tố vai trò,
 *    isCaptionChunkFragment/auditCaptionCueFragments bắt,
 *    validateDesignPlan blocked CAPTION_ROLE_PREFIX — assert chặn.
 *    GAP còn lại: buildBottomCaptionSpec đứng riêng chỉ bắt
 *    "Biến đổi tiếp theo:" (2/3 lọt).
 * 2. Băng nổi layout lặp: primitive ice_floats 8/8 scene, cùng khung
 *    cục băng + cá + hộp phân tử mọi frame, chỉ 3 biến thể tập element;
 *    QA không ra VISUAL_REPEATED/SCENE_REPEATED (events/grammar khác
 *    nhau nên thoát cổng lặp graph), EYE_PATH_STATIC chỉ warning. GAP:
 *    bỏ mosaic thì không còn issue error/critical nào.
 * 3. Băng nổi payoff số lộ sớm: KEY ρ_băng=0.917… ở frame 0.5s, headline
 *    "Đáp án: … ρ băng = 0.917 < ρ nước ≈ 1.0" + caption stage
 *    "Băng 0,917 < nước 1,000 g/cm³" từ 15.5s, payoff tại 32s;
 *    payoffStatLeaks(plan)=[] vì cổng chỉ quét bề mặt DesignPlan,
 *    headline/KEY/caption stage do renderer sinh không phải input. GAP.
 * 4. Băng nổi mosaic: ĐÃ CHẶN — VISUAL_PLACEHOLDER_MOSAIC critical,
 *    decision fail (assert chặn cứng).
 * 5. Băng nổi headline dày: headline renderer 3 dòng chữ nhỏ từ 9.5s;
 *    visualDensityGate từ plan (không có headline renderer) cho
 *    100/pass, truyền headline thật thì HEADLINE_TRUNCATED error nhiều
 *    scene nhưng grade vẫn pass, suggestedOverallCap null; gate này
 *    cũng chưa nối vào buildQaReport. GAP.
 *
 * Assert GAP ghi trạng thái hiện tại để suite xanh; làn sửa xong phải
 * lật assert GAP tương ứng thành assert chặn.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  isCaptionChunkFragment,
  validateDesignPlan,
} from "./designPlan.js";
import { buildQaReport, payoffStatLeaks } from "./qaReport.js";
import { buildBottomCaptionSpec } from "./postPackage.js";
import {
  evaluateVisualDensityGate,
  visualDensityInputFromPlan,
} from "./visualDensityGate.js";
import {
  auditCaptionCueFragments,
  splitKaraokeCaptionChunks,
} from "../m89/videoLocalization.js";

function briefFixture(input: {
  jobId: string;
  topic: string;
  domain: string;
  subdomain: string;
  learningObjective: string;
  coreIdea: string;
  claims: string[];
  misconceptions: string[];
}): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: input.jobId,
    rawTopic: input.topic,
    normalizedTopic: input.topic,
    language: "vi",
    intent: "quiz",
    domain: input.domain,
    subdomain: input.subdomain,
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: input.learningObjective,
    coreIdea: input.coreIdea,
    claims: input.claims.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: input.misconceptions,
    excludedConcepts: [],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason: "Chỉ explainer dựa trên claim canonical đã qua domain check.",
    },
    provenance: [],
    createdAt: "2026-12-19T00:00:00.000Z",
  };
}

const VACUUM_CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function vacuumPlan(): { brief: any; plan: any } {
  const brief = briefFixture({
    jobId: "m811_job_1797653445715_187e6d",
    topic: "Vacuum Fall Feather vs Hammer Quiz",
    domain: "physics",
    subdomain: "vacuum_fall_quiz",
    learningObjective:
      "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
    coreIdea: VACUUM_CLAIMS[0]!,
    claims: VACUUM_CLAIMS,
    misconceptions: ["Bi sắt & lông vũ trong chân không:"],
  });
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 42,
    formatOverride: "B_hook_board",
    sceneCount: 8,
    scriptHook: "Bi sắt hay lông rơi trước?",
  } as any);
  assert.ok(plan, "buildDesignPlan phải trả plan cho fixture Vacuum");
  return { brief, plan };
}

const ICE_CLAIMS = [
  "ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³; Mạng liên kết hydro mở rộng thể tích khi đông đặc.",
  "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi. (Trực giác: rắn thường đặc hơn lỏng → chìm; Nhưng đá viên nổi — mâu thuẫn?).",
  "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn. (ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0; Mạng H-bond dạng mở → thể tích tăng khi đông).",
  "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này. (Băng mặt hồ = lớp cách nhiệt tự nhiên; Nước đặc nhất quanh ≈ 4°C chìm xuống đáy).",
];

function icePlan(): { brief: any; plan: any } {
  const brief = briefFixture({
    jobId: "m811_job_1797653688404_a204c4",
    topic: "Ice Floats Why Quiz",
    domain: "chemistry",
    subdomain: "ice_floats_quiz",
    learningObjective:
      "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?: Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
    coreIdea: ICE_CLAIMS[0]!,
    claims: ICE_CLAIMS,
    misconceptions: ["Vì sao băng nổi?"],
  });
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 42,
    formatOverride: "B_hook_board",
    sceneCount: 8,
    scriptHook: "Vì sao băng nổi?",
  } as any);
  assert.ok(plan, "buildDesignPlan phải trả plan cho fixture băng nổi");
  return { brief, plan };
}

const qaCodes = (qa: any): string[] => qa.issues.map((i: any) => i.code);

/** QA băng nổi với số đo frame của artifact a204c4 (sceneDelta=11.62,
 *  stageOccupancy=0.938, eyePath pathLength=0.019/1 zone). */
function iceQa(mosaic: boolean): any {
  const { brief, plan } = icePlan();
  return buildQaReport({
    jobId: brief.jobId,
    topicBrief: brief,
    designPlan: plan,
    designPlanValidation: validateDesignPlan(plan, brief),
    durationSec: 42,
    targetDurationSec: 42,
    visualFrameQa: {
      status: mosaic ? "WARN" : "PASS",
      openingNotBlack: true,
      scenesVisuallyDistinct: true,
      placeholderMosaic: mosaic,
      saturatedBoardFraction: mosaic ? 0.6 : 0.1,
      stageOccupancyFraction: 0.938,
      motionDetected: true,
      avgSceneDelta: 11.62,
      eyePath: {
        pathLength: 0.019,
        distinctZones: 1,
        sceneCentroids: Array(8).fill({ x: 0.462, y: 0.485 }),
      },
    } as any,
  });
}

describe("audit QA làn C Vacuum 187e6d + băng nổi a204c4", () => {
  it("caption tiền tố vai trò cụt đã chặn tận gốc; bottom-spec còn GAP 2/3", () => {
    // Objective của artifact 187e6d scene 1/2/3 -> cue đáy quan sát trên frame.
    const observed: Array<{ objective: string; truncatedCue: string }> = [
      {
        objective: "Cơ chế nhân quả: Không khí cản lông vũ",
        truncatedCue: "Cơ chế nhân quả: Không khí",
      },
      {
        objective: "Biến đổi tiếp theo: Hút sạch không khí thả hai vật",
        truncatedCue: "Biến đổi tiếp theo:",
      },
      {
        objective: "Điều kiện quyết định: Khối lượng ở cả hai vế",
        truncatedCue: "Điều kiện quyết định:",
      },
    ];
    for (const { objective, truncatedCue } of observed) {
      // Nguồn sinh đã sửa: karaoke không còn sinh cue cụt tiền tố vai trò.
      assert.ok(
        !splitKaraokeCaptionChunks(objective).includes(truncatedCue),
        `karaoke còn sinh cue cụt "${truncatedCue}": ${splitKaraokeCaptionChunks(objective).join(" | ")}`
      );
      assert.equal(isCaptionChunkFragment(truncatedCue), true, truncatedCue);
      assert.ok(
        auditCaptionCueFragments([{ text: truncatedCue }]).length > 0,
        truncatedCue
      );
    }
    // GAP còn lại: bottom-caption spec đứng riêng chỉ chặn cue tiền tố
    // trần "Biến đổi tiếp theo:", hai cue còn lại lọt.
    const bottomCodes = (text: string) =>
      buildBottomCaptionSpec({ text }).warnings.map((w) => w.code);
    assert.ok(bottomCodes("Biến đổi tiếp theo:").includes("BOTTOM_CAPTION_FRAGMENT"));
    assert.ok(!bottomCodes("Cơ chế nhân quả: Không khí").includes("BOTTOM_CAPTION_FRAGMENT"));
    assert.ok(!bottomCodes("Điều kiện quyết định:").includes("BOTTOM_CAPTION_FRAGMENT"));
    // Plan mang cue cụt bị validator chặn CAPTION_ROLE_PREFIX.
    const { brief, plan } = vacuumPlan();
    const broken = structuredClone(plan);
    broken.scenes[1].captionCues = [
      { ...broken.scenes[1].captionCues[0], text: "Cơ chế nhân quả: Không khí" },
    ];
    broken.scenes[3].captionCues = [
      { ...broken.scenes[3].captionCues[0], text: "Điều kiện quyết định:" },
    ];
    const validation = validateDesignPlan(broken, brief);
    assert.equal(validation.gate, "blocked", validation.errors.join("; "));
    assert.ok(
      validation.errors.some((e: string) => e.startsWith("CAPTION_ROLE_PREFIX")),
      validation.errors.join("; ")
    );
  });

  it("GAP băng nổi layout lặp 8/8: QA không issue lặp, bỏ mosaic là hết error", () => {
    const { plan } = icePlan();
    assert.equal(plan.scenes.length, 8);
    assert.ok(
      plan.scenes.every((s: any) => s.visual.mechanism.primitive === "ice_floats"),
      plan.scenes.map((s: any) => s.visual.mechanism.primitive).join(",")
    );
    const elementSets = new Set(
      plan.scenes.map((s: any) => JSON.stringify(s.visual.mechanism.elements))
    );
    assert.ok(elementSets.size <= 3, `chỉ ${elementSets.size} biến thể tập element / 8 scene`);
    const qa = iceQa(false);
    for (const code of ["VISUAL_REPEATED_ACROSS_CLAIMS", "SCENE_REPEATED"]) {
      assert.ok(!qaCodes(qa).includes(code), `${code} bất ngờ xuất hiện: ${qaCodes(qa).join(",")}`);
    }
    // GAP: layout y hệt mọi frame nhưng không issue error/critical nào
    // (EYE_PATH_STATIC chỉ warning) — mosaic là blocker duy nhất.
    assert.deepEqual(
      qa.issues.filter((i: any) => i.severity === "error" || i.severity === "critical"),
      [],
      qaCodes(qa).join(",")
    );
  });

  it("GAP băng nổi payoff số lộ sớm trên bề mặt renderer, cổng plan không thấy", () => {
    const { plan } = icePlan();
    assert.equal(plan.payoff.atSec, 32);
    // Bề mặt chữ quan sát trên qa_frames_tiktok của a204c4, trước payoff.
    const renderedSurfaces: Array<{ atSec: number; surface: string; text: string }> = [
      { atSec: 0.5, surface: "KEY line đáy", text: "KEY: ρ_băng = 0.917 g/cm³ < ρ_nước = 1.000 g/cm³" },
      {
        atSec: 15.5,
        surface: "headline",
        text: "Đáp án: mạng H-bond làm băng 'rỗng' hơn — ρ băng = 0.917 g/cm³ < ρ nước lỏng ≈ 1.0",
      },
      { atSec: 15.5, surface: "caption stage", text: "Băng 0,917 < nước 1,000 g/cm³" },
    ];
    for (const s of renderedSurfaces) {
      assert.ok(s.atSec < plan.payoff.atSec, `${s.surface} tại ${s.atSec}s`);
      assert.match(s.text, /0[.,]917/, s.surface);
    }
    // GAP: cổng stat-leak chỉ quét DesignPlan nên sạch, QA không
    // PAYOFF_STAT_LEAK dù số payoff lộ từ giây đầu trên frame thật.
    assert.deepEqual(payoffStatLeaks(plan), []);
    assert.ok(!qaCodes(iceQa(true)).includes("PAYOFF_STAT_LEAK"));
  });

  it("băng nổi mosaic đã chặn: VISUAL_PLACEHOLDER_MOSAIC critical, decision fail", () => {
    const qa = iceQa(true);
    const mosaic = qa.issues.find((i: any) => i.code === "VISUAL_PLACEHOLDER_MOSAIC");
    assert.ok(mosaic, `QA phải ra VISUAL_PLACEHOLDER_MOSAIC: ${qaCodes(qa).join(",")}`);
    assert.equal(mosaic.severity, "critical");
    assert.equal(qa.decision, "fail");
    assert.notEqual(qa.decision, "publishable");
  });

  it("GAP băng nổi headline dày: density từ plan 100/pass, headline thật vẫn pass", () => {
    const { plan } = icePlan();
    // Headline renderer quan sát trên frame a204c4 (3 dòng chữ nhỏ).
    const headlines = [
      "Vì sao băng nổi?",
      "Thử thách 2 giây: Vì sao cục đá nổi trên nước? — Nhưng đá viên nổi — mâu thuẫn?",
      "Thử thách 2 giây: Vì sao cục đá nổi trên nước? — Nhưng đá viên nổi — mâu thuẫn?",
      "Thử thách 2 giây: Vì sao cục đá nổi trên nước? — Bạn đoán: không khí trong băng, hay cấu trúc phân tử?",
      "Thử thách 2 giây: Vì sao cục đá nổi trên nước? — Bạn đoán: không khí trong băng, hay cấu trúc phân tử?",
      "Đáp án: mạng H-bond làm băng 'rỗng' hơn — ρ băng = 0.917 g/cm³ < ρ nước lỏng ≈ 1.0",
      "Đáp án: mạng H-bond làm băng 'rỗng' hơn — ρ băng = 0.917 g/cm³ < ρ nước lỏng ≈ 1.0",
      "Đời thường: hồ đóng băng từ trên xuống — Nước đặc nhất quanh ≈ 4°C chìm xuống đáy",
    ];
    // GAP 1: input từ plan không có headline renderer (scene >0 null)
    // nên gate mù bệnh này: điểm tuyệt đối.
    const fromPlan = evaluateVisualDensityGate(
      visualDensityInputFromPlan({ plan, stageOccupancyFraction: 0.938 })
    );
    assert.equal(fromPlan.score, 100);
    assert.equal(fromPlan.grade, "pass");
    assert.deepEqual(fromPlan.issues, []);
    // GAP 2: truyền headline thật thì có HEADLINE_TRUNCATED error nhiều
    // scene nhưng grade vẫn pass và không cap điểm tổng.
    const withHeadlines = evaluateVisualDensityGate(
      visualDensityInputFromPlan({
        plan,
        stageOccupancyFraction: 0.938,
        headlinesPerScene: headlines,
      })
    );
    const truncated = withHeadlines.issues.filter(
      (i) => i.code === "HEADLINE_TRUNCATED" && i.severity === "error"
    );
    assert.ok(truncated.length >= 3, withHeadlines.issues.map((i) => i.code).join(","));
    assert.equal(withHeadlines.grade, "pass");
    assert.equal(withHeadlines.suggestedOverallCap, null);
    // GAP 3: gate mật độ chưa nối vào QA — QA băng nổi không mã density nào.
    assert.ok(
      !qaCodes(iceQa(true)).some((c) => /TEXT_DENSITY|HEADLINE|LABEL_COUNT/.test(c)),
      qaCodes(iceQa(true)).join(",")
    );
  });
});
