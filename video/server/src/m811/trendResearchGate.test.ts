import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  adaptResearchClaims,
  classifyEconomicsDomain,
  rankTrendCandidates,
} from "./trendResearchGate.js";
import { classifyTopicDomain, TrendHunterAgent } from "../agents/trendHunter.js";
import { classifyGeneralDomain } from "./generalResearch.js";
import { listAutonomousCandidatePool, selectAutonomousTopic } from "./topicAndResearch.js";
import { buildTopicBrief, validateTopicBrief } from "./topicBrief.js";
import { refineResearchClaims, buildCuratedViralResearchClaims } from "../agents/research.js";

describe("issue #4 TrendHunter + Research trước gate", () => {
  it("rankedCandidates trước selection: scoreBreakdown tính thật, novelty phạt produced", () => {
    const ranked = rankTrendCandidates({
      candidatePool: [
        { topic: "Merge Sort Algorithm", source: "AUTONOMOUS_CURATED_CATALOG" },
        { topic: "COFER: tỷ trọng đô la trong dự trữ ngoại hối toàn cầu?", source: "USER_TOPIC_QUEUE", evidenceUrl: "https://data.imf.org/cofer" },
      ],
      producedTopics: [{ topic: "Merge Sort Algorithm" }],
    });
    assert.equal(ranked[0]!.topic.startsWith("COFER"), true);
    assert.equal(ranked[0]!.domain, "economics");
    assert.equal(ranked[0]!.evidenceUrl, "https://data.imf.org/cofer");
    assert.ok(ranked[0]!.scoreBreakdown.evidence === 1);
    const produced = ranked.find((c) => c.topic === "Merge Sort Algorithm")!;
    assert.ok(produced.scoreBreakdown.novelty < 0.2, "đã produced thì novelty thấp");
    for (const c of ranked) {
      assert.ok(c.score > 0 && c.score <= 1);
      assert.equal(c.score, c.scoreBreakdown.total);
      assert.ok(c.angle && c.hook && c.source);
    }
  });

  it("job không ép topic: selection truy vết tới Trend output + source trên job record", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue4-"));
    const queuePath = path.join(dir, "queue.json");
    const pool = listAutonomousCandidatePool({ queuePath, preferViralFormats: false });
    assert.ok(pool.length > 3);
    const hunter = new TrendHunterAgent();
    const res = await hunter.execute(
      { topic: pool[0]!.topic, language: "vi", candidatePool: pool, producedTopics: [] },
      { jobId: "j4", workflowId: "w4", userId: "u", budgetCents: 0, spentCents: 0, logger: () => {} }
    );
    assert.equal(res.success, true);
    const ranked = res.data!.rankedCandidates;
    assert.ok(ranked.length >= 3);
    const selection = selectAutonomousTopic({
      queuePath, producedTopics: [], preferViralFormats: false, trendRankedCandidates: ranked,
    });
    assert.ok(selection.trendRanking && selection.trendRanking.length >= 3);
    assert.ok(selection.selectedTrend, "selectedTrend phải tồn tại");
    assert.equal(selection.selectedTrend!.topic, selection.selectedTopic);
    assert.equal(selection.selectedAngle, selection.selectedTrend!.angle);
    assert.ok(selection.selectedTrend!.source.length > 0);
    assert.ok(selection.selectedTrend!.scoreBreakdown.total > 0);
  });

  it("cấm verified khi source freellm/curated_stem/local_niche_bank", () => {
    const gate = adaptResearchClaims([
      { text: "Claim từ LLM", sources: ["freellm"], claimedVerified: true, mustShowOnScreen: true },
      { text: "Claim curated", sources: ["curated_stem:iss"], claimedVerified: true, mustShowOnScreen: true },
      { text: "Claim bank", sources: ["local_niche_bank"], claimedVerified: true, mustShowOnScreen: true },
      { text: "Claim có nguồn thật", sources: ["openalex:W1"], sourceUrl: "https://doi.org/10.1000/xyz123", doi: "10.1000/xyz123", mustShowOnScreen: true },
    ]);
    assert.deepEqual(gate.claims.slice(0, 3).map((c) => c.verified), [false, false, false]);
    assert.deepEqual(gate.claims.slice(0, 3).map((c) => c.mustShowOnScreen), [false, false, false]);
    assert.ok(gate.claims.slice(0, 3).every((c) => c.downgraded && c.downgradeReason));
    assert.equal(gate.claims[3]!.verified, true);
    assert.equal(gate.claims[3]!.mustShowOnScreen, true);
    assert.equal(gate.claims[3]!.doi, "10.1000/xyz123");
    // ResearchAgent refine cũng không tự phong verified
    const refined = refineResearchClaims(
      [{ claim: "Merge Sort Algorithm splits arrays", verified: true, confidence: 0.9, sources: ["freellm"] }],
      "Merge Sort Algorithm"
    );
    assert.equal(refined[0]!.verified, false);
    const curated = buildCuratedViralResearchClaims("ISS Microgravity Myth");
    assert.ok(curated.length >= 2 && curated.every((c) => c.verified === false));
  });

  it("mustShow thiếu nguồn → downgrade rõ; claim bịa số → gate blocked", () => {
    const downgrade = adaptResearchClaims([
      { text: "Cơ chế không số liệu", sources: ["freellm"], mustShowOnScreen: true },
    ]);
    assert.equal(downgrade.gate, "downgraded_proceed");
    assert.equal(downgrade.claims[0]!.mustShowOnScreen, false);

    const fabricatedVsSource = adaptResearchClaims([
      {
        text: "Tỷ trọng đô la là 99.9% năm 2024",
        sourceUrl: "https://data.imf.org/cofer",
        sourceText: "The dollar share was 58.4 percent in 2024.",
        mustShowOnScreen: true,
      },
    ]);
    assert.equal(fabricatedVsSource.gate, "blocked");
    assert.match(fabricatedVsSource.blockedReasons.join(" "), /bịa số/);

    const fabricatedNoSource = adaptResearchClaims([
      { text: "Con số bịa 12345 đơn vị", sources: ["local_niche_bank"], mustShowOnScreen: true },
    ]);
    assert.equal(fabricatedNoSource.gate, "blocked");
  });

  it("COFER → domain economics ở mọi lớp phân loại, không còn general", () => {
    const topic = "COFER IMF: tỷ trọng đô la trong dự trữ ngoại hối toàn cầu thay đổi ra sao?";
    assert.equal(classifyEconomicsDomain(topic), "economics");
    assert.equal(classifyTopicDomain(topic), "economics");
    assert.equal(classifyGeneralDomain(topic).domain, "economics");
    assert.equal(classifyTopicDomain("Stablecoin và dự trữ ngoại hối"), "economics");
  });

  it("TopicBrief: 100% mustShow sourced có sourceUrl/DOI hoặc validate blocked", () => {
    const gate = adaptResearchClaims([
      { text: "Dự trữ ngoại hối toàn cầu có tỷ trọng đô la giảm dần", sourceUrl: "https://data.imf.org/cofer", mustShowOnScreen: true },
      { text: "Claim LLM không nguồn", sources: ["freellm"], mustShowOnScreen: true },
    ]);
    const brief = buildTopicBrief({
      jobId: "j4-brief",
      selection: {
        selectedTopic: "COFER tỷ trọng đô la dự trữ ngoại hối", normalizedTopic: "cofer",
        domain: "general", language: "vi", sourcePriorityUsed: "USER_TOPIC_QUEUE",
        configuredBrandId: "mathbits", configuredNicheId: null, rationale: "test",
        rotationUsed: false, trendingClaimed: false, candidatesEvaluated: [],
        selectedAt: new Date().toISOString(),
      },
      research: {
        topic: "COFER", domain: "general", establishedFacts: [], modelAssumptions: [],
        uncertainties: [], domainVerificationChecks: [], sourceProvenance: [],
        fabricatedCitations: false,
      } as never,
      semanticTruth: {
        originalTopic: "COFER", normalizedTopic: "cofer", language: "vi", domain: "general",
        subdomain: "general", coreConcepts: ["COFER"], relatedConcepts: [], conceptDependencies: [],
        learningObjectives: ["Hiểu COFER"], relevantAlgorithms: [], relevantScientificModels: [],
        expectedVisualRepresentations: [], excludedConcepts: [], recommendedMode: "2D",
        confidence: 0.5, evidenceSource: "test",
      } as never,
      p1Semantic: null,
      p1SemanticValid: false,
      researchClaims: gate.claims,
      language: "vi",
    });
    assert.equal(brief.domain, "economics");
    const mustShow = brief.claims.filter((c) => c.mustShowOnScreen);
    assert.ok(mustShow.length >= 1);
    for (const c of mustShow.filter((x) => x.verifiability === "sourced")) {
      assert.ok(c.sourceUrl || c.doi, `${c.claimId} mustShow sourced thiếu nguồn`);
    }
    assert.ok(!brief.claims.some((c) => c.text.includes("không nguồn") && c.mustShowOnScreen));

    // Ép mustShow sourced không nguồn → validate phải blocked
    const bad = structuredClone(brief);
    const target = bad.claims.find((c) => c.verifiability === "sourced")!;
    target.sourceUrl = null; target.doi = null; target.mustShowOnScreen = true;
    const validation = validateTopicBrief(bad);
    assert.equal(validation.gate, "blocked");
    assert.match(validation.errors.join(" "), /mustShow sourced thiếu sourceUrl\/DOI/);
  });
});
