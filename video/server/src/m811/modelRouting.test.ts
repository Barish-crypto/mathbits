import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_MODEL_ROUTING, selectModelForFiles } from "./modelRouting.js";

describe("M8.11 singularity model routing", () => {
  it("keeps rails/tests/docs on the fast 7b model", () => {
    for (const files of [
      ["server/src/agents/selfImproveRails.ts"],
      ["server/src/m811/singularitySmoke.test.ts"],
      ["README.md", "docs/project-knowledge/01.md"],
      [
        "server/src/agents/selfImproveRails.ts",
        "server/src/m811/singularityAllowlist.test.ts",
      ],
    ]) {
      const result = selectModelForFiles(files);
      assert.equal(result.model, DEFAULT_MODEL_ROUTING.fastModel);
      assert.equal(result.tier, "fast");
    }
  });

  it("uses the 27b quality model for source/interface files", () => {
    for (const files of [
      ["server/src/agents/scriptwriter.ts"],
      ["server/src/m811/autonomousCreator.ts"],
      ["server/src/m89/viralMotionRenderer.py"],
      ["server/src/m811/singularityAllowlist.ts", "server/src/m811/singularityAllowlist.test.ts"],
    ]) {
      const result = selectModelForFiles(files);
      assert.equal(result.model, DEFAULT_MODEL_ROUTING.qualityModel);
      assert.equal(result.tier, "quality");
    }
  });

  it("falls back to fast when routing is disabled or no files are proposed", () => {
    assert.equal(selectModelForFiles([], DEFAULT_MODEL_ROUTING).model, DEFAULT_MODEL_ROUTING.fastModel);
    assert.equal(
      selectModelForFiles(["server/src/m811/autonomousCreator.ts"], {
        ...DEFAULT_MODEL_ROUTING,
        enabled: false,
      }).model,
      DEFAULT_MODEL_ROUTING.fastModel,
    );
  });
});