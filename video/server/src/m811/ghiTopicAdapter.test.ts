import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  GHI_COFER_EXAMPLE_PACKAGE,
  adaptGhiPackageToTopicBrief,
  ghiPackageFingerprint,
  parseGhiTopicPackage,
  validateGhiTopicPackage,
  type GhiTopicPackage,
} from "./ghiTopicAdapter.js";
import { normalizeM811CreateOptions } from "./createOptions.js";

function clone(pkg: GhiTopicPackage): Record<string, any> {
  return JSON.parse(JSON.stringify(pkg)) as Record<string, any>;
}

describe("GHI topic adapter", () => {
  it("COFER sample package passes and adapts to downgraded_proceed TopicBrief", () => {
    const adapted = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, {
      jobId: "job_ghi_test",
      now: new Date("2026-12-15T00:00:00.000Z"),
    });
    assert.equal(adapted.validation.gate, "downgraded_proceed", adapted.validation.errors.join("; "));
    assert.equal(adapted.topicBrief.schemaVersion, "topic-brief.v1");
    assert.equal(adapted.topicBrief.coverage.mode, "sourced_research");
    assert.equal(adapted.topicBrief.coverage.downgrade, "explainer_only");
    assert.notEqual(adapted.topicBrief.coverage.confidence, 0.97);
    assert.ok(adapted.topicBrief.coverage.confidence >= 0.4);
    assert.equal(adapted.createRequest.durationTargetSec, 90);
    assert.equal(adapted.createRequest.sceneCount, 15);
    assert.equal(adapted.createRequest.language, "vi");
    assert.ok(adapted.createRequest.topic.length <= 200);
    assert.ok(adapted.warnings.some((w) => w.startsWith("GHI_PACKAGE:")));
    assert.ok(adapted.topicBrief.representationCandidates.some((r) => r.kind === "chart"));
    // Limitations giữ thành ambiguity non-blocking, không nuốt mất.
    assert.ok(adapted.topicBrief.ambiguities.length >= 3);
    assert.ok(adapted.topicBrief.ambiguities.every((a) => !a.blocking));
  });

  it("provenance traces every sourced claim to a source URL + vintage", () => {
    const adapted = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, { jobId: "job_ghi_prov" });
    const byId = new Map(adapted.topicBrief.provenance.map((p) => [p.sourceId, p]));
    assert.ok(byId.has(`ghi:${GHI_COFER_EXAMPLE_PACKAGE.packageId}`));
    for (const claim of adapted.topicBrief.claims) {
      if (claim.verifiability !== "sourced") continue;
      for (const id of claim.evidenceRef!.split("+")) {
        const prov = byId.get(id);
        assert.ok(prov, `${claim.claimId} -> ${id}`);
        assert.ok(prov!.url?.startsWith("https://"), id);
        assert.ok(prov!.label.includes("vintage="), id);
      }
    }
  });

  it("blocks silent mixed-vintage numeric claims, allows declared ones", () => {
    const raw = clone(GHI_COFER_EXAMPLE_PACKAGE);
    delete raw.claims[1].mixedVintageReason;
    const v = validateGhiTopicPackage(raw);
    assert.equal(v.valid, false);
    assert.ok(v.errors.some((e) => e.includes("trộn vintage")), v.errors.join("; "));
    assert.throws(() => parseGhiTopicPackage(raw), /GHI_PACKAGE_INVALID:.*trộn vintage/);
    // Khai báo rõ thì qua, kèm warning.
    const declared = validateGhiTopicPackage(GHI_COFER_EXAMPLE_PACKAGE);
    assert.equal(declared.valid, true, declared.errors.join("; "));
    assert.ok(declared.warnings.some((w) => w.includes("trộn vintage có khai báo")));
  });

  it("blocks fact without source and source URL with whitespace", () => {
    const noSource = clone(GHI_COFER_EXAMPLE_PACKAGE);
    noSource.claims[0].sourceIds = [];
    assert.ok(validateGhiTopicPackage(noSource).errors.some((e) => e.includes("fact bắt buộc có nguồn")));

    const spaceUrl = clone(GHI_COFER_EXAMPLE_PACKAGE);
    spaceUrl.sources[0].url = "https://data.imf.org/en/news/imf data brief";
    assert.ok(validateGhiTopicPackage(spaceUrl).errors.some((e) => e.includes("khoảng trắng")));

    const httpUrl = clone(GHI_COFER_EXAMPLE_PACKAGE);
    httpUrl.sources[0].url = "http://data.imf.org/en/news/imf-data-brief-september-30";
    assert.ok(validateGhiTopicPackage(httpUrl).errors.some((e) => e.includes("https")));
  });

  it("blocks missing falsifier, topic over 200 chars, unknown sourceId, duplicate ids", () => {
    const noFalsifier = clone(GHI_COFER_EXAMPLE_PACKAGE);
    noFalsifier.falsifiers = [];
    assert.ok(validateGhiTopicPackage(noFalsifier).errors.some((e) => e.includes("falsifiers trống")));

    const longTopic = clone(GHI_COFER_EXAMPLE_PACKAGE);
    longTopic.topic = "x".repeat(201);
    assert.ok(validateGhiTopicPackage(longTopic).errors.some((e) => e.includes("vượt giới hạn 200")));

    const badSource = clone(GHI_COFER_EXAMPLE_PACKAGE);
    badSource.claims[0].sourceIds = ["khong_ton_tai"];
    assert.ok(validateGhiTopicPackage(badSource).errors.some((e) => e.includes("không tồn tại")));

    const dup = clone(GHI_COFER_EXAMPLE_PACKAGE);
    dup.claims[1].id = dup.claims[0].id;
    assert.ok(validateGhiTopicPackage(dup).errors.some((e) => e.includes("trùng")));
  });

  it("inference is not upgraded to hard fact; hypothesis/counterevidence never backbone", () => {
    const adapted = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, { jobId: "job_ghi_inf" });
    const fact = adapted.topicBrief.claims.find((c) => c.claimId === "c1_usd_share_2026q2")!;
    const inference = adapted.topicBrief.claims.find((c) => c.claimId === "c3_constant_fx_erosion")!;
    const counter = adapted.topicBrief.claims.find((c) => c.claimId === "c6_counterevidence")!;
    assert.equal(inference.verifiability, "sourced");
    assert.ok(inference.confidence < fact.confidence, `${inference.confidence} < ${fact.confidence}`);
    assert.equal(counter.mustShowOnScreen, false);

    const withHypothesis = clone(GHI_COFER_EXAMPLE_PACKAGE);
    withHypothesis.claims.push({
      id: "c7_hypothesis", text: "Đô la sẽ mất ngôi trước 2030.",
      kind: "hypothesis", topicBriefKind: "causal", confidence: 0.9,
      sourceIds: [], mustShowOnScreen: true,
    });
    const adapted2 = adaptGhiPackageToTopicBrief(withHypothesis, { jobId: "job_ghi_hyp" });
    const hyp = adapted2.topicBrief.claims.find((c) => c.claimId === "c7_hypothesis")!;
    assert.equal(hyp.verifiability, "unverifiable");
    assert.equal(hyp.mustShowOnScreen, false);
    assert.ok(hyp.confidence <= 0.3);
  });

  it("createOptions: package defaults language/duration/scene, explicit caller wins", () => {
    const fromPackage = normalizeM811CreateOptions({ ghiPackage: GHI_COFER_EXAMPLE_PACKAGE });
    assert.equal(fromPackage.language, "vi");
    assert.equal(fromPackage.durationTargetSec, 90);
    assert.equal(fromPackage.sceneCount, 15);
    assert.equal(fromPackage.ghiPackage?.packageId, GHI_COFER_EXAMPLE_PACKAGE.packageId);

    const explicit = normalizeM811CreateOptions({
      ghiPackage: GHI_COFER_EXAMPLE_PACKAGE,
      language: "en",
      durationTargetSec: 60,
      sceneCount: 10,
    });
    assert.equal(explicit.language, "en");
    assert.equal(explicit.durationTargetSec, 60);
    assert.equal(explicit.sceneCount, 10);

    assert.throws(
      () => normalizeM811CreateOptions({ ghiPackage: { schemaVersion: "sai" } }),
      /GHI_PACKAGE_INVALID:/
    );
  });

  it("fingerprint is stable per package content and changes with content", () => {
    const a = ghiPackageFingerprint(GHI_COFER_EXAMPLE_PACKAGE);
    const b = ghiPackageFingerprint(clone(GHI_COFER_EXAMPLE_PACKAGE));
    assert.equal(a, b);
    const changed = clone(GHI_COFER_EXAMPLE_PACKAGE);
    changed.packageId = "ghi-khac";
    assert.notEqual(ghiPackageFingerprint(changed), a);
  });
});
