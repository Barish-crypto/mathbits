/**
 * Golden tests lát cắt 6: bản địa hóa claim sourced EN → VI có validator,
 * không LLM thì unlocalized trung thực, không bịa bản dịch.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  claimDisplayText,
  localizeSourcedClaims,
  looksEnglish,
  validateLocalizedClaim,
} from "./claimLocalization.js";
import { buildDesignPlan } from "./designPlan.js";
import type { TopicBrief } from "./topicBrief.js";

function brief(): TopicBrief {
  return {
    schemaVersion: "topic-brief.v1",
    jobId: "job_loc",
    rawTopic: "Vì sao bầu trời xanh",
    normalizedTopic: "Vì sao bầu trời xanh",
    language: "vi",
    intent: "explain_concept",
    domain: "physics",
    subdomain: "optics",
    audience: { level: "general", assumedKnowledge: [] },
    learningObjective: "Hiểu vì sao bầu trời xanh.",
    coreIdea: "Tán xạ Rayleigh làm ánh sáng xanh tán xạ mạnh hơn.",
    claims: [
      {
        claimId: "claim_1",
        text: "Blue light around 450 nm is scattered far more than red light around 650 nm by Rayleigh scattering in the atmosphere.",
        kind: "mechanism",
        verifiability: "sourced",
        evidenceRef: "openalex:W1+crossref:10.1000/sky2",
        confidence: 0.7,
        mustShowOnScreen: true,
      },
      {
        claimId: "claim_2",
        text: "Mỗi lần đoán loại bỏ một nửa khoảng tìm kiếm.",
        kind: "mechanism",
        verifiability: "canonical",
        evidenceRef: "rule:test",
        confidence: 0.8,
        mustShowOnScreen: false,
      },
    ],
    misconceptions: [],
    excludedConcepts: [],
    ambiguities: [],
    representationCandidates: [
      { kind: "concept_explainer", feasibility: 0.6, reason: "explainer" },
    ],
    coverage: { mode: "sourced_research", confidence: 0.6, downgrade: "explainer_only", downgradeReason: "sourced" },
    provenance: [
      { sourceId: "openalex:W1", kind: "general_research:openalex", label: "Rayleigh", consulted: true, doi: "10.1000/w1" },
      { sourceId: "crossref:10.1000/sky2", kind: "general_research:crossref", label: "Sky", consulted: true, doi: "10.1000/sky2" },
    ],
    createdAt: new Date().toISOString(),
  };
}

describe("claim localization", () => {
  it("looksEnglish phân biệt claim sourced EN với tiếng Việt", () => {
    assert.equal(looksEnglish("Blue light is scattered by air molecules in the atmosphere."), true);
    assert.equal(looksEnglish("Ánh sáng xanh bị tán xạ bởi phân tử khí."), false);
  });

  it("validator chặn đổi số liệu và mất thuật ngữ khóa", () => {
    const original = brief().claims[0]!.text;
    assert.ok(validateLocalizedClaim(original, "Ánh sáng xanh khoảng 500 nm tán xạ mạnh hơn ánh sáng đỏ 650 nm nhờ tán xạ Rayleigh.").some((e) => e.includes("số liệu")));
    assert.ok(validateLocalizedClaim(original, "Ánh sáng xanh khoảng 450 nm tán xạ mạnh hơn ánh sáng đỏ 650 nm trong khí quyển.").some((e) => e.includes("Rayleigh")));
    assert.deepEqual(
      validateLocalizedClaim(original, "Ánh sáng xanh khoảng 450 nm bị tán xạ mạnh hơn nhiều so với ánh sáng đỏ 650 nm nhờ tán xạ Rayleigh trong khí quyển."),
      []
    );
  });

  it("LLM dịch qua validator: localizedText vào narration DesignPlan, gốc giữ nguyên", async () => {
    const { brief: localized, summary } = await localizeSourcedClaims(brief(), {
      localizer: async (claims) =>
        claims.map((c) => ({
          claimId: c.claimId,
          text: "Ánh sáng xanh khoảng 450 nm bị tán xạ mạnh hơn nhiều so với ánh sáng đỏ 650 nm nhờ tán xạ Rayleigh trong khí quyển.",
        })),
    });
    assert.equal(summary.status, "localized");
    assert.equal(localized.claims[0]!.text.includes("Blue light"), true);
    assert.ok(claimDisplayText(localized.claims[0]!).includes("Ánh sáng xanh"));
    const plan = buildDesignPlan({ brief: localized });
    assert.ok(plan);
    const narration = plan!.scenes.map((s) => s.narration ?? "").join(" ");
    assert.ok(narration.includes("Ánh sáng xanh"), narration);
    assert.equal(narration.includes("Blue light"), false);
  });

  it("không LLM: unlocalized trung thực, không bịa bản dịch", async () => {
    const { brief: out, summary } = await localizeSourcedClaims(brief(), {
      localizer: async () => null,
    });
    assert.equal(summary.status, "unlocalized");
    assert.deepEqual(summary.unlocalizedClaimIds, ["claim_1"]);
    assert.equal(out.claims[0]!.localizedText, undefined);
    assert.equal(out.localization?.status, "unlocalized");
  });

  it("bản dịch đổi số bị loại, claim giữ nguyên văn", async () => {
    const { brief: out, summary } = await localizeSourcedClaims(brief(), {
      localizer: async (claims) =>
        claims.map((c) => ({
          claimId: c.claimId,
          text: "Ánh sáng xanh khoảng 999 nm bị tán xạ mạnh hơn ánh sáng đỏ 650 nm nhờ tán xạ Rayleigh.",
        })),
    });
    assert.equal(summary.status, "unlocalized");
    assert.equal(out.claims[0]!.localizedText, undefined);
    assert.ok(summary.notes.some((n) => n.includes("validator")));
  });
});
