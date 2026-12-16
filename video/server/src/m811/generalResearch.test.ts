import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  conductGeneralResearch,
  classifyGeneralDomain,
  defaultGeneralFetchers,
  type GeneralResearchSource,
  type GeneralSourceFetcher,
} from "./generalResearch.js";
import { buildTopicBrief, validateTopicBrief } from "./topicBrief.js";
import { buildDesignPlan, validateDesignPlan } from "./designPlan.js";
import { isValidM811Transition } from "./types.js";
import type { M810SemanticTruth } from "../m810/types.js";
import type { M811ResearchRecord, M811TopicSelectionRecord } from "./types.js";

function source(over: Partial<GeneralResearchSource> & { sourceId: string; title: string; abstract: string }): GeneralResearchSource {
  return {
    provider: "openalex",
    doi: `10.1000/${over.sourceId.replace(/[^a-z0-9]+/gi, ".")}`,
    url: null,
    year: 2021,
    authors: ["A. Researcher"],
    venue: "Journal of Examples",
    workType: "article",
    citedByCount: 120,
    relevance: 0,
    quality: 0,
    retrievedAt: new Date().toISOString(),
    ...over,
  };
}

function fetcher(provider: GeneralSourceFetcher["provider"], sources: GeneralResearchSource[]): GeneralSourceFetcher {
  return { provider, fetchSources: async () => sources };
}

const SKY_SOURCES: GeneralResearchSource[] = [
  source({
    sourceId: "openalex:W1",
    title: "Rayleigh scattering and the blue sky",
    abstract:
      "Sunlight is scattered by air molecules much more strongly at short wavelengths, with scattering intensity proportional to the inverse fourth power of wavelength. Blue light around 450 nm is therefore scattered far more than red light around 650 nm, which makes the daytime sky appear blue to an observer on the ground.",
  }),
  source({
    sourceId: "crossref:10.1000/sky2",
    provider: "crossref",
    title: "Why the sky is blue: molecular scattering of sunlight",
    abstract:
      "Molecular Rayleigh scattering preferentially redirects short wavelength sunlight, so blue light around 450 nm reaches the eye from every direction in the sky. The inverse fourth power wavelength dependence explains why blue dominates over red light around 650 nm during the day.",
  }),
  source({
    sourceId: "openalex:W3",
    title: "Atmospheric optics and sky colour",
    abstract:
      "The colour of the clear sky results from Rayleigh scattering by nitrogen and oxygen molecules in the atmosphere. Because scattering grows rapidly as wavelength decreases, the scattered light reaching an observer is dominated by blue wavelengths rather than longer red wavelengths.",
  }),
];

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

function semantic(topic: string, domain: string): M810SemanticTruth {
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
    relevantAlgorithms: [],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.4,
    evidenceSource: "golden-test",
  };
}

function emptyResearch(topic: string, domain: string): M811ResearchRecord {
  return {
    topic,
    domain,
    establishedFacts: [],
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [],
    domainVerificationChecks: [
      { checkId: "golden_check", domain, statement: "golden", passed: false, basis: "golden" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

describe("general research golden topics (fixture sources, no network)", () => {
  it("classifies general domains vi/en", () => {
    assert.equal(classifyGeneralDomain("Vì sao bầu trời xanh").domain, "physics");
    assert.equal(classifyGeneralDomain("Lạm phát làm tiền mất giá thế nào").domain, "economics");
    assert.equal(classifyGeneralDomain("Đế chế La Mã sụp đổ").domain, "history");
  });

  it("general topic with corroborating sources: sufficient, sourced claims, explainer_only Format C", async () => {
    const topic = "Vì sao bầu trời xanh";
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("openalex", SKY_SOURCES.slice(0, 2)), fetcher("crossref", SKY_SOURCES.slice(1))],
      disableLlm: true,
    });
    assert.equal(general.status, "sufficient", general.reasons.join(" "));
    assert.ok(general.primarySources.length >= 2);
    assert.ok(general.primarySources.every((s) => s.title && (s.doi || s.url)));
    const corr = general.claims.filter((c) => c.support === "corroborated");
    assert.ok(corr.length > 0);
    // v5: corroborated phải kèm excerpt nguyên văn cùng-claim từ nguồn thứ hai.
    assert.ok(corr.every((c) => (c.corroboration?.length ?? 0) > 0 && c.corroboration![0]!.excerpt.length >= 30));

    const brief = buildTopicBrief({
      jobId: "job_general",
      selection: selection(topic, "physics"),
      research: emptyResearch(topic, "physics"),
      semanticTruth: semantic(topic, "physics"),
      p1Semantic: null,
      p1SemanticValid: false,
      generalResearch: general,
      language: "vi",
    });
    const v = validateTopicBrief(brief);
    assert.equal(brief.coverage.mode, "sourced_research");
    assert.equal(brief.coverage.downgrade, "explainer_only");
    assert.equal(v.gate, "downgraded_proceed", v.errors.join("; "));
    assert.ok(brief.claims.some((c) => c.verifiability === "sourced" && c.evidenceRef));
    assert.ok(brief.provenance.some((p) => p.doi && p.title));

    const plan = buildDesignPlan({
      brief,
      selection: selection(topic, "physics"),
      research: emptyResearch(topic, "physics"),
      semanticTruth: semantic(topic, "physics"),
      p1Creative: null,
      audioMode: "music_only",
    });
    assert.ok(plan, "DesignPlan must exist for sourced explainer");
    assert.equal(plan!.format, "C_explainer_voice");
    assert.equal(validateDesignPlan(plan!, brief).gate !== "blocked", true);
  });

  it("weak single source: insufficient, brief refuses instead of faking universal", async () => {
    const topic = "Vì sao bầu trời xanh";
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("openalex", [SKY_SOURCES[0]!])],
      disableLlm: true,
    });
    assert.equal(general.status, "insufficient", general.reasons.join(" "));
    const brief = buildTopicBrief({
      jobId: "job_weak",
      selection: selection(topic, "physics"),
      research: emptyResearch(topic, "physics"),
      semanticTruth: semantic(topic, "physics"),
      p1Semantic: null,
      p1SemanticValid: false,
      generalResearch: general,
      language: "vi",
    });
    assert.equal(brief.coverage.downgrade, "refuse");
    assert.equal(validateTopicBrief(brief).gate, "blocked");
  });

  it("conflicting numeric sources: conflicting claims never become backbone", async () => {
    const topic = "Nhiệt độ sôi của nước trên đỉnh núi cao";
    const a = source({
      sourceId: "openalex:boil1",
      title: "Boiling point of water at high mountain altitude",
      abstract:
        "At high mountain altitude the boiling point of water falls because atmospheric pressure is lower, reaching about 70 degrees on a summit near 8000 metres. Lower pressure means water vapour bubbles can form at a lower temperature than at sea level.",
    });
    const b = source({
      sourceId: "crossref:boil2",
      provider: "crossref",
      title: "Water boiling temperature on high mountain summits",
      abstract:
        "Measurements on a high mountain summit near 8000 metres report the boiling point of water at about 85 degrees because atmospheric pressure is lower. Lower pressure means water vapour bubbles can form at a lower temperature than at sea level.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("openalex", [a]), fetcher("crossref", [b])],
      disableLlm: true,
    });
    assert.ok(
      general.claims.some((c) => c.support === "conflicting"),
      `expected a conflicting claim, got ${JSON.stringify(general.claims.map((c) => c.support))}`
    );
    const brief = buildTopicBrief({
      jobId: "job_conflict",
      selection: selection(topic, "physics"),
      research: emptyResearch(topic, "physics"),
      semanticTruth: semantic(topic, "physics"),
      p1Semantic: null,
      p1SemanticValid: false,
      generalResearch: general,
      language: "vi",
    });
    // Claim mâu thuẫn không được mustShowOnScreen / làm xương sống sourced.
    assert.ok(
      brief.claims
        .filter((c) => c.text.includes("70") || c.text.includes("85"))
        .every((c) => !c.mustShowOnScreen)
    );
  });

  it("no sources / live disabled: unavailable, brief refuses honestly", async () => {
    const general = await conductGeneralResearch("Chủ đề bất kỳ nào đó", {
      fetchers: [],
      disableLlm: true,
    });
    assert.equal(general.status, "unavailable");
    assert.equal(general.claims.length, 0);
    const brief = buildTopicBrief({
      jobId: "job_none",
      selection: selection("Chủ đề bất kỳ nào đó", "general"),
      research: emptyResearch("Chủ đề bất kỳ nào đó", "general"),
      semanticTruth: semantic("Chủ đề bất kỳ nào đó", "general"),
      p1Semantic: null,
      p1SemanticValid: false,
      generalResearch: general,
      language: "vi",
    });
    assert.equal(brief.coverage.downgrade, "refuse");
    assert.equal(validateTopicBrief(brief).gate, "blocked");
  });

  it("LLM synthesis: numeric claim must exist in cited source, fake source dropped", async () => {
    const topic = "Vì sao bầu trời xanh";
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("openalex", SKY_SOURCES.slice(0, 2)), fetcher("crossref", SKY_SOURCES.slice(1))],
      llmSynthesize: async () =>
        JSON.stringify({
          claims: [
            {
              text: "Ánh sáng xanh khoảng 450 nm bị tán xạ mạnh hơn ánh sáng đỏ nên bầu trời trông xanh.",
              kind: "mechanism",
              evidenceSourceIds: ["openalex:W1", "crossref:10.1000/sky2"],
            },
            {
              text: "Bầu trời xanh vì 97% ánh sáng bị giữ lại trong khí quyển.",
              kind: "quantity",
              evidenceSourceIds: ["openalex:W1"],
            },
            {
              text: "Một claim bịa nguồn hoàn toàn không có thật trong hệ thống.",
              kind: "mechanism",
              evidenceSourceIds: ["openalex:FAKE"],
            },
          ],
        }),
    });
    assert.equal(general.llmAssisted, true);
    assert.ok(general.claims.some((c) => c.text.includes("450")));
    assert.ok(!general.claims.some((c) => c.text.includes("97%")), "unsourced numeric must be dropped");
    assert.ok(!general.claims.some((c) => c.text.includes("bịa nguồn")));
    assert.equal(general.status, "sufficient", general.reasons.join(" "));
  });

  it("clarification state machine: RESEARCHING pauses, resume requeues same job", () => {
    assert.equal(isValidM811Transition("RESEARCHING", "AWAITING_CLARIFICATION"), true);
    assert.equal(isValidM811Transition("AWAITING_CLARIFICATION", "QUEUED"), true);
    assert.equal(isValidM811Transition("AWAITING_CLARIFICATION", "CANCELLED"), true);
    assert.equal(isValidM811Transition("AWAITING_CLARIFICATION", "COMPLETED"), false);
    assert.equal(isValidM811Transition("RESEARCHING", "COMPLETED"), false);
  });

  it("v5: topic-only overlap across a whole abstract does NOT corroborate", async () => {
    const topic = "central bank gold purchases foreign reserves";
    const primary = source({
      sourceId: "crossref:10.1000/weiss-like",
      provider: "crossref",
      title: "Central bank gold purchases and the dollar in international reserves",
      abstract:
        "Gold purchases are more consistent with most countries pursuing a modest diversification of international reserves that does not solely target a reduced dollar share. Central banks have managed gold and dollar reserves in recent decades.",
    });
    // Nguồn thứ hai khớp CHỦ ĐỀ khắp abstract nhưng không câu nào hỗ trợ
    // cùng mệnh đề (thuật ngữ rải rác từng câu) — lỗi QA Paul vòng 4.
    const topicOnly = source({
      sourceId: "europepmc:PPRtopic",
      provider: "europepmc",
      workType: "preprint",
      title: "Gold and the global economy",
      abstract:
        "Gold has a long monetary history in many countries. The dollar remains central to global finance and trade. Reserves are held by central banks for many reasons. Diversification is a common portfolio concept in textbooks. Purchases of assets happen every day in markets.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [primary]), fetcher("europepmc", [topicOnly])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("modest diversification"));
    assert.ok(claim, "primary claim extracted");
    assert.equal(claim!.support, "single_source", "topic overlap must not corroborate");
    assert.ok(!claim!.corroboration?.length);
  });

  it("v5: same-claim excerpt from second source corroborates and is stored", async () => {
    const topic = "central bank gold purchases foreign reserves";
    const primary = source({
      sourceId: "crossref:10.1000/weiss-like",
      provider: "crossref",
      title: "Central bank gold purchases and the dollar in international reserves",
      abstract:
        "Gold purchases are more consistent with most countries pursuing a modest diversification of international reserves that does not solely target a reduced dollar share. Central banks have managed gold and dollar reserves in recent decades.",
    });
    const supporter = source({
      sourceId: "europepmc:PPRsupport",
      provider: "europepmc",
      workType: "preprint",
      title: "How gold is reshaping the global economy",
      abstract:
        "The global monetary order is shifting in visible ways. Importantly, most of these countries are not systematically reducing dollar holdings alongside their gold purchases. For most countries, this reflects portfolio diversification, not a deliberate campaign to dethrone the dollar.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [primary]), fetcher("europepmc", [supporter])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("modest diversification"));
    assert.ok(claim, "primary claim extracted");
    assert.equal(claim!.support, "corroborated");
    assert.equal(claim!.corroboration?.[0]?.sourceId, "europepmc:PPRsupport");
    assert.ok(claim!.corroboration![0]!.excerpt.includes("not systematically reducing dollar holdings"));
    assert.equal(claim!.corroboration![0]!.workType, "preprint", "preprint weight disclosed");
    assert.ok(claim!.evidenceSourceIds.includes("europepmc:PPRsupport"));
  });

  it("v5: Europe PMC fetcher is in production default fetchers", () => {
    const providers = defaultGeneralFetchers({}).map((f) => f.provider);
    assert.deepEqual(providers, ["openalex", "crossref", "europepmc"]);
    assert.deepEqual(defaultGeneralFetchers({ RESEARCH_LIVE: "0" }), []);
  });
});
