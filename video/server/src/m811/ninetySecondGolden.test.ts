/** Abigail 2026-12-15: mặc định 90s, ~15 cảnh ngắn, nội dung sâu; explicit thắng. */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import { normalizeM811CreateOptions } from "./createOptions.js";
import { CURATED_STEM_REGISTRY, resolveCuratedDiagramType } from "../m87/curatedStemRegistry.js";

function brief() {
  const topic = "Binary Search: 1.000.000 số, chỉ 20 lần đoán";
  const sem: any = {
    originalTopic: topic, normalizedTopic: topic, language: "vi", domain: "algorithms",
    subdomain: "algorithms", coreConcepts: [topic], relatedConcepts: [], conceptDependencies: [],
    learningObjectives: ["Hiểu mỗi lần so sánh loại bỏ một nửa khoảng tìm kiếm"],
    relevantAlgorithms: ["binary_search"], relevantScientificModels: [],
    expectedVisualRepresentations: [], excludedConcepts: ["dữ liệu chưa sắp xếp"],
    recommendedMode: "2D", confidence: 0.9, evidenceSource: "golden",
  };
  const b = buildTopicBrief({
    jobId: "job_90s",
    selection: { selectedTopic: topic, normalizedTopic: topic, domain: "algorithms", language: "vi", sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits", configuredNicheId: null, rationale: "golden", rotationUsed: false, trendingClaimed: false, candidatesEvaluated: [], selectedAt: new Date().toISOString() } as any,
    research: { topic, domain: "algorithms", establishedFacts: ["Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, nên tối đa ceil(log2(1.000.000)) = 20 lần đoán."], modelAssumptions: [], uncertainties: [], sourceProvenance: [{ sourceId: "src", kind: "canonical_semantic_model", label: "golden", consulted: true }], domainVerificationChecks: [{ checkId: "c", domain: "algorithms", statement: "golden", passed: true, basis: "golden" }], fabricatedCitations: false, completedAt: new Date().toISOString() } as any,
    semanticTruth: sem, p1Semantic: null, p1SemanticValid: false, language: "vi",
  });
  return { b, sem };
}

describe("90s mặc định + nội dung sâu + cụm cảnh curated", () => {
  it("create options và DesignPlan mặc định 90s/15 cảnh, không cảnh tĩnh dài", () => {
    const opts = normalizeM811CreateOptions({});
    assert.equal(opts.durationTargetSec, 90);
    assert.equal(opts.durationExplicit, false);
    const { b, sem } = brief();
    const plan = buildDesignPlan({ brief: b, semanticTruth: sem })!;
    assert.equal(plan.durationTargetSec, 90);
    assert.equal(plan.scenes.length, 15);
    for (const s of plan.scenes) assert.ok(s.endSec - s.startSec <= 8, `scene ${s.sceneIndex} quá dài`);
    const objectives = plan.scenes.map((s) => s.objective).join(" ");
    for (const beat of ["hiểu lầm", "cơ chế nhân quả", "ví dụ cụ thể", "con số có nguồn", "giới hạn", "Payoff"])
      assert.ok(objectives.includes(beat), `thiếu nhịp ${beat}`);
    assert.equal(validateDesignPlan(plan, b).gate, "proceed");
  });
  it("duration tường minh vẫn thắng", () => {
    const { b, sem } = brief();
    const plan = buildDesignPlan({ brief: b, semanticTruth: sem, durationTargetSec: 24 })!;
    assert.equal(plan.durationTargetSec, 24);
    assert.equal(normalizeM811CreateOptions({ durationTargetSec: 24 }).durationExplicit, true);
    // Explicit short duration must derive scenes, not inherit 15 and self-block.
    assert.equal(normalizeM811CreateOptions({ durationTargetSec: 12 }).sceneCount, 2);
    assert.equal(normalizeM811CreateOptions({ durationTargetSec: 12, sceneCount: 3 }).sceneCount, 3);
  });
  it("không chủ đề curated nào còn concept_map", () => {
    const left = CURATED_STEM_REGISTRY.filter((s) => resolveCuratedDiagramType(s) === "concept_map");
    assert.deepEqual(left.map((s) => s.id), []);
  });
});
