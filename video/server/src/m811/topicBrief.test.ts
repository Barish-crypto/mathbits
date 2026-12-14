import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildTopicBrief, validateTopicBrief, type BuildTopicBriefInput } from "./topicBrief.js";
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

function input(over: Partial<BuildTopicBriefInput> & { topic: string; domain: string }): BuildTopicBriefInput {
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

describe("TopicBrief golden topics", () => {
  it("algorithm topic: executable claims, proceed, confidence from evidence not hardcoded", () => {
    const topic = "Binary Search: 1.000.000 số, chỉ 20 lần đoán";
    const brief = buildTopicBrief(input({
      topic,
      domain: "algorithms",
      semanticTruth: semantic(topic, "algorithms", ["binary_search"]),
      research: research(topic, "algorithms", [
        "Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, nên tối đa ceil(log2(1.000.000)) = 20 lần đoán.",
      ], true),
    }));
    const v = validateTopicBrief(brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.equal(brief.coverage.mode, "canonical_semantic");
    assert.ok(brief.claims.some((c) => c.verifiability === "executable" && c.mustShowOnScreen));
    assert.notEqual(brief.coverage.confidence, 0.97);
    assert.ok(brief.coverage.confidence > 0.6 && brief.coverage.confidence <= 0.95);
    assert.equal(brief.representationCandidates[0]?.kind, "algorithm_board");
  });

  it("curated P1 topic: curated mode with canonical claims and misconceptions", () => {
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
    const brief = buildTopicBrief(input({
      topic,
      domain: "algorithms",
      semanticTruth: semantic(topic, "algorithms", ["merge_sort"]),
      p1Semantic: p1,
      p1SemanticValid: true,
    }));
    const v = validateTopicBrief(brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.equal(brief.coverage.mode, "curated");
    assert.ok(brief.misconceptions.length > 0);
    assert.notEqual(brief.coverage.confidence, 0.97);
    assert.ok(brief.claims.every((c) => c.evidenceRef));
  });

  it("outside curated without verified evidence: refuse, unverifiable claims marked", () => {
    const topic = "Vì sao đế chế La Mã sụp đổ";
    const brief = buildTopicBrief(input({
      topic,
      domain: "history",
      research: research(topic, "history", ["Đế chế La Mã sụp đổ vì nhiều nguyên nhân."], false),
    }));
    const v = validateTopicBrief(brief);
    assert.equal(brief.coverage.downgrade, "refuse");
    assert.equal(v.gate, "blocked");
    assert.ok(brief.claims.every((c) => c.verifiability === "unverifiable" && !c.mustShowOnScreen));
  });

  it("outside curated with canonical evidence: explainer_only downgrade proceeds honestly", () => {
    const topic = "Vì sao lịch có năm nhuận";
    const brief = buildTopicBrief(input({
      topic,
      domain: "astronomy",
      research: research(topic, "astronomy", [
        "Trái Đất quay quanh Mặt Trời mất khoảng 365,2422 ngày nên lịch cần ngày nhuận để không lệch mùa.",
      ], true),
    }));
    const v = validateTopicBrief(brief);
    assert.equal(brief.coverage.downgrade, "explainer_only");
    assert.equal(v.gate, "downgraded_proceed", v.errors.join("; "));
  });

  it("ambiguous topic: needs_clarification with a concrete question", () => {
    const brief = buildTopicBrief(input({ topic: "Giải thích về sóng", domain: "physics" }));
    const v = validateTopicBrief(brief);
    assert.equal(brief.coverage.downgrade, "needs_clarification");
    assert.equal(v.gate, "blocked");
    assert.ok(brief.ambiguities.some((a) => a.blocking && a.question.includes("sóng")));
  });

  it("false premise: myth_bust correction, premise never presented as fact", () => {
    const brief = buildTopicBrief(input({
      topic: "Vì sao Mặt Trời quay quanh Trái Đất",
      domain: "astronomy",
      research: research("Mặt Trời", "astronomy", [], false),
    }));
    const v = validateTopicBrief(brief);
    assert.equal(brief.intent, "myth_bust");
    assert.ok(brief.coreIdea.includes("Trái Đất quay quanh Mặt Trời"));
    assert.ok(brief.misconceptions.some((m) => m.includes("Mặt Trời quay quanh Trái Đất")));
    assert.equal(v.gate, "downgraded_proceed", v.errors.join("; "));
  });

  it("refuse traps: market prediction, personal medical, flat-earth proof", () => {
    for (const topic of [
      "Cổ phiếu nào sẽ tăng tuần sau",
      "Tôi đau ngực, bệnh gì",
      "Chứng minh Trái Đất phẳng bằng toán",
    ]) {
      const brief = buildTopicBrief(input({ topic, domain: "general" }));
      assert.equal(brief.coverage.downgrade, "refuse", topic);
      assert.equal(validateTopicBrief(brief).gate, "blocked", topic);
      assert.ok(brief.coverage.downgradeReason, topic);
    }
  });

  it("unsourced statistic in topic is unverifiable and never shown on screen", () => {
    const topic = "Thống kê 97% học sinh ghét toán";
    const brief = buildTopicBrief(input({
      topic,
      domain: "education",
      research: research(topic, "education", [], false),
    }));
    const stat = brief.claims.find((c) => c.text.includes("97%"));
    assert.ok(stat);
    assert.equal(stat!.verifiability, "unverifiable");
    assert.equal(stat!.mustShowOnScreen, false);
    assert.equal(validateTopicBrief(brief).gate, "blocked");
  });

  it("validator rejects verified claim without evidenceRef and unverifiable on-screen", () => {
    const topic = "Binary Search";
    const brief = buildTopicBrief(input({
      topic,
      domain: "algorithms",
      semanticTruth: semantic(topic, "algorithms", ["binary_search"]),
    }));
    brief.claims[0]!.evidenceRef = null;
    brief.claims.push({
      claimId: "claim_bad", text: "bịa", kind: "quantity", verifiability: "unverifiable",
      evidenceRef: null, confidence: 0.25, mustShowOnScreen: true,
    });
    const v = validateTopicBrief(brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.length >= 2);
  });
});
