/**
 * Làn B narration/caption — artifact băng nổi
 * m811_job_1797657993175_f57e29 + Vacuum m811_job_1797658541185_d4131d:
 * narration xoay vòng claim (câu so mật độ phát 3 lần), caption đáy
 * vỡ cụm ("Với mật độ / Của nước lỏng", "giữ vai / Trò quyết định"),
 * caption đăng ghép topic tiếng Anh ("Ice Floats Why Quiz — Thử
 * thách sẽ ra sao?"), câu nhãn orphan "Thử thách.", comment prompt
 * "chọn A hay B" không định nghĩa A/B, explanation Vacuum 4 mảnh
 * fragment. Khóa: một ý/scene, không lặp, chunk trọn cụm, prompt
 * trọn nghĩa nêu thẳng hai khả năng.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  chunkCaption,
  containsVacuumPayoffPhrase,
  isCaptionChunkFragment,
  VACUUM_SETUP_STAGES,
} from "./designPlan.js";
import {
  buildCommentPromptVi,
  buildPostPackage,
} from "./postPackage.js";
import type { TopicBrief } from "./topicBrief.js";

const ICE_CLAIMS = [
  "ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³; Mạng liên kết hydro mở rộng thể tích khi đông đặc.",
  "Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi. (Trực giác: rắn thường đặc hơn lỏng → chìm; Nhưng đá viên nổi — mâu thuẫn?).",
  "Khi đông, phân tử H₂O xếp thành mạng liên kết hydro dạng mở — cùng khối lượng chiếm thể tích lớn hơn → mật độ thấp hơn. (ρ_băng ≈ 0.917 g/cm³ < ρ_nước lỏng ≈ 1.0; Mạng H-bond dạng mở → thể tích tăng khi đông).",
  "Lớp băng nổi cách nhiệt giúp nước dưới còn lỏng — sinh thái mùa đông phụ thuộc ngoại lệ này. (Băng mặt hồ = lớp cách nhiệt tự nhiên; Nước đặc nhất quanh ≈ 4°C chìm xuống đáy).",
];
const VACUUM_CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

function briefFixture(
  topic: string, subdomain: string, domain: string,
  claims: string[], objective: string, misconception: string
): TopicBrief {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: `job_laneb_${subdomain}`,
    rawTopic: topic,
    normalizedTopic: topic,
    language: "vi",
    intent: "quiz",
    domain,
    subdomain,
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: objective,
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
  } as unknown as TopicBrief;
}

function icePlan() {
  const plan = buildDesignPlan({
    brief: briefFixture(
      "Ice Floats Why Quiz", "ice_floats_quiz", "chemistry", ICE_CLAIMS,
      "1. Thử thách 2 giây: Vì sao cục đá nổi trên nước?: Hầu hết chất rắn chìm trong chính chất lỏng của chúng — nước là ngoại lệ phổ biến khiến băng nổi.",
      "Vì sao băng nổi?"
    ),
    durationTargetSec: 90,
    formatOverride: "C_explainer_voice",
  } as Parameters<typeof buildDesignPlan>[0]);
  assert.ok(plan);
  return plan;
}

function vacuumPlan() {
  const plan = buildDesignPlan({
    brief: briefFixture(
      "Vacuum Fall Feather vs Hammer Quiz", "vacuum_fall_quiz", "physics",
      VACUUM_CLAIMS,
      "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
      "Bi sắt & lông vũ trong chân không:"
    ),
    durationTargetSec: 90,
    formatOverride: "C_explainer_voice",
  } as Parameters<typeof buildDesignPlan>[0]);
  assert.ok(plan);
  return plan;
}

const FRAGMENT_CHUNK_START = /^(Với|Của|Trò|Lỏng|Vũ|Sắt)\b/;
const DANGLING_CHUNK_END = /\b(vai|dưới|trên|nên|mật|lớp)$/i;

function assertNarrationCaptionClean(plan: ReturnType<typeof icePlan>) {
  const narrations = plan.scenes.map((s) => s.narration ?? "");
  assert.equal(
    new Set(narrations).size, narrations.length,
    `narration lặp: ${narrations.join(" | ")}`
  );
  // Thân bài: đúng một câu một ý (scene comment A/B riêng). Scene
  // payoff băng nổi được ba câu ngắn (hai số mật độ + cue kết luận),
  // mỗi câu vẫn <=8 từ trọn mệnh đề.
  for (const scene of plan.scenes.slice(0, -1)) {
    const sentences = (scene.narration ?? "")
      .split(/(?<=[.!?])\s+/).filter(Boolean);
    const isPayoffScene = scene.sceneIndex === plan.scenes.length - 2;
    if (!isPayoffScene) {
      assert.equal(
        sentences.length, 1,
        `scene ${scene.sceneIndex} narration nhiều ý: ${scene.narration}`
      );
    }
    if (isPayoffScene && sentences.length > 1) {
      for (const sentence of sentences) {
        assert.ok(
          sentence.split(/\s+/).filter(Boolean).length <= 8,
          `scene ${scene.sceneIndex} câu >8 từ: ${sentence}`
        );
      }
    }
  }
  for (const scene of plan.scenes) {
    for (const cue of scene.captionCues) {
      assert.ok(
        !isCaptionChunkFragment(cue.text),
        `scene ${scene.sceneIndex} chunk fragment: "${cue.text}"`
      );
      assert.ok(
        !FRAGMENT_CHUNK_START.test(cue.text),
        `scene ${scene.sceneIndex} chunk mở đầu mảnh: "${cue.text}"`
      );
      assert.ok(
        !DANGLING_CHUNK_END.test(cue.text.replace(/[?.!,;:]+$/, "")),
        `scene ${scene.sceneIndex} chunk đuôi treo: "${cue.text}"`
      );
    }
  }
}

describe("làn B narration/caption (f57e29 + d4131d)", () => {
  it("băng nổi: narration một ý/scene không xoay vòng, caption trọn cụm", () => {
    const plan = icePlan();
    assertNarrationCaptionClean(plan);
    const all = plan.scenes.map((s) => s.narration).join(" ");
    assert.ok(!/So mật độ của băng với mật độ của nước lỏng/.test(all), all);
    // V3: narration thân bài câu ngắn trọn mệnh đề, caption một cue
    // nguyên câu — không mảnh "Phần lớn cục băng | Nằm dưới nước",
    // "Mạng hydro mở | Ra nhiều khoảng trống", "Bên nào nhẹ | Hơn...".
    const bodyCues = plan.scenes.slice(1, -2)
      .flatMap((s) => s.captionCues.map((c) => c.text));
    for (const fragment of [
      "Phần lớn cục băng", "Nằm dưới nước.", "Mạng hydro mở",
      "Ra nhiều khoảng trống.", "Bên nào nhẹ",
    ]) {
      assert.ok(!bodyCues.includes(fragment), bodyCues.join(" | "));
    }
    for (const scene of plan.scenes.slice(1, -2)) {
      assert.deepEqual(
        scene.captionCues.map((c) => c.text), [scene.narration],
        `scene ${scene.sceneIndex} caption vỡ câu: ${scene.narration}`
      );
    }
    // Payoff: hai số mật độ rồi cue kết luận, mỗi câu một cue trọn.
    const payoffScene = plan.scenes[plan.scenes.length - 2]!;
    assert.equal(
      payoffScene.narration,
      "Mật độ băng là 0,917 g/cm³. Mật độ nước là 1,000 g/cm³. " +
        "Băng nổi vì nhẹ hơn nước."
    );
    assert.deepEqual(
      payoffScene.captionCues.map((c) => c.text),
      [
        "Mật độ băng là 0,917 g/cm³.",
        "Mật độ nước là 1,000 g/cm³.",
        "Băng nổi vì nhẹ hơn nước.",
      ]
    );
    assert.equal(
      plan.captionPost.text,
      "Vì sao băng nổi? Cá vẫn bơi dưới lớp băng trên mặt hồ. " +
        "Bạn đoán băng nổi hay chìm? Comment đáp án nhé"
    );
    assert.match(plan.endingChoice!.text, /chọn A hay B/);
    assert.match(plan.endingChoice!.text, /A là băng nổi, B là băng chìm/);
    assert.equal(
      plan.scenes[plan.scenes.length - 1]!.narration,
      "A: băng nổi. B: băng chìm. Comment nhé!"
    );
  });

  it("Vacuum: explanation một câu trọn, comment A/B có nghĩa, caption không nhãn orphan", () => {
    const plan = vacuumPlan();
    assertNarrationCaptionClean(plan);
    const explanation = plan.scenes[plan.scenes.length - 2]!;
    assert.equal(
      explanation.narration,
      "Hai m triệt tiêu, còn gia tốc g."
    );
    assert.ok(!/Thử thách\./.test(plan.captionPost.text), plan.captionPost.text);
    assert.match(plan.captionPost.text, /Lông vũ và búa thả trong chân không\./);
    assert.match(
      plan.captionPost.text,
      /Bạn đoán lông vũ hay búa chạm đất trước\? Comment đáp án nhé/
    );
    // V3 (làn 18): frame cuối không định nghĩa B = đáp án đúng.
    assert.match(plan.endingChoice!.text, /Bạn đoán đúng không\?/);
    assert.ok(!/B là|B cùng lúc/.test(plan.endingChoice!.text));
    assert.equal(
      plan.scenes[plan.scenes.length - 1]!.narration,
      "Bạn đoán đúng không? Comment nhé!"
    );
  });

  it("stage Vacuum đào sâu duy nhất, không lộ payoff, không câu hỏi filler", () => {
    const narrations = VACUUM_SETUP_STAGES.map((s) => s.narration);
    assert.equal(new Set(narrations).size, narrations.length);
    for (const stage of VACUUM_SETUP_STAGES) {
      assert.ok(
        !containsVacuumPayoffPhrase(stage.narration),
        `stage lộ payoff: ${stage.narration}`
      );
      assert.ok(
        !/thì sao\?|đến từ đâu\?|xem sao\?/.test(stage.narration),
        `stage filler: ${stage.narration}`
      );
    }
  });

  it("chunkCaption không vỡ cụm họ băng nổi của artifact", () => {
    const chunks = chunkCaption(
      "Khoảng trống trong mạng băng giữ vai trò quyết định."
    );
    assert.ok(!chunks.some((c) => /^Trò\b/.test(c)), chunks.join(" | "));
    const payoff = chunkCaption(
      "Băng nhẹ hơn nước lỏng: mật độ băng 0,917 g/cm³ nhỏ hơn nước " +
        "1,000 g/cm³ nên băng nổi trên mặt nước."
    );
    assert.ok(!payoff.includes("Nên băng"), payoff.join(" | "));
    assert.ok(
      !payoff.some((c) => /^(Với|Của|Lỏng)\b/.test(c)),
      payoff.join(" | ")
    );
  });

  it("postPackage: topic tiếng Anh không lọt vào caption/variant/prompt", () => {
    const pkg = buildPostPackage({
      hook: "Vì sao băng nổi?",
      topic: "Ice Floats Why Quiz — Thử thách",
      domain: "chemistry",
      payoff:
        "Băng nhẹ hơn nước lỏng: mật độ băng 0,917 g/cm³ nhỏ hơn nước " +
        "1,000 g/cm³ nên băng nổi trên mặt nước.",
      commentPrompt: "Đáp án của bạn là gì? Comment nhé",
      elements: ["cục băng", "mặt hồ", "cá"],
      caption:
        "Vì sao băng nổi? Cá vẫn bơi dưới lớp băng trên mặt hồ. " +
        "Đáp án của bạn là gì? Comment nhé",
      existingCoverTitle: "Băng nổi trên mặt hồ",
      locale: "vi",
    });
    const surfaces = [pkg.caption, ...pkg.captionVariants.map((v) => v.text)];
    for (const text of surfaces) {
      assert.ok(
        !/Ice|Floats|Quiz|Thử thách sẽ ra sao/.test(text),
        `caption/variant bẩn: ${text}`
      );
    }
    assert.equal(
      buildCommentPromptVi({
        hook: "Vì sao băng nổi?",
        topic: "Băng nổi trên mặt hồ mùa đông",
        elements: ["cục băng", "cá"],
      }),
      "Theo bạn, vì sao băng nổi? Comment đáp án nhé!"
    );
  });

  it("postPackage Vacuum: bỏ nhãn orphan, variant không mảnh tiêu đề hoa", () => {
    const pkg = buildPostPackage({
      hook: "Bi sắt hay lông rơi trước?",
      topic: "Thử thách: Bi Sắt Hay Lông Vũ Rơi Trước?",
      domain: "physics",
      payoff:
        "Trong chân không, lông vũ và búa chạm đất cùng lúc vì a = g, " +
        "khối lượng tự triệt tiêu.",
      commentPrompt: "Đáp án của bạn là gì? Comment nhé",
      elements: ["lông vũ", "búa", "bi sắt"],
      caption:
        "Bi sắt hay lông rơi trước? Thử thách. " +
        "Đáp án của bạn là gì? Comment nhé",
      existingCoverTitle: "Rơi trong chân không",
      locale: "vi",
    });
    assert.ok(!/Thử thách\./.test(pkg.caption), pkg.caption);
    assert.match(pkg.caption, /Bạn đoán lông vũ hay búa trước\? Comment nhé!/);
    const shock = pkg.captionVariants.find((v) => v.kind === "shock_number");
    assert.ok(shock);
    assert.ok(!/Bi Sắt Hay Lông Vũ/.test(shock.text), shock.text);
  });
});
