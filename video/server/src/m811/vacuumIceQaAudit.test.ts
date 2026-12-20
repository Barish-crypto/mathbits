/**
 * Audit QA hai họ Vacuum + băng nổi (làn audit, chỉ thêm test):
 * - Vacuum job m811_job_1797650873964_23273b (42s/8 scene, QA artifact
 *   fail 90/100 vì VISUAL_PLACEHOLDER_MOSAIC critical).
 * - Băng nổi job m811_job_1797651148918_7c9b54 (42s/8 scene, QA artifact
 *   repair 91/100, PAYOFF_NOT_PROPOSITION + PAYOFF_OBJECTIVE_FRAGMENT).
 *
 * Artifact nằm trong data/ bị gitignore nên fixture brief embed tại đây;
 * buildDesignPlan hiện tại tự sinh lại đúng bề mặt bệnh của hai artifact
 * (objective/caption/payoff/cover/captionPost khớp từng chữ), test ghim
 * qua API validator/QA/packaging hiện có, không đọc file artifact.
 *
 * Kết quả audit trên code hiện tại:
 * - ĐÃ CHẶN: VISUAL_PLACEHOLDER_MOSAIC (critical, decision fail) và
 *   PAYOFF_NOT_PROPOSITION/PAYOFF_OBJECTIVE_FRAGMENT ở tầng QA băng nổi
 *   (error, decision không publishable) — assert chặn cứng.
 * - Băng nổi GAP 3/4/5 đã sửa tận gốc (builder payoff/cover/caption +
 *   cổng validator/packaging/QA): test dưới assert plan tốt sạch và
 *   plan bệnh mutate tay bị chặn.
 * - CỔNG CÒN THIẾU Vacuum (test ghi GAP, assert trạng thái hiện tại để
 *   suite xanh; làn sửa xong phải lật assert GAP thành assert chặn):
 *   1. Caption fragment Vacuum: payoff scene vỡ "Lông vũ và búa" (cụm
 *      danh từ trần) + "Chạm đất cùng lúc" (vị ngữ không chủ ngữ);
 *      chunkCaption tự tách vậy, isCaptionChunkFragment/auditCaptionCue
 *      Fragments/validateDesignPlan/QA đều không bắt.
 *   2. Objective sai ngữ cảnh Vacuum: scene 5 (26-32s, ngay trước payoff
 *      32s, sau scene "Hút sạch không khí") objective+caption "Bi sắt
 *      chạm đất trước" không có qualifier "trong không khí" — đọc như
 *      đáp án chân không, ngược payoff; không cổng nào bắt.
 *   3. (Đã sửa) Băng nổi cover lộ payoff: subtitle tiền tố payoff bị
 *      COVER_SUBTITLE_PAYOFF_LEAK chặn; builder subtitle thách đoán.
 *   4. (Đã sửa) Băng nổi caption thiếu hook: câu hỏi comment chung bị
 *      CAPTION_HOOK_MISSING_TOPIC chặn; builder caption có hook chủ đề.
 *   5. (Đã sửa) Validator lệch QA: stat mật độ g/cm³ vào regex nên
 *      validator chặn PAYOFF_NOT_PROPOSITION như QA.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  isCaptionChunkFragment,
  validateDesignPlan,
} from "./designPlan.js";
import { buildQaReport } from "./qaReport.js";
import {
  validateCaptionHook,
  validateDesignPlanPackaging,
} from "./postPackage.js";
import { auditCaptionCueFragments } from "../m89/videoLocalization.js";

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
    jobId: "m811_job_1797650873964_23273b",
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
    scriptHook: "Búa hay lông rơi trước?",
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
    jobId: "m811_job_1797651148918_7c9b54",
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

describe("audit QA Vacuum + băng nổi (job 23273b / 7c9b54)", () => {
  it("Vacuum: VISUAL_PLACEHOLDER_MOSAIC đã chặn critical, không publishable", () => {
    const { brief, plan } = vacuumPlan();
    // Giá trị đo trên artifact: saturatedBoardFraction=0.492, QA fail 90.
    const qa = buildQaReport({
      jobId: brief.jobId,
      topicBrief: brief,
      designPlan: plan,
      designPlanValidation: validateDesignPlan(plan, brief),
      durationSec: 42,
      targetDurationSec: 42,
      visualFrameQa: {
        status: "PASS",
        openingNotBlack: true,
        scenesVisuallyDistinct: true,
        placeholderMosaic: true,
        saturatedBoardFraction: 0.492,
        stageOccupancyFraction: 0.5,
        motionDetected: true,
      } as any,
    });
    const mosaic = qa.issues.find((i: any) => i.code === "VISUAL_PLACEHOLDER_MOSAIC");
    assert.ok(mosaic, `QA phải ra VISUAL_PLACEHOLDER_MOSAIC: ${qaCodes(qa).join(",")}`);
    assert.equal(mosaic.severity, "critical");
    assert.equal(qa.decision, "fail");
    assert.notEqual(qa.decision, "publishable");
  });

  it("Vacuum caption fragment đã sửa: cue kết quả trọn câu, fragment bị chặn", () => {
    const { brief, plan } = vacuumPlan();
    const payoffScene = plan.scenes.find(
      (s: any) => plan.payoff.atSec >= s.startSec && plan.payoff.atSec < s.endSec
    );
    assert.ok(payoffScene, "có scene payoff");
    // Kết quả chạm đất hiện trước giải thích a = g ở scene kế tiếp.
    assert.equal(payoffScene.sceneIndex, 5);
    assert.equal(plan.payoff.atSec, 26);
    assert.deepEqual(
      payoffScene.captionCues.map((c: any) => c.text),
      ["Lông và búa chạm đất cùng lúc"]
    );
    assert.deepEqual(chunkCaption("Lông vũ và búa chạm đất cùng lúc."), [
      "Lông vũ và búa chạm đất cùng lúc.",
    ]);
    assert.equal(isCaptionChunkFragment("Lông vũ và búa"), true);
    assert.deepEqual(
      auditCaptionCueFragments(
        plan.scenes.flatMap((s: any) => s.captionCues.map((c: any) => ({ text: c.text })))
      ),
      []
    );
    assert.ok(
      auditCaptionCueFragments([{ text: "Lông vũ và búa" }]).length > 0,
      "audit phải bắt cụm danh từ trần"
    );
    const validation = validateDesignPlan(plan, brief);
    assert.equal(validation.gate, "proceed", validation.errors.join("; "));
    // Plan bị sửa tay thành fragment cũ phải bị validator chặn.
    const broken = structuredClone(plan);
    broken.scenes[5].captionCues = [
      { ...broken.scenes[5].captionCues[0], text: "Lông vũ và búa" },
    ];
    const brokenValidation = validateDesignPlan(broken, brief);
    assert.ok(
      brokenValidation.errors.some((e: string) => /CAPTION_CHUNK_FRAGMENT/.test(e)),
      brokenValidation.errors.join("; ")
    );
    // Scene giải thích sau kết quả mới chứa a = g.
    const explanation = plan.scenes[6];
    assert.match(explanation.objective, /a = g/);
    assert.ok(
      !/a = g|tự triệt tiêu/.test(
        `${payoffScene.objective} ${payoffScene.captionCues.map((c: any) => c.text).join(" ")}`
      ),
      "scene kết quả không chứa công thức giải thích"
    );
  });

  it("Vacuum objective đúng ngữ cảnh: không còn 'Bi sắt chạm đất trước' trần trước payoff", () => {
    const { brief, plan } = vacuumPlan();
    assert.ok(
      !plan.scenes.some(
        (s: any) => s.objective === "Ví dụ cụ thể: Bi sắt chạm đất trước"
      ),
      plan.scenes.map((s: any) => s.objective).join(" | ")
    );
    // Scene ngay trước kết quả là câu hỏi chờ chạm đất, không đáp án ngược.
    assert.match(plan.scenes[4].objective, /Vật nào chạm đất trước\?/);
    assert.equal(plan.scenes[5].startSec, plan.payoff.atSec);
    const validation = validateDesignPlan(plan, brief);
    assert.equal(validation.gate, "proceed", validation.errors.join("; "));
    // Objective thiếu qualifier bị cổng OBJECTIVE_WRONG_CONTEXT chặn.
    const broken = structuredClone(plan);
    broken.scenes[4].objective = "Ví dụ cụ thể: Bi sắt chạm đất trước";
    broken.scenes[4].captionCues = [
      { ...broken.scenes[4].captionCues[0], text: "Bi sắt chạm đất trước" },
    ];
    const brokenValidation = validateDesignPlan(broken, brief);
    assert.ok(
      brokenValidation.errors.some((e: string) => /OBJECTIVE_WRONG_CONTEXT/.test(e)),
      brokenValidation.errors.join("; ")
    );
  });

  it("băng nổi: payoff mệnh đề trọn, QA sạch PAYOFF_*; payoff bệnh bị chặn", () => {
    const { brief, plan } = icePlan();
    assert.match(plan.payoff.text, /Băng nhẹ hơn nước lỏng/);
    assert.match(plan.payoff.text, /0,917 g\/cm³/);
    assert.match(plan.payoff.text, /1,000 g\/cm³/);
    assert.match(plan.payoff.text, /nên băng nổi/);
    const qa = buildQaReport({
      jobId: brief.jobId,
      topicBrief: brief,
      designPlan: plan,
      designPlanValidation: validateDesignPlan(plan, brief),
      durationSec: 42,
      targetDurationSec: 42,
    });
    for (const code of ["PAYOFF_NOT_PROPOSITION", "PAYOFF_OBJECTIVE_FRAGMENT"]) {
      assert.ok(!qaCodes(qa).includes(code), `${code} còn ở plan tốt: ${qaCodes(qa).join(",")}`);
    }
    // Plan bệnh của artifact vẫn bị QA chặn cứng hai mã trên.
    const bad = structuredClone(plan);
    bad.payoff.text = "Mạng liên kết hydro mở rộng thể tích khi đông đặc.";
    bad.payoffEarly.text = bad.payoff.text;
    const badQa = buildQaReport({
      jobId: brief.jobId,
      topicBrief: brief,
      designPlan: bad,
      designPlanValidation: validateDesignPlan(bad, brief),
      durationSec: 42,
      targetDurationSec: 42,
    });
    for (const code of ["PAYOFF_NOT_PROPOSITION", "PAYOFF_OBJECTIVE_FRAGMENT"]) {
      const issue = badQa.issues.find((i: any) => i.code === code);
      assert.ok(issue, `QA phải ra ${code}: ${qaCodes(badQa).join(",")}`);
      assert.equal(issue.severity, "error", code);
    }
    assert.notEqual(badQa.decision, "publishable");
  });

  it("băng nổi validator khớp QA: stat g/cm³ chặn PAYOFF_NOT_PROPOSITION", () => {
    const { brief, plan } = icePlan();
    const validation = validateDesignPlan(plan, brief);
    assert.equal(validation.gate, "proceed", validation.errors.join("; "));
    assert.ok(
      !validation.errors.some((e: string) => e.startsWith("PAYOFF_NOT_PROPOSITION")),
      validation.errors.join("; ")
    );
    const bad = structuredClone(plan);
    bad.payoff.text = "Mạng liên kết hydro mở rộng thể tích khi đông đặc.";
    bad.payoffEarly.text = bad.payoff.text;
    const badValidation = validateDesignPlan(bad, brief);
    assert.equal(badValidation.gate, "blocked", badValidation.errors.join("; "));
    assert.ok(
      badValidation.errors.some((e: string) => e.startsWith("PAYOFF_NOT_PROPOSITION")),
      badValidation.errors.join("; ")
    );
  });

  it("băng nổi cover không lộ payoff; subtitle tiền tố payoff bị chặn", () => {
    const { brief, plan } = icePlan();
    assert.equal(plan.cover.title, "Băng nổi trên mặt hồ");
    assert.equal(plan.cover.subtitle, "Đoán trước khi xem đáp án");
    assert.ok(!/hydro|0,917|mật độ/i.test(plan.cover.subtitle));
    const packaging = validateDesignPlanPackaging(plan, { locale: "vi" });
    assert.ok(
      !packaging.some((i) => /COVER.*PAYOFF/.test(i.code)),
      packaging.map((i) => `${i.severity}:${i.code}`).join(",")
    );
    assert.equal(validateDesignPlan(plan, brief).gate, "proceed");
    const bad = structuredClone(plan);
    bad.payoff.text = "Mạng liên kết hydro mở rộng thể tích khi đông đặc.";
    bad.cover.subtitle = "Mạng liên kết hydro mở rộng thể tích";
    const badPackaging = validateDesignPlanPackaging(bad, { locale: "vi" });
    assert.ok(
      badPackaging.some((i) => i.code === "COVER_SUBTITLE_PAYOFF_LEAK" && i.severity === "error"),
      badPackaging.map((i) => `${i.severity}:${i.code}`).join(",")
    );
  });

  it("băng nổi caption có hook chủ đề; caption comment chung bị chặn", () => {
    const { plan } = icePlan();
    assert.match(plan.captionPost.text, /^Vì sao băng nổi\?/);
    assert.match(plan.captionPost.text, /cá vẫn bơi dưới lớp băng/i);
    assert.equal(plan.hook.text, "Vì sao băng nổi?");
    assert.deepEqual(
      validateCaptionHook({
        caption: plan.captionPost.text,
        coverTitle: plan.cover.title,
        hook: plan.hook.text,
      }),
      []
    );
    const packaging = validateDesignPlanPackaging(plan, { locale: "vi" });
    assert.ok(
      !packaging.some((i) => i.severity === "error" && /CAPTION.*HOOK/.test(i.code)),
      packaging.map((i) => `${i.severity}:${i.code}`).join(",")
    );
    const bad = structuredClone(plan);
    bad.captionPost.text = "Đáp án của bạn là gì? Comment nhé";
    assert.ok(
      validateCaptionHook({
        caption: bad.captionPost.text,
        coverTitle: bad.cover.title,
        hook: bad.hook.text,
      }).some((i) => i.code === "CAPTION_HOOK_MISSING_TOPIC" && i.severity === "error")
    );
    const badPackaging = validateDesignPlanPackaging(bad, { locale: "vi" });
    assert.ok(
      badPackaging.some((i) => i.code === "CAPTION_HOOK_MISSING_TOPIC" && i.severity === "error"),
      badPackaging.map((i) => `${i.severity}:${i.code}`).join(",")
    );
  });
});
