/**
 * Làn A builder cap: myth đơn giản CÓ THOẠI (ice_floats, vacuum_fall)
 * không phình 90s/15 scene xoay vòng claim như explainer dài. Trần như
 * music-only nhưng sàn 35s: 35-45s, tối đa 8 scene, payoff một lần ở
 * mốc payoff, narration từng scene duy nhất (không lặp câu claim) và
 * mật độ thoại vừa nhịp ngắn (tổng <=2,6 từ/s, mỗi scene <=3,05 từ/s).
 * Duration/scene tường minh ngắn hơn trần vẫn được giữ; chủ đề thoại
 * khác hai họ này không bị cap theo.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";

const VACUUM_CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

const ICE_CLAIMS = [
  "ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³; Mạng liên kết hydro mở rộng thể tích khi đông đặc.",
  "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi. (Trực giác: rắn thường đặc hơn lỏng → chìm; Nhưng đá viên nổi — mâu thuẫn?).",
  "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn. (ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0; Mạng H-bond dạng mở → thể tích tăng khi đông).",
  "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này. (Băng mặt hồ = lớp cách nhiệt tự nhiên; Nước đặc nhất quanh ≈ 4°C chìm xuống đáy).",
];

function briefFixture(topic: string, subdomain: string, claims: string[],
  learningObjective: string, misconception: string): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: `job_cap_${subdomain}`,
    rawTopic: topic,
    normalizedTopic: topic,
    language: "vi",
    intent: "quiz",
    domain: "physics",
    subdomain,
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective,
    coreIdea: claims[0],
    claims: claims.map((text, i) => ({
      claimId: `claim_${i + 1}`,
      text,
      kind: i % 2 === 0 ? "quantity" : "mechanism",
      verifiability: "canonical",
      evidenceRef: "research_checks:curated_stem_verified",
      confidence: 0.84,
      mustShowOnScreen: i === 0,
    })),
    misconceptions: [misconception],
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

const CASES = [
  {
    name: "vacuum_fall",
    hook: "Bi sắt hay lông rơi trước?",
    brief: () => briefFixture(
      "Vacuum Fall Feather vs Hammer Quiz", "vacuum_fall_quiz", VACUUM_CLAIMS,
      "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
      "Bi sắt & lông vũ trong chân không:"
    ),
  },
  {
    name: "ice_floats",
    hook: "Vì sao băng nổi?",
    brief: () => briefFixture(
      "Ice Floats Why Quiz", "ice_floats_quiz", ICE_CLAIMS,
      "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?: Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
      "Vì sao băng nổi?"
    ),
  },
];

const wordCount = (text: string): number =>
  text.split(/\s+/).filter(Boolean).length;

function voicePlan(brief: any, hook: string, cfg: Record<string, unknown>): any {
  const plan = buildDesignPlan({
    brief,
    formatOverride: "C_explainer_voice",
    scriptHook: hook,
    ...cfg,
  } as any);
  assert.ok(plan, "buildDesignPlan phải trả plan");
  return plan;
}

describe("simple myth voice cap (làn A)", () => {
  for (const { name, hook, brief: makeBrief } of CASES) {
    it(`${name}: 90s/15 scene và mặc định đều rút 35-45s/8 scene, validator proceed`, () => {
      for (const cfg of [
        { durationTargetSec: 90, sceneCount: 15 },
        { durationTargetSec: 90 },
        { durationTargetSec: 60, sceneCount: 12 },
        {},
      ]) {
        const brief = makeBrief();
        const plan = voicePlan(brief, hook, cfg);
        assert.equal(plan.format, "C_explainer_voice");
        assert.ok(plan.durationTargetSec >= 35 && plan.durationTargetSec <= 45,
          `${name} ${JSON.stringify(cfg)} duration=${plan.durationTargetSec}`);
        assert.equal(plan.scenes.length, 8,
          `${name} ${JSON.stringify(cfg)} scenes=${plan.scenes.length}`);
        assert.equal(plan.scenes.at(-1).endSec, plan.durationTargetSec);
        const validation = validateDesignPlan(plan, brief);
        assert.equal(validation.gate, "proceed",
          `${name} ${JSON.stringify(cfg)}: ${validation.errors.join("; ")}`);
      }
    });

    it(`${name}: narration duy nhất từng câu, mật độ thoại vừa nhịp ngắn`, () => {
      const brief = makeBrief();
      const plan = voicePlan(brief, hook, { durationTargetSec: 90, sceneCount: 15 });
      const narrations = plan.scenes.map((s: any) => s.narration ?? "");
      assert.ok(narrations.every((n: string) => n.length > 0), narrations.join(" | "));
      assert.equal(new Set(narrations).size, narrations.length,
        narrations.join(" | "));
      // Không lặp nguyên câu claim ở scene sau (xoay vòng claim cũ).
      const sentences = narrations.flatMap((n: string) =>
        n.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean));
      assert.equal(new Set(sentences).size, sentences.length,
        sentences.join(" | "));
      const totalWords = narrations.reduce(
        (sum: number, n: string) => sum + wordCount(n), 0);
      assert.ok(totalWords / plan.durationTargetSec <= 2.6,
        `${name} ${totalWords} từ/${plan.durationTargetSec}s`);
      for (const scene of plan.scenes) {
        const wps = wordCount(scene.narration) / (scene.endSec - scene.startSec);
        assert.ok(wps <= 3.05,
          `${name} scene ${scene.sceneIndex} ${wps.toFixed(2)} từ/s: ${scene.narration}`);
      }
    });
  }

  it("vacuum_fall: payoff chạm đất một lần đúng mốc, giải thích không lặp payoff", () => {
    const brief = CASES[0]!.brief();
    const plan = voicePlan(brief, CASES[0]!.hook,
      { durationTargetSec: 90, sceneCount: 15 });
    const payoffScenes = plan.scenes.filter((s: any) =>
      /chạm đất cùng lúc/.test(s.narration ?? ""));
    assert.equal(payoffScenes.length, 1,
      plan.scenes.map((s: any) => s.narration).join(" | "));
    assert.equal(payoffScenes[0].startSec, plan.payoff.atSec);
    assert.equal(plan.payoffEarly.atSec, plan.payoff.atSec);
    for (const scene of plan.scenes.slice(0, payoffScenes[0].sceneIndex)) {
      assert.ok(!/a = g|tự triệt tiêu|chạm đất cùng lúc/.test(scene.narration ?? ""),
        `scene ${scene.sceneIndex} lộ payoff: ${scene.narration}`);
    }
    const explanation = plan.scenes[payoffScenes[0].sceneIndex + 1];
    assert.match(explanation.narration, /triệt tiêu/);
    assert.ok(!/chạm đất cùng lúc/.test(explanation.narration),
      explanation.narration);
  });

  it("ice_floats: payoff mật độ một lần đúng mốc, số mật độ không lộ trước mốc", () => {
    const brief = CASES[1]!.brief();
    const plan = voicePlan(brief, CASES[1]!.hook,
      { durationTargetSec: 90, sceneCount: 15 });
    const payoffScenes = plan.scenes.filter((s: any) =>
      (s.narration ?? "").includes(plan.payoff.text));
    assert.equal(payoffScenes.length, 1,
      plan.scenes.map((s: any) => s.narration).join(" | "));
    assert.equal(payoffScenes[0].startSec, plan.payoff.atSec);
    for (const scene of plan.scenes.slice(0, payoffScenes[0].sceneIndex)) {
      assert.ok(!/0[.,]917|1[.,]000/.test(scene.narration ?? ""),
        `scene ${scene.sceneIndex} lộ số mật độ: ${scene.narration}`);
    }
    // Narration thân bài khớp stage objective: hiểu lầm -> mặt cắt ->
    // mạng hydro -> cá -> so mật độ (chưa số), không xoay claim lệch hình.
    const body = plan.scenes.slice(1, 6).map((s: any) => s.narration);
    assert.match(body[0], /Rắn thường chìm/);
    assert.match(body[1], /dưới mặt nước/);
    assert.match(body[2], /mạng hydro/);
    assert.match(body[3], /cá vẫn sống/);
    assert.match(body[4], /nhẹ hơn/);
  });

  it("scene tường minh thừa bị cap 8, ngắn hơn trần được giữ nguyên", () => {
    for (const { name, hook, brief: makeBrief } of CASES) {
      const brief = makeBrief();
      const capped = voicePlan(brief, hook,
        { durationTargetSec: 42, sceneCount: 15 });
      assert.equal(capped.durationTargetSec, 42, name);
      assert.equal(capped.scenes.length, 8, name);
      const explicit = voicePlan(makeBrief(), hook,
        { durationTargetSec: 42, sceneCount: 8 });
      assert.equal(explicit.durationTargetSec, 42, name);
      assert.equal(explicit.scenes.length, 8, name);
      assert.equal(validateDesignPlan(explicit, brief).gate, "proceed", name);
    }
  });

  it("birthday_paradox: 90s/15 scene rút đúng 42s/8 scene khớp renderer cap", () => {
    const brief = briefFixture(
      "Birthday Paradox 23 People Quiz", "birthday_paradox_quiz",
      [
        "23 người tạo 253 cặp ghép khác nhau.",
        "Xác suất có ít nhất một cặp trùng sinh nhật là 50,7%.",
        "Số cặp ghép tăng theo C(n,2) = n·(n-1)/2.",
        "Giả định sinh nhật phân bố đều trong 365 ngày.",
      ],
      "Hiểu vì sao 23 người đã đủ để khả năng trùng sinh nhật vượt một nửa.",
      "Cần khoảng 183 người mới có khả năng trùng sinh nhật vượt một nửa."
    );
    for (const cfg of [
      { durationTargetSec: 90, sceneCount: 15 },
      { durationTargetSec: 90 },
      {},
    ]) {
      const plan = voicePlan(brief, "23 người đủ trùng sinh nhật?", cfg);
      assert.equal(plan.durationTargetSec, 42, JSON.stringify(cfg));
      assert.equal(plan.scenes.length, 8, JSON.stringify(cfg));
      assert.equal(plan.scenes.at(-1).endSec, 42);
    }
  });

  it("chủ đề thoại ngoài hai họ không bị cap theo", () => {
    const claim = (id: string, text: string) => ({
      claimId: id, text, kind: "quantity", verifiability: "canonical",
      evidenceRef: "curated:iss", confidence: 0.9, mustShowOnScreen: true,
    });
    const brief: any = {
      schemaVersion: "topic-brief.v1",
      jobId: "job_cap_iss",
      rawTopic: "ISS Microgravity Myth",
      normalizedTopic: "iss microgravity myth",
      language: "vi",
      intent: "myth_busting",
      domain: "astronomy",
      subdomain: "orbital_mechanics",
      audience: { level: "student", assumedKnowledge: [] },
      learningObjective: "1",
      coreIdea: "Trạm ISS liên tục rơi quanh Trái Đất nên phi hành gia cảm thấy không trọng lượng",
      claims: [
        claim("claim_1", "vận tốc quỹ đạo của trạm ISS ≈ 7,66 km/s"),
        claim("claim_2", "Ở độ cao 400 km của trạm ISS, gia tốc trọng trường khoảng 8,69 m/s²"),
        claim("claim_3", "ISS bay ngang 7,66 km/s nên rơi trượt vòng quanh độ cong Trái Đất"),
        claim("claim_4", "Mặt Trăng cách 384.400 km vẫn chịu lực hút của Trái Đất"),
      ],
      misconceptions: ["Trên ISS không có trọng lực"],
      excludedConcepts: [],
      ambiguities: [],
      representationCandidates: [
        { kind: "concept_explainer", feasibility: 0.9, reason: "quỹ đạo" },
      ],
      coverage: {
        mode: "canonical_semantic", confidence: 0.82,
        downgrade: "explainer_only", downgradeReason: null,
      },
      provenance: [],
      createdAt: "2026-12-19T00:00:00.000Z",
    };
    const plan = buildDesignPlan({
      brief, durationTargetSec: 90, sceneCount: 15,
      audioMode: "voice_and_music",
    } as any);
    assert.ok(plan);
    assert.equal(plan.format, "C_explainer_voice");
    assert.equal(plan.durationTargetSec, 90);
    assert.equal(plan.scenes.length, 15);
  });
});
