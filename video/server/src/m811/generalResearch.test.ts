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

  it("v6: excerpt dropping 'not' does NOT corroborate the negated claim (polarity gate)", async () => {
    const topic = "central bank gold purchases foreign reserves";
    const primary = source({
      sourceId: "crossref:10.1000/weiss-like",
      provider: "crossref",
      title: "Central bank gold purchases and the dollar in international reserves",
      abstract:
        "Gold purchases are more consistent with most countries pursuing a modest diversification of international reserves that does not solely target a reduced dollar share. Central banks have managed gold and dollar reserves in recent decades.",
    });
    // Cùng câu ủng hộ vòng 5 nhưng BỎ "not" — mệnh đề ngược (lỗ QA vòng 5).
    const flipped = source({
      sourceId: "europepmc:PPRflipped",
      provider: "europepmc",
      workType: "preprint",
      title: "How gold is reshaping the global economy",
      abstract:
        "The global monetary order is shifting in visible ways. Importantly, most of these countries are systematically reducing dollar holdings alongside their gold purchases. Portfolio choices are changing across reserve managers worldwide today.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [primary]), fetcher("europepmc", [flipped])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("modest diversification"));
    assert.ok(claim, "primary claim extracted");
    assert.notEqual(claim!.support, "corroborated", "flipped polarity must not corroborate");
    assert.ok(!claim!.corroboration?.length);
    assert.ok(
      claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"),
      "polarity conflict recorded, not silently dropped"
    );
  });

  it("v6: negated excerpt does NOT corroborate a positive claim (reverse polarity)", async () => {
    const topic = "central bank gold purchases foreign reserves";
    const primary = source({
      sourceId: "crossref:positive",
      provider: "crossref",
      title: "Central bank gold purchases and dollar reserves reduction",
      abstract:
        "Most countries are systematically reducing dollar holdings alongside their gold purchases for reserve diversification. Central banks report gold and dollar reserves every quarter.",
    });
    const negated = source({
      sourceId: "europepmc:negated",
      provider: "europepmc",
      title: "Gold purchases and dollar holdings in reserves",
      abstract:
        "The global monetary order is shifting in visible ways. Importantly, most of these countries are not systematically reducing dollar holdings alongside their gold purchases. Portfolio choices are changing across reserve managers worldwide today.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [primary]), fetcher("europepmc", [negated])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("systematically reducing"));
    assert.ok(claim, "primary claim extracted");
    assert.notEqual(claim!.support, "corroborated");
    assert.ok(claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
  });

  it("v6: numeric claim with opposite direction does NOT corroborate (predicate/direction gate)", async () => {
    const topic = "central bank gold purchases reserves tonnes";
    const rose = source({
      sourceId: "crossref:rose863",
      provider: "crossref",
      title: "Central bank gold purchases rose in reserves data",
      abstract:
        "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Gold reserves and dollar reserves are reported by central banks every quarter.",
    });
    const fell = source({
      sourceId: "europepmc:fell863",
      provider: "europepmc",
      title: "Central bank gold purchases fell in reserves data",
      abstract:
        "Central bank gold purchases fell to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Gold reserves and dollar reserves are reported by central banks every quarter.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [rose]), fetcher("europepmc", [fell])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("rose to 863"));
    assert.ok(claim, "primary claim extracted");
    assert.notEqual(claim!.support, "corroborated", "same numbers, opposite direction must not corroborate");
    assert.ok(!claim!.corroboration?.length);
    assert.ok(claim!.conflicts?.some((c) => c.reason === "direction_mismatch"));
  });

  it("v6: numeric claim with same direction and predicate still corroborates", async () => {
    const topic = "central bank gold purchases reserves tonnes";
    const rose = source({
      sourceId: "crossref:rose863",
      provider: "crossref",
      title: "Central bank gold purchases rose in reserves data",
      abstract:
        "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Gold reserves and dollar reserves are reported by central banks every quarter.",
    });
    const supporter = source({
      sourceId: "europepmc:rose863b",
      provider: "europepmc",
      title: "Central bank gold purchases rose reserves survey",
      abstract:
        "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Reserve managers describe gold as a diversification asset in surveys.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [rose]), fetcher("europepmc", [supporter])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("rose to 863"));
    assert.ok(claim, "primary claim extracted");
    assert.equal(claim!.support, "corroborated");
    assert.ok(!claim!.conflicts?.length);
  });

  it("v6: conflicting evidence is recorded in parallel, not swallowed by corroboration", async () => {
    const topic = "central bank gold purchases reserves tonnes";
    const rose = source({
      sourceId: "crossref:rose863",
      provider: "crossref",
      title: "Central bank gold purchases rose in reserves data",
      abstract:
        "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Gold reserves and dollar reserves are reported by central banks every quarter.",
    });
    const supporter = source({
      sourceId: "europepmc:rose863b",
      provider: "europepmc",
      title: "Central bank gold purchases rose reserves survey",
      abstract:
        "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion for diversification. Reserve managers describe gold as a diversification asset in surveys.",
    });
    const conflicter = source({
      sourceId: "openalex:rose500",
      provider: "openalex",
      title: "Central bank gold purchases rose reserves estimate",
      abstract:
        "Central bank gold purchases rose to 500 tonnes in 2025 as reserve managers accumulated bullion for diversification. Reserve managers describe gold as a diversification asset in surveys.",
    });
    const general = await conductGeneralResearch(topic, {
      fetchers: [fetcher("crossref", [rose]), fetcher("europepmc", [supporter]), fetcher("openalex", [conflicter])],
      disableLlm: true,
    });
    const claim = general.claims.find((c) => c.text.includes("rose to 863"));
    assert.ok(claim, "primary claim extracted");
    assert.ok((claim!.corroboration?.length ?? 0) > 0, "supporting excerpt kept");
    assert.ok(
      claim!.conflicts?.some((c) => c.reason === "numeric_mismatch" && c.excerptNumbers.includes("500")),
      "conflicting excerpt recorded in parallel"
    );
    assert.equal(claim!.support, "conflicting", "disputed claim is not clean corroborated backbone");
  });

  it("v5: Europe PMC fetcher is in production default fetchers", () => {
    const providers = defaultGeneralFetchers({}).map((f) => f.provider);
    assert.deepEqual(providers, ["openalex", "crossref", "europepmc"]);
    assert.deepEqual(defaultGeneralFetchers({ RESEARCH_LIVE: "0" }), []);
  });

  // V7 (QA Paul vòng 6): bypass lexicon cùng lớp mệnh đề ngược.
  async function bypassRun(primaryAbs: string, otherAbs: string, find: string) {
    const primary = source({
      sourceId: "crossref:v7primary",
      provider: "crossref",
      title: "Central bank gold purchases dollar reserves study",
      abstract: primaryAbs,
    });
    const other = source({
      sourceId: "europepmc:v7other",
      provider: "europepmc",
      title: "How gold is reshaping the global economy",
      abstract: otherAbs,
    });
    const general = await conductGeneralResearch("central bank gold purchases foreign reserves", {
      fetchers: [fetcher("crossref", [primary]), fetcher("europepmc", [other])],
      disableLlm: true,
    });
    return general.claims.find((c) => c.text.includes(find));
  }

  it("v7: direction verbs outside v6 lexicon (shrank/dipped/contracted/eased) do not corroborate rose", async () => {
    const rose =
      "Central bank gold purchases rose to 863 tonnes in 2025 amid reserve diversification efforts worldwide.";
    for (const verb of ["shrank", "dipped", "contracted", "eased"]) {
      const claim = await bypassRun(
        rose,
        `Reserve managers reported changing patterns during the year. Central bank gold purchases ${verb} to 863 tonnes in 2025 amid reserve diversification efforts worldwide. Portfolio choices kept evolving across regions.`,
        "rose to 863"
      );
      assert.ok(claim, `claim extracted (${verb})`);
      assert.notEqual(claim!.support, "corroborated", `${verb} must not corroborate rose`);
      assert.ok(
        claim!.conflicts?.some((c) => c.reason === "direction_mismatch"),
        `${verb} recorded as direction conflict`
      );
    }
  });

  it("v7: structural negation (fail to / absence of / refrain from) does not corroborate affirmative claim", async () => {
    const reducing =
      "Most of these countries are systematically reducing dollar holdings alongside their gold purchases in recent years.";
    for (const excerpt of [
      "Most of these countries fail to reduce dollar holdings alongside their gold purchases in recent years.",
      "The absence of reducing dollar holdings alongside their gold purchases characterizes most of these countries in recent years.",
      "Most of these countries refrain from reducing dollar holdings alongside their gold purchases in recent years.",
    ]) {
      const claim = await bypassRun(
        reducing,
        `The global monetary order is shifting in visible ways today. ${excerpt} Portfolio choices are changing across reserve managers worldwide.`,
        "systematically reducing"
      );
      assert.ok(claim, "claim extracted");
      assert.notEqual(claim!.support, "corroborated", `structural negation must not corroborate: ${excerpt}`);
      assert.ok(
        claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"),
        "recorded as polarity conflict"
      );
    }
  });

  it("v7: Vietnamese direction (tăng vs giảm, same 863) does not corroborate", async () => {
    const claim = await bypassRun(
      "Dự trữ vàng của các ngân hàng trung ương tăng lên 863 tấn trong năm 2025 giữa bối cảnh đa dạng hoá dự trữ toàn cầu.",
      "Bối cảnh thị trường thay đổi rõ rệt trong năm qua. Dự trữ vàng của các ngân hàng trung ương giảm xuống 863 tấn trong năm 2025 giữa bối cảnh đa dạng hoá dự trữ toàn cầu. Các lựa chọn danh mục tiếp tục thay đổi.",
      "tăng lên 863"
    );
    assert.ok(claim, "claim extracted");
    assert.notEqual(claim!.support, "corroborated", "giảm must not corroborate tăng");
    assert.ok(claim!.conflicts?.some((c) => c.reason === "direction_mismatch"));
  });

  it("v7: long parenthetical does not let negation scope leak (B8)", async () => {
    const claim = await bypassRun(
      "Most of these countries are not, despite repeated official statements over many years, systematically reducing dollar holdings alongside their gold purchases.",
      "The global monetary order is shifting in visible ways today. Most of these countries are systematically reducing dollar holdings alongside their gold purchases. Portfolio choices are changing across reserve managers worldwide.",
      "systematically reducing"
    );
    assert.ok(claim, "claim extracted");
    assert.notEqual(claim!.support, "corroborated", "affirmative excerpt must not corroborate negated claim");
    assert.ok(claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
  });

  it("v7: negation before comma does not false-block true support (B15 positive control)", async () => {
    const claim = await bypassRun(
      "Central bank gold purchases rose to 863 tonnes in 2025 amid reserve diversification efforts worldwide.",
      "Reserve managers reported changing patterns during the year. It was not dollar sales, central bank gold purchases rose to 863 tonnes in 2025 amid reserve diversification efforts worldwide. Portfolio choices kept evolving across regions.",
      "rose to 863"
    );
    assert.ok(claim, "claim extracted");
    assert.equal(claim!.support, "corroborated", "clause-boundary scope keeps true support");
  });

  // V8 (QA Paul vong 7): A hoi quy cuc tinh VN, B cue cau truc thieu,
  // C pham vi phu dinh, D fail-closed chieu, E phu dinh kep.
  const wrap8 = (x: string) =>
    `The global monetary order is shifting in visible ways today. ${x} Portfolio choices are changing across reserve managers worldwide.`;
  const reducing8 =
    "Most of these countries are systematically reducing dollar holdings alongside their gold purchases in recent years.";

  it("v8 A: Vietnamese polarity (không giảm vs đang giảm) does not corroborate either way", async () => {
    const neg =
      "Dự trữ đô la của các ngân hàng trung ương không giảm trong năm 2025 giữa bối cảnh đa dạng hoá dự trữ toàn cầu hiện nay.";
    const pos =
      "Dự trữ đô la của các ngân hàng trung ương đang giảm trong năm 2025 giữa bối cảnh đa dạng hoá dự trữ toàn cầu hiện nay.";
    for (const [primary, other, find] of [
      [neg, pos, "không giảm"],
      [pos, neg, "đang giảm"],
    ] as const) {
      const claim = await bypassRun(primary, wrap8(other), find);
      assert.ok(claim, "claim extracted");
      assert.notEqual(claim!.support, "corroborated");
      assert.ok(claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
    }
    const same = await bypassRun(neg, wrap8(neg), "không giảm");
    assert.equal(same!.support, "corroborated", "both-negated VN still corroborates");
  });

  it("v8 B: structural negation neglect/stopped/ceased/declined-to does not corroborate", async () => {
    for (const excerpt of [
      "Most of these countries neglect to reduce dollar holdings alongside their gold purchases in recent years.",
      "Most of these countries stopped reducing dollar holdings alongside their gold purchases in recent years.",
      "Most of these countries ceased reducing dollar holdings alongside their gold purchases in recent years.",
      "Most of these countries declined to reduce dollar holdings alongside their gold purchases in recent years.",
    ]) {
      const claim = await bypassRun(reducing8, wrap8(excerpt), "systematically reducing");
      assert.ok(claim, "claim extracted");
      assert.notEqual(claim!.support, "corroborated", excerpt);
      assert.ok(claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
    }
    // "declined to 863" la dong tu chieu, khong phai phu dinh cau truc.
    const declined = await bypassRun(
      "Central bank gold purchases declined to 863 tonnes in 2025 amid reserve diversification efforts worldwide.",
      wrap8("Central bank gold purchases declined to 863 tonnes in 2025 amid reserve diversification efforts worldwide."),
      "declined to 863"
    );
    assert.equal(declined!.support, "corroborated");
  });

  it("v8 C: negation scope parenthetical-with-number, long scope, after predicate", async () => {
    for (const excerpt of [
      "Most of these countries are not, after purchases rose to 863 tonnes in 2024, systematically reducing dollar holdings alongside their gold purchases.",
      "Reducing dollar holdings alongside their gold purchases is not what most of these countries are doing in recent years.",
    ]) {
      const claim = await bypassRun(reducing8, wrap8(excerpt), "systematically reducing");
      assert.ok(claim, "claim extracted");
      assert.notEqual(claim!.support, "corroborated", excerpt);
      assert.ok(claim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
    }
    const longScope = await bypassRun(
      "Most of these countries are not in any meaningful or measurable way at all during this whole recent extended period of reserve management systematically reducing dollar holdings alongside gold purchases.",
      wrap8(reducing8),
      "systematically reducing"
    );
    assert.notEqual(longScope!.support, "corroborated");
    assert.ok(longScope!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
  });

  it("v8 D: unknown direction verbs and directionless excerpt do not corroborate a directional claim", async () => {
    const roseAcc =
      "Central bank gold purchases rose to 863 tonnes in 2025 as reserve managers accumulated bullion amid reserve diversification efforts worldwide.";
    for (const verb of ["slumped", "sagged", "eroded", "melted"]) {
      const claim = await bypassRun(
        roseAcc,
        wrap8(`Central bank gold purchases ${verb} to 863 tonnes in 2025 as reserve managers accumulated bullion amid reserve diversification efforts worldwide.`),
        "rose to 863"
      );
      assert.notEqual(claim!.support, "corroborated", verb);
      assert.ok(claim!.conflicts?.some((c) => c.reason === "direction_mismatch"), verb);
    }
    const sky = await bypassRun(
      "Central bank gold purchases fell to 863 tonnes in 2025 as reserve managers accumulated bullion amid reserve diversification efforts worldwide.",
      wrap8("Central bank gold purchases skyrocketed to 863 tonnes in 2025 as reserve managers accumulated bullion amid reserve diversification efforts worldwide."),
      "fell to 863"
    );
    assert.notEqual(sky!.support, "corroborated");
    // Fail-closed: excerpt khong chieu nhan dien duoc -> single_source,
    // khong ghi conflict (cong khong biet nguoc hay xuoi).
    const noDir = await bypassRun(
      roseAcc,
      wrap8("Central bank gold purchases accumulated to 863 tonnes in 2025 as reserve managers accumulated bullion amid reserve diversification efforts worldwide."),
      "rose to 863"
    );
    assert.equal(noDir!.support, "single_source");
    // Claim khong chieu khong bi fail-closed giet.
    const plain = await bypassRun(
      "Central bank gold purchases accumulated bullion amid reserve diversification efforts worldwide in recent years.",
      wrap8("Central bank gold purchases accumulated bullion amid reserve diversification efforts worldwide in recent years."),
      "accumulated bullion"
    );
    assert.equal(plain!.support, "corroborated");
  });

  it("v8 E: double negation (not failing / never fail to reduce) corroborates affirmative claim", async () => {
    for (const excerpt of [
      "Most of these countries are not failing to reduce dollar holdings alongside their gold purchases in recent years.",
      "Most of these countries never fail to reduce dollar holdings alongside their gold purchases in recent years.",
    ]) {
      const claim = await bypassRun(reducing8, wrap8(excerpt), "systematically reducing");
      assert.equal(claim!.support, "corroborated", excerpt);
    }
    const negClaim = await bypassRun(
      "Most of these countries are not systematically reducing dollar holdings alongside their gold purchases in recent years.",
      wrap8("Most of these countries are not failing to reduce dollar holdings alongside their gold purchases in recent years."),
      "not systematically reducing"
    );
    assert.notEqual(negClaim!.support, "corroborated");
    assert.ok(negClaim!.conflicts?.some((c) => c.reason === "polarity_mismatch"));
  });
});
