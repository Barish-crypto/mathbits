import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildTopicBrief, type BuildTopicBriefInput } from "./topicBrief.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { P1SemanticUnderstanding } from "../p1/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

function selection(topic: string, domain: string): M811TopicSelectionRecord {
  return {
    selectedTopic: topic,
    normalizedTopic: topic,
    domain,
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

function semantic(topic: string, domain: string, algorithms: string[] = []): M810SemanticTruth {
  return {
    originalTopic: topic,
    normalizedTopic: topic,
    language: "vi",
    domain,
    subdomain: domain,
    coreConcepts: [topic],
    relatedConcepts: [],
    conceptDependencies: [],
    learningObjectives: [`Hiểu ý cốt lõi của ${topic}`],
    relevantAlgorithms: algorithms,
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "golden-test",
  };
}

function research(
  topic: string,
  domain: string,
  facts: string[],
  checksPassed: boolean
): M811ResearchRecord {
  return {
    topic,
    domain,
    establishedFacts: facts,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_test", kind: "canonical_semantic_model", label: "golden", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "golden_check", domain, statement: "golden", passed: checksPassed, basis: "golden" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

function briefInput(
  over: Partial<BuildTopicBriefInput> & { topic: string; domain: string }
): BuildTopicBriefInput {
  const { topic, domain, ...rest } = over;
  return {
    jobId: "job_golden",
    selection: selection(topic, domain),
    research: research(topic, domain, [`${topic}: fact kiểm chứng được.`], true),
    semanticTruth: semantic(topic, domain),
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
    ...rest,
  };
}

function binarySearchBrief() {
  const topic = "Binary Search: 1.000.000 số, chỉ 20 lần đoán";
  const sem = semantic(topic, "algorithms", ["binary_search"]);
  const brief = buildTopicBrief(briefInput({
    topic,
    domain: "algorithms",
    semanticTruth: sem,
    research: research(topic, "algorithms", [
      "Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, nên tối đa ceil(log2(1.000.000)) = 20 lần đoán.",
    ], true),
  }));
  return { brief, sem };
}

describe("DesignPlan golden topics", () => {
  it("Binary Search: algorithm board + Format B, overlay cues from mustShow claim", () => {
    const { brief, sem } = binarySearchBrief();
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 });
    assert.ok(plan);
    const v = validateDesignPlan(plan!, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.equal(plan!.representation, "algorithm_board");
    assert.equal(plan!.format, "B_hook_board");
    assert.equal(plan!.rendererBinding.modelId, "binary_search");
    assert.ok(plan!.hook.text.includes("1.000.000"), plan!.hook.text);
    assert.ok(plan!.hook.text.includes("20"), plan!.hook.text);
    assert.ok(plan!.payoff.text.includes("20"), plan!.payoff.text);
    assert.ok(plan!.loopOrCommentPrompt.includes("2.000.000"), plan!.loopOrCommentPrompt);
    assert.ok(plan!.cover.title.split(" ").length <= 5, plan!.cover.title);
    // Không hook/payoff/comment chữ lớn giữa khung (Abigail 2026-12-14):
    // overlay plan chỉ giữ nhãn ngắn + mốc số verified ngắn hạn (hướng
    // video mẫu π 2026-12-15), hook/payoff ở cover/caption.
    assert.deepEqual(plan!.overlayCues.map((c) => c.role), ["milestone", "label", "milestone"]);
    assert.ok(plan!.overlayCues.find((c) => c.role === "label")!.text.includes("một nửa"));
    assert.ok(plan!.milestones!.length >= 1);
    assert.ok(plan!.milestones!.every((m) => m.durationSec <= 2.5));
    assert.equal(plan!.scenes[0]!.startSec, 0);
    assert.ok(plan!.scenes.every((s) => s.endSec <= 24));
    assert.ok(plan!.captionPost.hashtags.length >= 3 && plan!.captionPost.hashtags.length <= 5);
  });

  it("Format A override: control group has no overlay cues", () => {
    const { brief, sem } = binarySearchBrief();
    const plan = buildDesignPlan({
      brief, semanticTruth: sem, durationTargetSec: 22, formatOverride: "A_music_only",
    });
    assert.ok(plan);
    assert.equal(plan!.format, "A_music_only");
    assert.deepEqual(plan!.overlayCues, []);
    assert.equal(validateDesignPlan(plan!, brief).gate, "proceed");
  });

  it("curated domain topic: curated brief designs board plan with creative provenance", () => {
    const topic = "Merge Sort Algorithm";
    const p1: P1SemanticUnderstanding = {
      schemaVersion: "p1.semantic.v1",
      originalTopic: topic,
      normalizedTopic: "Merge Sort",
      language: "vi",
      primarySubject: "Computer Science",
      domain: "algorithms",
      subdomain: "sorting",
      coreConcepts: [{ id: "divide", name: "Chia để trị", definition: "Chia mảng thành hai nửa.", role: "core" }],
      relatedConcepts: [],
      conceptDependencies: [],
      mechanisms: [{
        id: "merge", title: "Merge", description: "Trộn hai nửa đã sắp xếp thành một mảng có thứ tự.",
        conceptIds: ["divide"], causalChain: ["chia", "sắp xếp", "trộn"],
      }],
      equationsOrAlgorithms: [{ id: "complexity", expression: "T(n)=2T(n/2)+O(n)", meaning: "Độ phức tạp O(n log n).", variables: ["n"] }],
      learningObjective: "Hiểu vì sao Merge Sort luôn O(n log n).",
      commonMisconceptions: ["Merge Sort nhanh vì nó bỏ qua phần tử."],
      visualizableProcesses: [],
      accuracyConstraints: [],
      excludedConcepts: ["bitcoin"],
      unresolvedAmbiguities: [],
      confidence: 0.97,
      needsClarification: false,
      source: "curated",
    };
    const sem = semantic(topic, "algorithms", ["merge_sort"]);
    const brief = buildTopicBrief(briefInput({
      topic, domain: "algorithms", semanticTruth: sem, p1Semantic: p1, p1SemanticValid: true,
    }));
    assert.equal(brief.coverage.mode, "curated");
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 });
    assert.ok(plan);
    assert.equal(validateDesignPlan(plan!, brief).gate, "proceed");
    assert.equal(plan!.representation, "algorithm_board");
    assert.ok(plan!.provenance.some((p) => p.sourceId === "topic_brief"));
  });

  it("English internal hook/payoff metadata does not block; English cover still blocks", () => {
    const { brief, sem } = binarySearchBrief();
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 })!;
    // Hook/payoff là metadata cover/caption, không hiện giữa khung: tiếng Anh
    // nội bộ chỉ cảnh báo, không chặn chết job (CI run #11 Merge Sort).
    const meta = {
      ...plan,
      hook: { ...plan.hook, text: "Explain how merge sort recursively splits arrays?" },
      payoff: { ...plan.payoff, text: "Explain how merge sort recursively splits and merges sorted." },
    };
    const vMeta = validateDesignPlan(meta, brief);
    assert.equal(vMeta.gate, "proceed", vMeta.errors.join("; "));
    assert.ok(vMeta.warnings.some((w) => w.includes("metadata")));
    // Chữ thật hiển thị trên cover chưa Việt hóa vẫn bị chặn cứng.
    const badCover = { ...plan, cover: { ...plan.cover, title: "Blood Blue Veins Myth" } };
    const vCover = validateDesignPlan(badCover, brief);
    assert.equal(vCover.gate, "blocked");
    assert.ok(vCover.errors.some((e) => e.includes("cover.title")));
  });

  it("explainer_only: never picks precise-simulation representation", () => {
    const topic = "Vì sao lịch có năm nhuận";
    const brief = buildTopicBrief(briefInput({
      topic,
      domain: "astronomy",
      research: research(topic, "astronomy", [
        "Trái Đất quay quanh Mặt Trời mất khoảng 365,2422 ngày nên lịch cần ngày nhuận để không lệch mùa.",
      ], true),
    }));
    assert.equal(brief.coverage.downgrade, "explainer_only");
    const plan = buildDesignPlan({ brief, durationTargetSec: 24 });
    assert.ok(plan);
    assert.notEqual(plan!.representation, "algorithm_board");
    assert.notEqual(plan!.representation, "domain_simulation");
    assert.equal(validateDesignPlan(plan!, brief).gate, "proceed");
    // Validator bắt representation mô phỏng giả tạo nếu ai đó ép vào.
    const forged = { ...plan!, representation: "domain_simulation" as const };
    const v = validateDesignPlan(forged, brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("explainer_only")));
  });

  it("explainer_only with voice audio: Format C with narration and caption cues", () => {
    const topic = "Vì sao lịch có năm nhuận";
    const brief = buildTopicBrief(briefInput({
      topic,
      domain: "astronomy",
      research: research(topic, "astronomy", [
        "Trái Đất quay quanh Mặt Trời mất khoảng 365,2422 ngày nên lịch cần ngày nhuận để không lệch mùa.",
        "Phần lẻ 0,2422 ngày tích lại thành gần một ngày sau bốn năm, nên năm nhuận thêm ngày 29 tháng 2.",
        "Quy tắc Gregorian bỏ năm nhuận ở năm tròn thế kỷ không chia hết cho 400 để lịch khớp mùa hơn.",
        "Nhờ ngày nhuận, điểm xuân phân ở lại gần ngày 20 tháng 3 thay vì trôi dần qua các mùa.",
      ], true),
    }));
    const plan = buildDesignPlan({ brief, durationTargetSec: 28, audioMode: "voice_and_music" });
    assert.ok(plan);
    assert.equal(plan!.format, "C_explainer_voice");
    assert.equal(plan!.audio.mode, "voice_and_music");
    assert.ok(plan!.scenes.some((s) => s.narration));
    // Issue #5: narrationSegments map claim, 0 pad, est lệch <=10%.
    assert.ok(plan!.narrationSegments && plan!.narrationSegments.length === plan!.scenes.length);
    assert.ok(plan!.narrationMetrics!.mappedRatio >= 0.9);
    assert.equal(plan!.narrationMetrics!.padSentenceCount, 0);
    assert.ok(plan!.narrationMetrics!.estDeviationRatio <= 0.1,
      `est=${plan!.narrationMetrics!.estSec}/${plan!.narrationMetrics!.targetSec}`);
    assert.ok(plan!.scenes.every((s) => s.captionCues.every((c) => c.text.length <= 52)));
    assert.equal(validateDesignPlan(plan!, brief).gate, "proceed");
  });

  it("myth_bust: hook questions the misconception, payoff states the correction", () => {
    const topic = "Vì sao Mặt Trời quay quanh Trái Đất";
    const brief = buildTopicBrief(briefInput({
      topic,
      domain: "astronomy",
      research: research(topic, "astronomy", [], false),
    }));
    assert.equal(brief.intent, "myth_bust");
    const plan = buildDesignPlan({ brief, durationTargetSec: 24 });
    assert.ok(plan);
    assert.ok(plan!.hook.text.endsWith("?"), plan!.hook.text);
    assert.ok(plan!.hook.text.includes("Mặt Trời"), plan!.hook.text);
    const core = brief.claims.find((c) => c.claimId === plan!.payoff.claimId);
    assert.ok(core?.text.includes("Trái Đất quay quanh Mặt Trời"));
    assert.equal(validateDesignPlan(plan!, brief).gate, "proceed");
  });

  it("refuse and needs_clarification topics get no DesignPlan", () => {
    for (const topic of ["Cổ phiếu nào sẽ tăng tuần sau", "Tôi đau ngực, bệnh gì", "Giải thích về sóng"]) {
      const brief = buildTopicBrief(briefInput({ topic, domain: "general" }));
      assert.equal(buildDesignPlan({ brief }), null, topic);
    }
    const noEvidence = buildTopicBrief(briefInput({
      topic: "Vì sao đế chế La Mã sụp đổ",
      domain: "history",
      research: research("La Mã", "history", ["Nhiều nguyên nhân."], false),
    }));
    assert.equal(buildDesignPlan({ brief: noEvidence }), null);
  });

  it("validator catches hook overpromising beyond the claim", () => {
    const { brief, sem } = binarySearchBrief();
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 })!;
    const inflated = {
      ...plan,
      hook: { ...plan.hook, text: "1.000.000 số. Chỉ 3 lần đoán." },
    };
    const v = validateDesignPlan(inflated, brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("hứa quá")), v.errors.join("; "));

    const clickbait = {
      ...plan,
      hook: { ...plan.hook, text: "Thuật toán nhanh nhất phá vỡ vật lý" },
    };
    const v2 = validateDesignPlan(clickbait, brief);
    assert.equal(v2.gate, "blocked");
    assert.ok(v2.errors.some((e) => e.includes("hứa lố")), v2.errors.join("; "));
  });

  it("validator catches storyboard overrunning duration and unverified on-screen claim", () => {
    const { brief, sem } = binarySearchBrief();
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 })!;
    const overrun = {
      ...plan,
      scenes: plan.scenes.map((s, i) =>
        i === plan.scenes.length - 1 ? { ...s, endSec: 30 } : s
      ),
    };
    assert.equal(validateDesignPlan(overrun, brief).gate, "blocked");

    const briefWithBad = {
      ...brief,
      claims: [
        ...brief.claims,
        {
          claimId: "claim_bad", text: "Số bịa 999", kind: "quantity" as const,
          verifiability: "unverifiable" as const, evidenceRef: null,
          confidence: 0.25, mustShowOnScreen: false,
        },
      ],
    };
    const badScene = {
      ...plan,
      scenes: plan.scenes.map((s, i) =>
        i === 1 ? { ...s, claimIds: [...s.claimIds, "claim_bad"] } : s
      ),
    };
    const v = validateDesignPlan(badScene, briefWithBad);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("chưa kiểm chứng")), v.errors.join("; "));
  });
  it("explicit sceneCount is honored by the storyboard (3 and 6 scenes)", () => {
    const { brief, sem } = binarySearchBrief();
    const three = buildDesignPlan({
      brief, semanticTruth: sem, durationTargetSec: 40, sceneCount: 3,
    })!;
    assert.equal(three.scenes.length, 3);
    assert.equal(three.scenes[0]!.startSec, 0);
    assert.equal(three.scenes[2]!.endSec, 40);
    assert.equal(validateDesignPlan(three, brief).gate, "proceed",
      validateDesignPlan(three, brief).errors.join("; "));
    // Payoff/comment không còn chữ lớn giữa khung ở scene cuối.
    assert.deepEqual(three.scenes[2]!.overlayTexts.map((o) => o.role), []);
    const six = buildDesignPlan({
      brief, semanticTruth: sem, durationTargetSec: 40, sceneCount: 6,
    })!;
    assert.equal(six.scenes.length, 6);
    assert.equal(six.scenes[5]!.endSec, 40);
    assert.equal(validateDesignPlan(six, brief).gate, "proceed",
      validateDesignPlan(six, brief).errors.join("; "));
    // Không ép: nhịp cảnh ngắn theo ý (hướng video mẫu π 2026-12-15) —
    // 24s tường minh thành 6 scene ngắn; mặc định 90s thành 15 scene.
    const def = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 })!;
    assert.equal(def.scenes.length, 6);
    assert.ok(def.scenes.every((sc) => sc.endSec - sc.startSec <= 5.01),
      `scene dài nhất ${Math.max(...def.scenes.map((sc) => sc.endSec - sc.startSec))}s`);
  });

  it("Microwave Radiation Myth: decimal payoff traces to claim, not blocked", () => {
    // Job thật 2026-12-15 fail DESIGN_PLAN_BLOCKED: payoff số "2" — do
    // firstSentence cắt tại dấu chấm thập phân của 2.45 GHz.
    const topic = "Microwave Radiation Myth";
    const sem = semantic(topic, "physics");
    const brief = buildTopicBrief(briefInput({
      topic,
      domain: "physics",
      semanticTruth: sem,
      research: research(topic, "physics", [
        "E = h·f; Vi sóng 2.45 GHz (≈10^-5 eV) << Ngưỡng ion hóa DNA (≈10 eV).",
        "Sóng 2,45 GHz thuộc bức xạ không ion hóa, hoàn toàn không đủ năng lượng phá vỡ liên kết DNA.",
        "Điện trường xoay chiều làm các lưỡng cực nước H2O đảo chiều liên tục và sinh nhiệt ma sát.",
      ], true),
    }));
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 });
    assert.ok(plan);
    const v = validateDesignPlan(plan!, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.ok(!plan!.payoff.text.endsWith(" 2."), plan!.payoff.text);

    // Số bịa thật vẫn bị chặn: payoff chứa số không có trong claim/chủ đề.
    const fabricated = {
      ...plan!,
      payoff: { ...plan!.payoff, text: "Vi sóng mạnh gấp 999 lần tia X." },
    };
    const vf = validateDesignPlan(fabricated, brief);
    assert.equal(vf.gate, "blocked");
    assert.ok(
      vf.errors.some((e) => e.includes('"999"')),
      vf.errors.join("; ")
    );
  });

  it("payoff fallback number from objective/other claim does not block job", () => {
    // Job thật 2026-12-15 fail DESIGN_PLAN_BLOCKED: payoff số "1" — fallback
    // lấy chữ từ learningObjective/claim khác mang số không nằm trong claim
    // lõi/chủ đề, mà payoff claimId vẫn là claim lõi. Builder phải bỏ
    // candidate không truy vết được, không nới validator chống bịa.
    const topic = "Cơ chế lạ";
    const sem = semantic(topic, "physics");
    const brief = buildTopicBrief(briefInput({
      topic,
      domain: "physics",
      semanticTruth: sem,
      research: research(topic, "physics", [
        "The mechanism transfers energy through the medium without moving matter.",
        "Chỉ 1 phần nhỏ năng lượng bị hấp thụ trên đường đi.",
      ], true),
    }));
    brief.learningObjective = "Hiểu 1 cơ chế cốt lõi của hiện tượng này.";
    const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 90 });
    assert.ok(plan);
    const v = validateDesignPlan(plan!, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.ok(!/\b1\b/.test(plan!.payoff.text), plan!.payoff.text);
  });

});
