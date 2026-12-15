import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildM810SemanticTruth } from "../m810/skillRouter.js";
import { classifyGeneralDomain } from "./generalResearch.js";
import { adaptGhiPackageToTopicBrief, GHI_COFER_EXAMPLE_PACKAGE } from "./ghiTopicAdapter.js";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { buildTopicBrief, validateTopicBrief } from "./topicBrief.js";
import { conductAutonomousResearch } from "./topicAndResearch.js";
import type { M811TopicSelectionRecord } from "./types.js";

const DOLLAR_TOPIC =
  "Vì sao tỷ trọng đô la Mỹ trong dự trữ ngoại hối toàn cầu đang giảm chậm khoảng 0,9 điểm phần trăm mỗi năm khi loại bỏ biến động tỷ giá, nhưng vẫn ở mức cao do khóa mạng lưới";

function selection(topic: string, domain: string): M811TopicSelectionRecord {
  return {
    selectedTopic: topic, normalizedTopic: topic, domain, language: "vi",
    sourcePriorityUsed: "USER_TOPIC_QUEUE", configuredBrandId: "mathbits",
    configuredNicheId: null, rationale: "regression", rotationUsed: false,
    trendingClaimed: false, candidatesEvaluated: [], selectedAt: new Date().toISOString(),
  };
}

describe("economics domain regression (phần trăm != pH)", () => {
  it("dollar-reserve topic is economics, never chemistry/carbon/pH", () => {
    const truth = buildM810SemanticTruth(DOLLAR_TOPIC, "vi");
    assert.notEqual(truth.domain, "chemistry", JSON.stringify(truth));
    assert.equal(truth.domain, "economics");
    assert.equal(classifyGeneralDomain(DOLLAR_TOPIC).domain, "economics");
    const research = conductAutonomousResearch(truth);
    const facts = research.establishedFacts.join(" ");
    assert.ok(!/carbon|thang đo pH|pH scale/i.test(facts), facts);
    const brief = buildTopicBrief({
      jobId: "job_dollar_regression", selection: selection(DOLLAR_TOPIC, truth.domain),
      research, semanticTruth: truth, p1Semantic: null, p1SemanticValid: false, language: "vi",
    });
    assert.notEqual(brief.domain, "chemistry");
    assert.ok(!brief.claims.some((c) => /carbon|\bpH\b/.test(c.text)), JSON.stringify(brief.claims));
    // Không còn đường downgraded_proceed với claim lệch domain: hoặc đi tiếp
    // bằng claim đúng domain, hoặc blocked+refuse để generalResearch chạy.
    const v = validateTopicBrief(brief);
    if (v.gate !== "blocked") {
      assert.ok(brief.claims.length > 0);
    } else {
      assert.equal(brief.coverage.downgrade, "refuse");
    }
  });

  it("real pH topic still routes to chemistry", () => {
    const truth = buildM810SemanticTruth("Thang đo pH và axit bazơ trung hòa nhau thế nào", "vi");
    assert.equal(truth.domain, "chemistry", JSON.stringify(truth));
  });

  it("COFER package 90s/15 scenes: eye zones >=3 and payoff <=80s", () => {
    const { topicBrief } = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, {
      jobId: "job_cofer_eye", rawTopic: GHI_COFER_EXAMPLE_PACKAGE.topic,
    });
    const truth = buildM810SemanticTruth(GHI_COFER_EXAMPLE_PACKAGE.topic, "vi");
    const plan = buildDesignPlan({
      brief: topicBrief, semanticTruth: truth, durationTargetSec: 90,
      formatOverride: "C_explainer_voice", audioMode: "voice_and_music",
    });
    assert.ok(plan, "plan null");
    assert.equal(plan!.scenes.length, 15);
    assert.ok(plan!.payoff.atSec <= 80, `payoff=${plan!.payoff.atSec}`);
    const zones = new Set(plan!.scenes.map((s) =>
      `${Math.min(2, Math.floor(s.eyePath.focalPoint.x * 3))},${Math.min(2, Math.floor(s.eyePath.focalPoint.y * 3))}`));
    assert.ok(zones.size >= 3, `zones=${[...zones].join(" ")}`);
    const v = validateDesignPlan(plan!, topicBrief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
  });
});
