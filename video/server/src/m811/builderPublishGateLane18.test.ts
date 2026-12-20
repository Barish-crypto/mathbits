import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDesignPlan } from "./designPlan.js";

/** Làn 18: builder không sinh plan tự vi phạm cổng publishable. */
function issBrief(): any {
  const claim = (id: string, text: string) => ({
    claimId: id, text, kind: "quantity", verifiability: "canonical",
    evidenceRef: "curated:iss", confidence: 0.9, mustShowOnScreen: true,
  });
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "job_iss_builder",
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
    representationCandidates: [{ kind: "concept_explainer", feasibility: 0.9, reason: "quỹ đạo" }],
    coverage: { mode: "canonical_semantic", confidence: 0.82, downgrade: "explainer_only", downgradeReason: null },
    provenance: [],
    createdAt: new Date().toISOString(),
  };
}

describe("builder publish gate (làn 18)", () => {
  it("myth đơn giản music-only: rút 24-45s, payoff sớm, cover/caption sạch", () => {
    const plan = buildDesignPlan({
      brief: issBrief(), durationTargetSec: 90, sceneCount: 15,
    } as any);
    assert.ok(plan);
    assert.ok(plan.durationTargetSec >= 24 && plan.durationTargetSec <= 45,
      `duration=${plan.durationTargetSec}`);
    assert.ok(plan.payoff.atSec <= 40, `payoffAt=${plan.payoff.atSec}`);
    assert.ok(plan.scenes.length <= 9, `scenes=${plan.scenes.length}`);
    assert.notEqual(plan.cover.title, "Tốc quỹ đạo");
    assert.ok(!/\s\d+\.\s+[A-ZÀ-Ỹ]/.test(plan.captionPost.text),
      `caption=${plan.captionPost.text}`);
    const captionTexts = plan.scenes.flatMap((s) => s.captionCues.map((c) => c.text));
    assert.ok(!captionTexts.some((t) => /^(Hiểu lầm thường gặp|Cơ chế nhân quả):?$/.test(t.trim())),
      `captions=${captionTexts.join(" | ")}`);
    assert.ok(!captionTexts.some((t) => /≈\s*\?/.test(t)),
      `captions=${captionTexts.join(" | ")}`);
    const elements = plan.scenes.flatMap((s) => s.visual.mechanism?.elements ?? []);
    assert.ok(!elements.includes("tốc quỹ đạo"), `elements=${elements.join(",")}`);
  });
});
