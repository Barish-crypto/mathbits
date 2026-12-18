import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildDesignPlan,
  validateDesignPlan,
  validateSceneVisualAsset,
  classifyAssetLicense,
  collectAssetCredits,
  withAssetCredits,
  type DesignPlan,
  type SceneVisualAsset,
} from "./designPlan.js";
import { buildTopicBrief, type BuildTopicBriefInput } from "./topicBrief.js";
import { buildQaReport, type BuildQaReportInput } from "./qaReport.js";
import type { M810SemanticTruth } from "../m810/types.js";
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
    rationale: "asset contract test",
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
    relevantAlgorithms: ["binary_search"],
    relevantScientificModels: [],
    expectedVisualRepresentations: [],
    excludedConcepts: [],
    recommendedMode: "2D",
    confidence: 0.5,
    evidenceSource: "asset-test",
  };
}

function research(topic: string, domain: string, facts: string[]): M811ResearchRecord {
  return {
    topic,
    domain,
    establishedFacts: facts,
    modelAssumptions: [],
    uncertainties: [],
    sourceProvenance: [
      { sourceId: "src_test", kind: "canonical_semantic_model", label: "test", consulted: true },
    ],
    domainVerificationChecks: [
      { checkId: "test_check", domain, statement: "test", passed: true, basis: "test" },
    ],
    fabricatedCitations: false,
    completedAt: new Date().toISOString(),
  };
}

function fixture() {
  const topic = "Binary Search: 1.000.000 số, chỉ 20 lần đoán";
  const sem = semantic(topic, "algorithms");
  const input: BuildTopicBriefInput = {
    jobId: "job_asset",
    selection: selection(topic, "algorithms"),
    research: research(topic, "algorithms", [
      "Binary Search loại bỏ một nửa khoảng tìm kiếm sau mỗi lần so sánh, nên tối đa ceil(log2(1.000.000)) = 20 lần đoán.",
    ]),
    semanticTruth: sem,
    p1Semantic: null,
    p1SemanticValid: false,
    language: "vi",
  };
  const brief = buildTopicBrief(input);
  const plan = buildDesignPlan({ brief, semanticTruth: sem, durationTargetSec: 24 })!;
  assert.ok(plan);
  return { brief, sem, plan };
}

const stockAsset: SceneVisualAsset = {
  source: "licensed_stock",
  path: "assets/stock/search.jpg",
  license: "CC BY 4.0",
  attribution: "Nguyen Van A / Wikimedia Commons",
  sourceUrl: "https://commons.wikimedia.org/wiki/File:Search.jpg",
  focalRegion: { x: 0.1, y: 0.2, w: 0.6, h: 0.5 },
};

function withSceneAsset(plan: DesignPlan, sceneIndex: number, asset: SceneVisualAsset): DesignPlan {
  const clone = structuredClone(plan);
  clone.scenes[sceneIndex]!.visual.asset = asset;
  return clone;
}

function qaInput(plan: DesignPlan, brief: ReturnType<typeof fixture>["brief"]): BuildQaReportInput {
  return {
    jobId: plan.jobId,
    topicBrief: brief,
    designPlan: plan,
    designPlanValidation: { valid: true, gate: "proceed", errors: [], warnings: [] },
    m88QualityReport: {
      weightedScore: 92,
      overallEvidenceCoverage: 0.95,
      criticalIssues: [],
      warnings: [],
      categoryScores: [
        { category: "semantic_correctness", score: 95 },
        { category: "scientific_and_algorithm_correctness", score: 96 },
      ],
      releaseGate: { decision: "APPROVED" },
    },
    unifiedVerification: {
      status: "PASS",
      shouldAutoPublishToTikTok: true,
      highCount: 0, mediumCount: 0, lowCount: 0,
      layersRun: ["scientific_fact_check", "subtitle_localization", "visual_frame_qa"],
      issues: [],
      summary: "ok",
      checkedAt: new Date().toISOString(),
    },
    visualFrameQa: {
      status: "PASSED",
      openingLuma: 80, openingNotBlack: true,
      avgSceneDelta: 12, scenesVisuallyDistinct: true,
      motionDelta: 3, motionDetected: true,
      sampledTimestampsSec: [0, 1, 2, 6, 18],
      layoutQa: { truncatedCount: 0, truncatedSamples: [] },
      warnings: [],
      checkedAt: new Date().toISOString(),
    },
    audio: {
      actualAudioMode: "music_only", voiceUsed: false, musicAvailable: true,
      fallbackReason: null, loudnormApplied: true, loudnessLufs: -14.2, truePeakDbtp: -1.5,
    },
    safeZoneCompliant: true,
    packaging: {
      coverPresent: true, captionPresent: true, hashtagsCount: 3,
      musicAttributionPresent: true, commentPromptPresent: true,
    },
    durationSec: plan.durationTargetSec,
    targetDurationSec: plan.durationTargetSec,
  };
}

describe("asset contract: validator", () => {
  it("plan cũ không asset vẫn proceed, không asset nào bị gắn thêm", () => {
    const { brief, plan } = fixture();
    assert.ok(plan.scenes.every((s) => s.visual.asset === undefined));
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    assert.deepEqual(collectAssetCredits(plan), []);
    assert.equal(withAssetCredits(plan), plan);
  });

  it("builder giữ asset theo sceneIndex + gom credit caption/provenance dedupe", () => {
    const { brief, sem } = fixture();
    const plan = buildDesignPlan({
      brief, semanticTruth: sem, durationTargetSec: 24,
      sceneAssets: { 0: stockAsset, 1: stockAsset },
    })!;
    assert.equal(plan.scenes[0]!.visual.asset?.source, "licensed_stock");
    assert.equal(plan.scenes[1]!.visual.asset?.license, "CC BY 4.0");
    assert.equal(plan.scenes[2]!.visual.asset, undefined);
    // Credit một lần trong caption dù asset dùng 2 scene; provenance kèm sourceUrl + sceneIndices.
    assert.equal(plan.captionPost.text.match(/Nguyen Van A/g)?.length, 1, plan.captionPost.text);
    assert.ok(plan.captionPost.text.includes("(CC BY 4.0)"));
    const credits = collectAssetCredits(plan);
    assert.equal(credits.length, 1);
    assert.deepEqual(credits[0]!.sceneIndices, [0, 1]);
    assert.ok(plan.provenance.some((p) =>
      p.kind === "licensed_stock" && p.label.includes(stockAsset.sourceUrl!)));
    const v = validateDesignPlan(plan, brief);
    assert.equal(v.gate, "proceed", v.errors.join("; "));
    // withAssetCredits idempotent: gọi lại không nhân đôi credit.
    const again = withAssetCredits(plan);
    assert.equal(again.captionPost.text, plan.captionPost.text);
    assert.equal(again.provenance.length, plan.provenance.length);
  });

  it("stock đủ license CC0/CC BY-SA/biến thể ghi rõ qua; NC/ND/lạ bị chặn", () => {
    for (const license of ["CC0 1.0", "CC BY 4.0", "CC BY-SA 3.0", "Creative Commons Attribution 4.0 International", "Creative Commons Attribution-ShareAlike 4.0"]) {
      assert.equal(classifyAssetLicense(license), "commercial", license);
      assert.deepEqual(validateSceneVisualAsset({ ...stockAsset, license }), [], license);
    }
    for (const license of ["CC BY-NC 4.0", "CC BY-NC-SA 4.0", "CC BY-ND 4.0", "Editorial Use Only", "All Rights Reserved", "Pexels License"]) {
      assert.notEqual(classifyAssetLicense(license), "commercial", license);
      const errors = validateSceneVisualAsset({ ...stockAsset, license });
      assert.ok(errors.some((e) => e.startsWith("ASSET_LICENSE_NOT_COMMERCIAL")), `${license}: ${errors}`);
    }
  });

  it("thiếu attribution/sourceUrl/license chặn với mã đúng", () => {
    const { brief, plan } = fixture();
    const noAttribution = withSceneAsset(plan, 0, { ...stockAsset, attribution: undefined });
    const v1 = validateDesignPlan(noAttribution, brief);
    assert.equal(v1.gate, "blocked");
    assert.ok(v1.errors.some((e) => e.includes("ASSET_ATTRIBUTION_MISSING")), v1.errors.join("; "));

    const noSource = withSceneAsset(plan, 0, { ...stockAsset, sourceUrl: " " });
    assert.ok(validateDesignPlan(noSource, brief).errors
      .some((e) => e.includes("ASSET_ATTRIBUTION_MISSING") && e.includes("sourceUrl")));

    const noLicense = withSceneAsset(plan, 0, { ...stockAsset, license: undefined });
    assert.ok(validateDesignPlan(noLicense, brief).errors
      .some((e) => e.includes("ASSET_LICENSE_MISSING")));

    const nc = withSceneAsset(plan, 0, { ...stockAsset, license: "CC BY-NC 4.0" });
    const vNc = validateDesignPlan(nc, brief);
    assert.equal(vNc.gate, "blocked");
    assert.ok(vNc.errors.some((e) => e.includes("ASSET_LICENSE_NOT_COMMERCIAL")));
  });

  it("generated thiếu provider/model chặn ASSET_PROVENANCE_MISSING; đủ thì qua + provenance", () => {
    const { brief, sem, plan } = fixture();
    const missingModel = withSceneAsset(plan, 0, {
      source: "generated", path: "assets/gen/a.png", provider: "openai",
    });
    const v = validateDesignPlan(missingModel, brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("ASSET_PROVENANCE_MISSING")), v.errors.join("; "));

    const ok = buildDesignPlan({
      brief, semanticTruth: sem, durationTargetSec: 24,
      sceneAssets: { 0: { source: "generated", path: "assets/gen/a.png", provider: "openai", model: "gpt-image-1" } },
    })!;
    assert.equal(validateDesignPlan(ok, brief).gate, "proceed");
    assert.ok(ok.provenance.some((p) => p.kind === "generated" && p.label.includes("gpt-image-1")));
    // Generated không bắt buộc credit trong caption.
    assert.ok(!ok.captionPost.text.includes("gpt-image-1"));
  });

  it("mechanismElements lệch tập con chặn; khớp thì qua; region ngoài 0..1 chặn", () => {
    const { brief, plan } = fixture();
    const elements = plan.scenes[0]!.visual.mechanism!.elements;
    const ok = withSceneAsset(plan, 0, { ...stockAsset, mechanismElements: [elements[0]!] });
    assert.equal(validateDesignPlan(withAssetCredits(ok), brief).gate, "proceed");

    const lệch = withSceneAsset(plan, 0, { ...stockAsset, mechanismElements: ["phần tử không có trên hình"] });
    const v = validateDesignPlan(lệch, brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("ASSET_MECHANISM_MISMATCH")), v.errors.join("; "));

    const badRegion = withSceneAsset(plan, 0, {
      ...stockAsset, focalRegion: { x: 0.8, y: 0.1, w: 0.4, h: 0.5 },
    });
    assert.ok(validateDesignPlan(badRegion, brief).errors
      .some((e) => e.includes("ASSET_REGION_INVALID")));
    const badAnchor = withSceneAsset(plan, 0, {
      ...stockAsset, anchorRegions: { [elements[0]!]: { x: -0.1, y: 0, w: 0.5, h: 0.5 } },
    });
    assert.ok(validateDesignPlan(badAnchor, brief).errors
      .some((e) => e.includes("ASSET_REGION_INVALID")));
  });

  it("asset không thay mechanism: scene có asset mà mất mechanism vẫn bị chặn", () => {
    const { brief, plan } = fixture();
    const clone = withSceneAsset(plan, 0, stockAsset);
    delete clone.scenes[0]!.visual.mechanism;
    delete clone.scenes[0]!.visual.textAnchors;
    const v = validateDesignPlan(clone, brief);
    assert.equal(v.gate, "blocked");
    assert.ok(v.errors.some((e) => e.includes("thiếu visual.mechanism")), v.errors.join("; "));
  });
});

describe("asset contract: QA", () => {
  it("stock thiếu credit trong caption/provenance → critical, không publishable", () => {
    const { brief, plan } = fixture();
    const noCredit = withSceneAsset(plan, 0, stockAsset);
    const report = buildQaReport(qaInput(noCredit, brief));
    const issue = report.issues.find((i) => i.code === "ASSET_CREDIT_MISSING");
    assert.ok(issue, report.issues.map((i) => i.code).join(","));
    assert.equal(issue!.severity, "critical");
    assert.notEqual(report.decision, "publishable");
  });

  it("stock đủ credit → không issue asset; thiếu license → critical ASSET_LICENSE_MISSING", () => {
    const { brief, plan } = fixture();
    const credited = withAssetCredits(withSceneAsset(plan, 0, stockAsset));
    const okReport = buildQaReport(qaInput(credited, brief));
    assert.ok(!okReport.issues.some((i) => i.code.startsWith("ASSET_")),
      okReport.issues.map((i) => i.code).join(","));

    const noLicense = withSceneAsset(plan, 0, { ...stockAsset, license: undefined });
    const badReport = buildQaReport(qaInput(noLicense, brief));
    const issue = badReport.issues.find((i) => i.code === "ASSET_LICENSE_MISSING");
    assert.ok(issue && issue.severity === "critical");
    assert.notEqual(badReport.decision, "publishable");
  });

  it("ảnh asset đen/trắng/trống qua imageStats → warning ASSET_IMAGE_BLANK", () => {
    const { brief, plan } = fixture();
    for (const imageStats of [{ meanLuma: 2, lumaVariance: 900 }, { meanLuma: 252 }, { meanLuma: 120, lumaVariance: 0.5 }]) {
      const blank = withAssetCredits(withSceneAsset(plan, 0, { ...stockAsset, imageStats }));
      const report = buildQaReport(qaInput(blank, brief));
      const issue = report.issues.find((i) => i.code === "ASSET_IMAGE_BLANK");
      assert.ok(issue, JSON.stringify(imageStats));
      assert.equal(issue!.severity, "warning");
    }
    const fine = withAssetCredits(withSceneAsset(plan, 0, {
      ...stockAsset, imageStats: { meanLuma: 110, lumaVariance: 2400 },
    }));
    assert.ok(!buildQaReport(qaInput(fine, brief)).issues
      .some((i) => i.code === "ASSET_IMAGE_BLANK"));
  });

  it("plan procedural cũ: QA không thêm check/issue asset, điểm không đổi", () => {
    const { brief, plan } = fixture();
    const report = buildQaReport(qaInput(plan, brief));
    assert.ok(!report.issues.some((i) => i.code.startsWith("ASSET_")));
    const checkIds = report.dimensions.flatMap((d) => d.checks.map((c) => c.checkId));
    assert.ok(!checkIds.includes("asset_rights") && !checkIds.includes("asset_image_not_blank"));
  });
});
