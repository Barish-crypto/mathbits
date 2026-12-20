/**
 * Băng nổi (Vì sao băng nổi?) builder: payoff mệnh đề trọn có số mật
 * độ, objective/headline trọn nghĩa đúng ngữ cảnh, primitive
 * ice_floats + graph pictogram băng/cá/hồ thắng lattice chấm, cover
 * không lộ payoff, caption đăng có hook chủ đề.
 * Artifact bệnh: m811_job_1797651148918_7c9b54.
 * Làn B (artifact m811_job_1797653688404_a204c4): thứ tự stage thân
 * bài cận băng -> mặt cắt phần chìm -> mạng hydro -> cá -> so mật độ
 * -> payoff, số mật độ không lộ trước mốc payoff.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildQaReport } from "./qaReport.js";
import { isIceFloatsRelevant } from "./sceneGraph.js";
import type { TopicBrief } from "./topicBrief.js";

const ICE_CLAIMS = [
  "ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³; Mạng liên kết hydro mở rộng thể tích khi đông đặc.",
  "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi. (Trực giác: rắn thường đặc hơn lỏng → chìm; Nhưng đá viên nổi — mâu thuẫn?).",
  "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn. (ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0; Mạng H-bond dạng mở → thể tích tăng khi đông).",
  "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này. (Băng mặt hồ = lớp cách nhiệt tự nhiên; Nước đặc nhất quanh ≈ 4°C chìm xuống đáy).",
];

function iceBrief(): TopicBrief {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "m811_job_1797651148918_7c9b54",
    rawTopic: "Ice Floats Why Quiz",
    normalizedTopic: "Ice Floats Why Quiz",
    language: "vi",
    intent: "quiz",
    domain: "chemistry",
    subdomain: "ice_floats_quiz",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective:
      "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?: Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
    coreIdea: ICE_CLAIMS[0],
    claims: ICE_CLAIMS.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: ["Vì sao băng nổi?"],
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
  } as unknown as TopicBrief;
}

function icePlan() {
  const brief = iceBrief();
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 42,
    formatOverride: "B_hook_board",
    sceneCount: 8,
    scriptHook: "Vì sao băng nổi?",
  } as Parameters<typeof buildDesignPlan>[0]);
  assert.ok(plan, "buildDesignPlan phải trả plan băng nổi");
  return { brief, plan };
}

describe("ice-floats builder", () => {
  it("nhận diện họ băng nổi, không hijack cá vàng/sao băng", () => {
    assert.equal(isIceFloatsRelevant("vi sao bang noi tren mat ho"), true);
    assert.equal(isIceFloatsRelevant("cuc bang noi tren mat nuoc"), true);
    assert.equal(isIceFloatsRelevant("ca vang co tri nho 3 giay"), false);
    assert.equal(isIceFloatsRelevant("sao bang bay qua bau troi"), false);
  });

  it("hook/payoff/cover/caption trọn, không lộ payoff", () => {
    const { plan } = icePlan();
    assert.equal(plan.hook.text, "Vì sao băng nổi?");
    assert.match(plan.payoff.text, /Băng nhẹ hơn nước lỏng/);
    assert.match(plan.payoff.text, /0,917 g\/cm³/);
    assert.match(plan.payoff.text, /1,000 g\/cm³/);
    assert.match(plan.payoff.text, /nên băng nổi trên mặt nước/);
    assert.equal(plan.cover.title, "Băng nổi trên mặt hồ");
    assert.equal(plan.cover.subtitle, "Đoán trước khi xem đáp án");
    assert.ok(!/hydro|0,917|mật độ/i.test(plan.cover.subtitle));
    const heroIds = (plan.cover.hero?.pictograms ?? []).map((p: any) => p.icon);
    for (const id of ["ice", "lake", "fish"]) {
      assert.ok(heroIds.includes(id), `hero thiếu ${id}: ${heroIds.join(",")}`);
    }
    assert.match(plan.captionPost.text, /^Vì sao băng nổi\?/);
    assert.match(plan.captionPost.text, /cá vẫn bơi dưới lớp băng/i);
    assert.match(plan.captionPost.text, /comment/i);
  });

  it("mọi scene primitive ice_floats, graph có băng/lớp băng/hồ/cá, objective trọn", () => {
    const { brief, plan } = icePlan();
    assert.equal(plan.scenes.length, 8);
    for (const scene of plan.scenes) {
      assert.equal(scene.visual.mechanism?.primitive, "ice_floats",
        `scene ${scene.sceneIndex}`);
      const roles = (scene.visual.mechanism?.graph?.nodes ?? [])
        .map((n: any) => n.role);
      for (const role of ["lake_water", "floating_ice", "fish_under_ice"]) {
        assert.ok(roles.includes(role),
          `scene ${scene.sceneIndex} thiếu ${role}: ${roles.join(",")}`);
      }
      assert.ok(
        roles.includes("ice_sheet") || roles.includes("insulating_layer"),
        `scene ${scene.sceneIndex} thiếu lớp băng: ${roles.join(",")}`
      );
      assert.ok(!/Kết hydro mở rộng|mở rộng thể$|chìm trong chính/.test(scene.objective),
        `objective mảnh scene ${scene.sceneIndex}: ${scene.objective}`);
      for (const event of scene.visual.events ?? []) {
        assert.ok(!/^Đối chiếu .* với mốc trước$/.test(event.label),
          `event template scene ${scene.sceneIndex}: ${event.label}`);
      }
    }
    const objectives = plan.scenes.map((s) => s.objective);
    assert.ok(objectives.some((o) => /So mật độ băng với nước/.test(o)), objectives.join(" | "));
    assert.ok(objectives.some((o) => /Mạng hydro mở/.test(o)), objectives.join(" | "));
    assert.ok(objectives.some((o) => /Rắn thường chìm, băng thì nổi/.test(o)), objectives.join(" | "));
    assert.ok(objectives.some((o) => /Cá sống dưới lớp băng/.test(o)), objectives.join(" | "));
    assert.ok(objectives.some((o) => o === "Băng nhẹ hơn nước nên nổi"), objectives.join(" | "));
    const validation = validateDesignPlan(plan, brief);
    assert.equal(validation.gate, "proceed", validation.errors.join("; "));
    const qa = buildQaReport({
      jobId: brief.jobId,
      topicBrief: brief,
      designPlan: plan,
      designPlanValidation: validation,
      durationSec: 42,
      targetDurationSec: 42,
    });
    const codes = qa.issues.map((i: any) => i.code);
    for (const code of ["PAYOFF_NOT_PROPOSITION", "PAYOFF_OBJECTIVE_FRAGMENT"]) {
      assert.ok(!codes.includes(code), `${code} còn: ${codes.join(",")}`);
    }
  });

  it("làn B: objective theo stage, số mật độ chỉ từ scene payoff", () => {
    const { plan } = icePlan();
    const objectives = plan.scenes.map((s) => s.objective);
    assert.deepEqual(objectives, [
      "Vì sao băng nổi",
      "Hiểu lầm thường gặp: Rắn thường chìm, băng thì nổi",
      "Mặt cắt: Phần chìm dưới mặt nước",
      "Cơ chế nhân quả: Mạng hydro mở, nhiều khoảng trống",
      "Ví dụ cụ thể: Cá sống dưới lớp băng",
      "Con số có nguồn: So mật độ băng với nước",
      "Băng nhẹ hơn nước nên nổi",
      "Bạn đoán sao? Chọn A hay B nhé",
    ]);
    const payoffIdx = plan.scenes.findIndex(
      (s) => s.startSec >= plan.payoff.atSec - 0.01);
    assert.equal(payoffIdx, 6);
    for (const scene of plan.scenes.slice(0, payoffIdx)) {
      const shown = [
        scene.objective,
        ...(scene.captionCues ?? []).map((c: any) => c.text),
        ...(scene.visual.labels ?? []),
        ...(scene.visual.onScreenText ?? []),
        ...(scene.visual.events ?? []).map((e: any) => e.label),
        scene.visual.mechanism?.process ?? "",
      ].join(" | ");
      assert.ok(!/0[.,]917|1[.,]000/.test(shown),
        `scene ${scene.sceneIndex} lộ số mật độ: ${shown}`);
    }
    const payoffShown = [
      ...(plan.scenes[payoffIdx]!.visual.labels ?? []),
      ...(plan.scenes[payoffIdx]!.visual.onScreenText ?? []),
    ].join(" | ");
    assert.match(payoffShown, /0,917/);
    // Process khớp stage: mặt cắt nói phần chìm, mạng nói khoảng trống.
    assert.match(plan.scenes[2]!.visual.mechanism!.process, /phần chìm/);
    assert.match(plan.scenes[3]!.visual.mechanism!.process,
      /mạng liên kết hydro|khoảng trống/);
  });
});
