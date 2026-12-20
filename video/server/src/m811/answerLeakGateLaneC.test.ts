/**
 * Làn C (v3) gate phòng tái phát họ vacuum-fall:
 * - brief cũ chứa "bi sắt" (họ đã thống nhất búa) bị validateTopicBrief chặn;
 * - lộ đáp án "cùng lúc"/"chạm đất cùng lúc"/"B =" trong hook, caption đăng,
 *   comment prompt (và endingChoice) bị validateDesignPlan chặn trước payoff;
 * - đường sạch hiện tại (hook "Búa hay lông rơi trước?", caption/comment chỉ
 *   hỏi vật nào chạm đất trước, setup "thả ... cùng lúc") vẫn proceed;
 * - ngoài họ vacuum (con lắc bi sắt, B = từ trường) không chặn oan.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { validateTopicBrief } from "./topicBrief.js";
import {
  vacuumBriefStaleObjectIssues,
  vacuumPrePayoffLeakIssues,
} from "./answerLeakGateLaneC.js";

const CLAIMS = [
  "F = m·g = m·a  =>  a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!).",
  "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí. (Trực giác hằng ngày: vật nặng hơn luôn rơi nhanh hơn vật nhẹ; Lý do trên Trái Đất: không khí đẩy ngược lên lông vũ rất mạnh).",
  "Trong định luật II Newton, khối lượng m xuất hiện ở cả hai vế nên bị triệt tiêu hoàn toàn. (Phương trình chuyển động: m · a = m · g => a = g = 9.81 m/s²; Vật nặng hơn bị hút mạnh hơn 1000 lần nhưng cũng khó đẩy hơn 1000 lần).",
  "Phi hành gia David Scott (Apollo 15) đã thả búa và lông chim ưng ngay trên Mặt Trăng. (Galileo phát hiện từ thế kỷ 17, Einstein nâng thành Tương đương; Mặt Trăng không có không khí nên không tồn tại lực cản khí động).",
];

/** Brief sạch theo thống nhất búa; `stale` dựng lại đúng brief cũ job Vacuum. */
function vacuumBrief(stale = false): any {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "lane_c_vacuum_gate",
    rawTopic: "Vacuum Fall Feather vs Hammer Quiz",
    normalizedTopic: "Vacuum Fall Feather vs Hammer Quiz",
    language: "vi",
    intent: "quiz",
    domain: "physics",
    subdomain: "vacuum_fall_quiz",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: stale
      ? "1. Thử thách 2 giây: Bi sắt 10 kg hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí."
      : "1. Thử thách 2 giây: Búa hay lông vũ rơi trước?: Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực cản không khí.",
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
    misconceptions: [stale ? "Bi sắt & lông vũ trong chân không:" : "Búa & lông vũ trong chân không:"],
    excludedConcepts: ["bitcoin", "projectile motion"],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "Explainer thoại + caption" },
    ],
    coverage: {
      mode: "canonical_semantic",
      confidence: 0.82,
      downgrade: "explainer_only",
      downgradeReason: "Ngoài curated/thuật toán executable: chỉ làm explainer.",
    },
    provenance: [],
    createdAt: "2026-12-19T01:06:43.102Z",
  };
}

function cleanPlan(): { brief: any; plan: any } {
  const brief = vacuumBrief();
  const plan = buildDesignPlan({
    brief,
    durationTargetSec: 42,
    formatOverride: "C_explainer_voice",
  } as any);
  assert.ok(plan);
  return { brief, plan };
}

describe("làn C gate: brief cũ bi sắt + lộ đáp án trước payoff (vacuum)", () => {
  it("brief sạch búa proceed; brief cũ bi sắt bị chặn VACUUM_STALE_IRON_BALL", () => {
    const clean = validateTopicBrief(vacuumBrief());
    assert.equal(clean.gate, "downgraded_proceed", clean.errors.join("; "));
    assert.deepEqual(vacuumBriefStaleObjectIssues(vacuumBrief()), []);

    const stale = validateTopicBrief(vacuumBrief(true));
    assert.equal(stale.gate, "blocked", stale.errors.join("; "));
    assert.ok(
      stale.errors.some((e) => e.startsWith("VACUUM_STALE_IRON_BALL: learningObjective")),
      stale.errors.join("; ")
    );
    assert.ok(
      stale.errors.some((e) => e.startsWith("VACUUM_STALE_IRON_BALL: misconceptions[0]")),
      stale.errors.join("; ")
    );
  });

  it("bi sắt trong claim/coreIdea cũng chặn; rawTopic nguyên văn thì không", () => {
    const inClaim = vacuumBrief();
    inClaim.claims[1].text = "Thả bi sắt và lông vũ trong chân không, bỏ lực cản không khí.";
    assert.ok(
      vacuumBriefStaleObjectIssues(inClaim).some((e) => e.includes("claims[1].text")),
      vacuumBriefStaleObjectIssues(inClaim).join("; ")
    );
    const inCore = vacuumBrief();
    inCore.coreIdea = "Bi thép và lông vũ rơi trong chân không khi bỏ lực cản.";
    assert.ok(
      vacuumBriefStaleObjectIssues(inCore).some((e) => e.includes("coreIdea")),
      vacuumBriefStaleObjectIssues(inCore).join("; ")
    );
    // Người dùng hỏi bằng chữ bi sắt nhưng brief đã chuẩn hoá sang búa:
    // rawTopic là truy vết, không chặn.
    const rawOnly = vacuumBrief();
    rawOnly.rawTopic = "Bi sắt hay lông vũ rơi trước trong chân không?";
    assert.deepEqual(vacuumBriefStaleObjectIssues(rawOnly), []);
    assert.notEqual(validateTopicBrief(rawOnly).gate, "blocked");
  });

  it("plan sạch builder hiện tại proceed, hook/caption/comment không lộ đáp án", () => {
    const { brief, plan } = cleanPlan();
    assert.equal(plan.hook.text, "Búa hay lông rơi trước?");
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.ok(
      !v.errors.some((e) => /ANSWER_LEAK_BEFORE_PAYOFF|VACUUM_STALE_IRON_BALL/.test(e)),
      v.errors.join("; ")
    );
  });

  it("lộ đáp án trong hook/caption đăng/comment prompt/endingChoice đều blocked", () => {
    const { brief, plan } = cleanPlan();
    const leaks: Array<[string, (p: any) => void, RegExp]> = [
      ["hook cùng lúc", (p) => { p.hook.text = "Lông vũ và búa rơi cùng lúc?"; },
        /ANSWER_LEAK_BEFORE_PAYOFF: hook/],
      ["hook chạm đất cùng lúc", (p) => { p.hook.text = "Chạm đất cùng lúc!"; },
        /ANSWER_LEAK_BEFORE_PAYOFF: hook.*chạm đất cùng lúc/],
      ["hook bi sắt cũ", (p) => { p.hook.text = "Bi sắt hay lông rơi trước?"; },
        /VACUUM_STALE_IRON_BALL: hook/],
      ["caption chạm đất cùng lúc", (p) => {
        p.captionPost.text = "Búa hay lông rơi trước? Trong chân không cả hai chạm đất cùng lúc. Comment đáp án nhé";
      }, /ANSWER_LEAK_BEFORE_PAYOFF: captionPost/],
      ["caption B =", (p) => {
        p.captionPost.text = "Búa hay lông rơi trước? Đáp án B = chạm đất cùng lúc. Comment nhé";
      }, /ANSWER_LEAK_BEFORE_PAYOFF: captionPost.*B =/],
      ["caption bi sắt cũ", (p) => {
        p.captionPost.text = "Bi sắt hay lông rơi trước? Comment đáp án nhé";
      }, /VACUUM_STALE_IRON_BALL: captionPost/],
      ["comment cùng lúc", (p) => {
        p.loopOrCommentPrompt = "Comment B nếu bạn nghĩ hai vật chạm đất cùng lúc nhé!";
      }, /ANSWER_LEAK_BEFORE_PAYOFF: loopOrCommentPrompt/],
      ["comment B =", (p) => {
        p.loopOrCommentPrompt = "Chọn A = búa trước hay B = cùng lúc? Comment nhé";
      }, /ANSWER_LEAK_BEFORE_PAYOFF: loopOrCommentPrompt.*B =/],
      ["endingChoice B =", (p) => {
        p.endingChoice.text = "B = chạm đất cùng lúc. Bạn đoán đúng không?";
      }, /ANSWER_LEAK_BEFORE_PAYOFF: endingChoice.*B =/],
    ];
    for (const [name, mutate, expected] of leaks) {
      const mutated = structuredClone(plan);
      mutate(mutated);
      const v = validateDesignPlan(mutated, brief);
      assert.equal(v.gate, "blocked", `${name}: ${v.errors.join("; ")}`);
      assert.ok(v.errors.some((e) => expected.test(e)), `${name}: ${v.errors.join("; ")}`);
    }
  });

  it("setup thả cùng lúc + câu hỏi chạm đất trước không bị chặn oan", () => {
    const context = "Vacuum Fall Feather vs Hammer Quiz lông vũ búa chân không";
    const ok = vacuumPrePayoffLeakIssues({
      contextText: context,
      surfaces: [
        { label: "hook", text: "Búa hay lông rơi trước?" },
        {
          label: "captionPost",
          text: "Thả lông vũ và búa cùng lúc trong chân không. Bạn đoán vật nào chạm đất trước? Comment đáp án nhé",
        },
        { label: "loopOrCommentPrompt", text: "Bạn đoán lông vũ hay búa chạm đất trước? Comment đáp án nhé" },
        { label: "endingChoice", text: "Bạn đoán đúng không? Comment kết quả của bạn nhé" },
      ],
    });
    assert.deepEqual(ok, []);
    // Nhưng "thả ... rồi chạm đất cùng lúc" vẫn là đáp án, không được setup che.
    const sneaky = vacuumPrePayoffLeakIssues({
      contextText: context,
      surfaces: [{
        label: "captionPost",
        text: "Thả hai vật trong chân không rồi cả hai chạm đất cùng lúc.",
      }],
    });
    assert.equal(sneaky.length, 1, sneaky.join("; "));
  });

  it("ngoài họ vacuum: bi sắt con lắc và B = từ trường không chặn oan", () => {
    const pendulum: any = {
      rawTopic: "Con lắc bi sắt dao động",
      normalizedTopic: "Con lắc bi sắt dao động",
      subdomain: "pendulum",
      learningObjective: "Bi sắt treo dây dao động với chu kỳ phụ thuộc chiều dài dây.",
      coreIdea: "Chu kỳ con lắc đơn không phụ thuộc khối lượng bi sắt.",
      misconceptions: [],
      claims: [{ text: "Bi sắt nặng hơn không làm con lắc nhanh hơn.", localizedText: undefined }],
    };
    assert.deepEqual(vacuumBriefStaleObjectIssues(pendulum), []);
    assert.deepEqual(
      vacuumPrePayoffLeakIssues({
        contextText: "Từ trường quanh dây dẫn thẳng, cảm ứng từ B = μ₀I/2πr",
        surfaces: [
          { label: "hook", text: "B = μ₀I/2πr nghĩa là gì?" },
          { label: "captionPost", text: "Hai dây dẫn đặt cùng lúc cạnh nhau thì hút hay đẩy?" },
        ],
      }),
      []
    );
  });
});
