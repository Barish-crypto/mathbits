/** Abigail 2026-12-15: Birthday 90s lặp 3 cảnh gốc x5 — cấm loop, tiến triển 15 ý. */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan, validateDesignPlan, eyePathTravel } from "./designPlan.js";
import { buildTopicBrief } from "./topicBrief.js";
import { splitKaraokeCaptionChunks, auditCaptionCueFragments } from "../m89/videoLocalization.js";

function planFor(topic: string, fact: string, domain = "mathematics") {
  const sem: any = {
    originalTopic: topic, normalizedTopic: topic, language: "vi", domain,
    subdomain: domain, coreConcepts: [topic], relatedConcepts: [], conceptDependencies: [],
    learningObjectives: ["Hiểu cơ chế đếm cặp ghép làm xác suất tăng nhanh"],
    relevantAlgorithms: [], relevantScientificModels: [],
    expectedVisualRepresentations: [], excludedConcepts: ["sinh nhật không đều"],
    recommendedMode: "2D", confidence: 0.9, evidenceSource: "golden",
  };
  const b = buildTopicBrief({
    jobId: "job_prog",
    selection: { selectedTopic: topic, normalizedTopic: topic, domain, language: "vi", sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits", configuredNicheId: null, rationale: "golden", rotationUsed: false, trendingClaimed: false, candidatesEvaluated: [], selectedAt: new Date().toISOString() } as any,
    research: { topic, domain, establishedFacts: [fact], modelAssumptions: [], uncertainties: [], sourceProvenance: [{ sourceId: "src", kind: "canonical_semantic_model", label: "golden", consulted: true }], domainVerificationChecks: [{ checkId: "c", domain, statement: "golden", passed: true, basis: "golden" }], fabricatedCitations: false, completedAt: new Date().toISOString() } as any,
    semanticTruth: sem, p1Semantic: null, p1SemanticValid: false, language: "vi",
  });
  const plan = buildDesignPlan({ brief: b, semanticTruth: sem, audioMode: "voice_and_music" })!;
  return { b, plan };
}

describe("90s tiến triển 15 ý, không lặp cảnh", () => {
  it("Birthday: 15 cảnh không trùng, arc 183->cặp->23->hash, caption sạch", () => {
    const { b, plan } = planFor(
      "Birthday Paradox 23 People Quiz",
      "Với 23 người, số cặp ghép là 253 và xác suất ít nhất hai người trùng sinh nhật khoảng 50.7%."
    );
    assert.equal(plan.scenes.length, 15);
    const narrations = plan.scenes.map((s) => s.narration ?? "");
    assert.equal(new Set(narrations).size, 15, narrations.join(" | "));
    const objectives = plan.scenes.map((s) => s.objective);
    assert.equal(new Set(objectives).size, 15);
    const all = narrations.join(" ");
    for (const beat of ["một trăm tám mươi ba", "cặp", "hai mươi ba", "băm"])
      assert.ok(all.includes(beat), `thiếu ${beat}`);
    for (const s of plan.scenes) {
      assert.deepEqual(auditCaptionCueFragments(s.captionCues), [], JSON.stringify(s.captionCues));
      for (const c of s.captionCues) assert.ok(!/^[—\-–]/.test(c.text.trim()), c.text);
    }
    assert.ok(eyePathTravel(plan.scenes) >= 0.8);
    const v = validateDesignPlan(plan, b);
    assert.ok(!v.errors.some((e) => e.includes("SCENE_REPEATED")), v.errors.join("; "));
  });
  it("chủ đề khác cũng 15 ý không trùng", () => {
    const { plan } = planFor(
      "Binary Search: 1.000.000 số, chỉ 20 lần đoán",
      "Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, tối đa 20 lần đoán.",
      "algorithms"
    );
    assert.equal(plan.scenes.length, 15);
    assert.equal(new Set(plan.scenes.map((s) => s.narration ?? "")).size, 15);
    assert.equal(new Set(plan.scenes.map((s) => s.visual.description)).size, 15);
  });
  it("karaoke không mảnh cụt dấu gạch/một từ", () => {
    const chunks = splitKaraokeCaptionChunks("Mấy người để trùng sinh nhật? — tin tặc lợi dụng băm cần dài hơn");
    for (const c of chunks) {
      assert.ok(!/^[—\-–]/.test(c), c);
      assert.ok(c.split(/\s+/).length > 1, c);
    }
    assert.ok(auditCaptionCueFragments([{ text: "— tin tặc lợi" }]).length > 0);
  });
});
