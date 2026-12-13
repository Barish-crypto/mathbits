import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateFiles, isAllowedFile, normalizeRepoPath } from "./singularityAllowlist.js";

describe("M8.11 singularity allowlist", () => {
  it("allows rails, M8.11 source/tests, README/docs, and video/ or absolute root paths", () => {
    for (const file of [
      "server/src/agents/selfImproveRails.ts",
      "server/src/m811/autonomousCreator.ts",
      "server/src/m811/agentIntegration.ts",
      "server/src/m811/singularitySmoke.test.ts",
      "server/src/m811/foo.spec.ts",
      "server/src/m811/not-a-test.ts",
      "server/src/agents/scriptwriter.ts",
      "server/src/m89/viralMotionBridge.ts",
      "README.md",
      "docs/project-knowledge/01_SYSTEM_ARCHITECTURE.md",
      "video/server/src/m811/autonomousCreator.ts",
      "C:/Project/video/server/src/m811/autonomousCreator.ts",
    ]) {
      assert.equal(isAllowedFile(file), true, `expected allowed: ${file}`);
    }
  });

  it("denies trade, runtime/config/data, package/lock, .env, other agents, and traversal", () => {
    for (const file of [
      "trade/backtests/reports/funnel.md",
      ".env",
      ".evolution/singularity/config.json",
      ".evolution/singularity/loop.json",
      "server/data/m811_autonomous/artifacts/x/tiktok_upload.mp4",
      "server/package.json",
      "server/package-lock.json",
      "server/src/agents/../../trade/x.ts",
      "server/src/m89/../../../trade/x.ts",
      "C:/Project/other/x.ts",
      "video/trade/x.ts",
    ]) {
      assert.equal(isAllowedFile(file), false, `expected denied: ${file}`);
    }
  });

  it("evaluates a mixed batch and reports normalized denied paths", () => {
    const result = evaluateFiles([
      "server/src/m811/autonomousCreator.ts",
      "server/src/m811/foo.test.ts",
      "server/src/agents/otherAgent.ts",
      "trade/backtests/x.md",
      "video/server/src/m811/bar.test.ts",
    ]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.denied, ["trade/backtests/x.md"]);
    assert.deepEqual(result.allowed, [
      "server/src/m811/autonomousCreator.ts",
      "server/src/m811/foo.test.ts",
      "server/src/agents/otherAgent.ts",
      "server/src/m811/bar.test.ts",
    ]);
  });

  it("normalizes video/ and absolute paths, and rejects traversal/outside-root", () => {
    assert.equal(normalizeRepoPath("video/server/src/m811/x.ts"), "server/src/m811/x.ts");
    assert.equal(normalizeRepoPath("C:/Project/video/server/src/m811/x.ts"), "server/src/m811/x.ts");
    assert.equal(normalizeRepoPath("server/src/m811/../../../trade/x.ts"), "trade/x.ts");
    assert.equal(normalizeRepoPath("C:/Project/other/x.ts"), null);
  });
});