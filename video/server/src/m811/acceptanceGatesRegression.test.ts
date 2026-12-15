import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildQaReport } from "./qaReport.js";
import { adaptGhiPackageToTopicBrief, GHI_COFER_EXAMPLE_PACKAGE } from "./ghiTopicAdapter.js";
import { buildDesignPlan } from "./designPlan.js";
import { getBuildStamp, resetBuildStampCache } from "../security/buildStamp.js";

/**
 * Hồi quy video 32s code cũ 2026-12-15 (Abigail: "lại lỗi nữa. Sửa chặt
 * vào"): server cũ giữ cổng render ra nhãn HÓA HỌC, watermark MathBits,
 * "Thân bài cảnh/Payoff:" — QA phải FAIL cứng, và /health codeVersion
 * phải là SHA đóng dấu lúc process start để preflight bắt lệch.
 */
describe("acceptance gates + version handshake (issue #3)", () => {
  const { topicBrief } = adaptGhiPackageToTopicBrief(GHI_COFER_EXAMPLE_PACKAGE, {
    jobId: "job_acceptance",
    rawTopic: GHI_COFER_EXAMPLE_PACKAGE.topic,
  });
  const plan = buildDesignPlan({ brief: topicBrief, durationTargetSec: 32, sceneCount: 5 });

  it("old-code video evidence fails all three acceptance gates", () => {
    const stalePlan = structuredClone(plan);
    stalePlan.scenes[0]!.objective = "Thân bài cảnh 1: nêu hiểu lầm thường gặp";
    stalePlan.payoff.text = "Payoff: trả đúng lời hứa của hook";
    const qa = buildQaReport({
      jobId: "job_acceptance",
      topicBrief,
      designPlan: stalePlan,
      acceptance: {
        domainBadgeLabel: "HÓA HỌC",
        brandName: "MathBits",
        isGhiPackage: true,
        expectedBrandName: "Sóng Ngầm Kinh Tế",
      },
    });
    const codes = qa.issues.filter((i) => i.severity === "critical").map((i) => i.code);
    assert.ok(codes.includes("DOMAIN_BADGE_MISMATCH"), codes.join(","));
    assert.ok(codes.includes("PLANNING_TEXT_ON_SCREEN"), codes.join(","));
    assert.ok(codes.includes("GHI_BRAND_MISMATCH"), codes.join(","));
    assert.equal(qa.decision, "fail");
  });

  it("correct badge/brand/clean plan passes acceptance checks", () => {
    const qa = buildQaReport({
      jobId: "job_acceptance",
      topicBrief,
      designPlan: plan,
      acceptance: {
        domainBadgeLabel: "KINH TẾ",
        brandName: "Sóng Ngầm Kinh Tế",
        isGhiPackage: true,
        expectedBrandName: "Sóng Ngầm Kinh Tế",
      },
    });
    const acceptanceChecks = qa.dimensions.flatMap((d) => d.checks)
      .filter((c) => ["domain_badge_matches_brief", "no_planning_text_on_screen", "ghi_brand_matches"].includes(c.checkId));
    assert.equal(acceptanceChecks.length, 3);
    assert.ok(acceptanceChecks.every((c) => c.status === "PASS"),
      acceptanceChecks.map((c) => `${c.checkId}=${c.status}`).join(","));
  });

  it("build stamp exposes codeVersion from GIT_SHA env (launcher handshake)", () => {
    const prev = process.env.GIT_SHA;
    process.env.GIT_SHA = "e2b051cd4834b6082474adf62a06a4c4998ce305";
    try {
      resetBuildStampCache();
      const stamp = getBuildStamp();
      assert.equal(stamp.codeVersion, "e2b051cd4834b6082474adf62a06a4c4998ce305");
      assert.equal(stamp.commit, stamp.codeVersion);
      // Không đọc lại sau checkout: stamp giữ nguyên tới khi process restart.
      process.env.GIT_SHA = "0000000000000000000000000000000000000000";
      assert.equal(getBuildStamp().codeVersion, "e2b051cd4834b6082474adf62a06a4c4998ce305");
    } finally {
      if (prev === undefined) delete process.env.GIT_SHA;
      else process.env.GIT_SHA = prev;
      resetBuildStampCache();
    }
  });
});
