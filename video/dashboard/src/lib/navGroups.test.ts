import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NAV_GROUPS } from "./navGroups.js";

describe("AppNav IA groups", () => {
  it("Knowledge includes Universe / Content / Video Studio only (no empty pages)", () => {
    const hrefs = NAV_GROUPS.KNOWLEDGE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/knowledge",
      "/research",
      "/graph",
      "/teacher",
      "/content",
      "/create",
    ]);
  });

  it("Produce keeps ops surfaces without duplicating Create", () => {
    const hrefs = NAV_GROUPS.PRODUCE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/",
      "/creator-studio",
      "/distribution",
      "/autopilot",
      "/jobs",
      "/virtual-studio",
      "/studio",
    ]);
  });

  it("Intelligence covers Visual→Analysis engines (Content moved to Knowledge)", () => {
    const hrefs = NAV_GROUPS.INTELLIGENCE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/visual",
      "/audio",
      "/strategy",
      "/creative",
      "/continuity",
      "/cinematic",
      "/learning",
      "/business-intelligence",
      "/prompts",
      "/analysis",
    ]);
  });

  it("Ops covers QA / Production QA / Render / Publish / Analytics / Settings", () => {
    const hrefs = NAV_GROUPS.OPS.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/qa",
      "/production-qa",
      "/rendering",
      "/publishing",
      "/analytics",
      "/settings",
    ]);
  });

  it("no duplicate hrefs across groups", () => {
    const all = [
      ...NAV_GROUPS.KNOWLEDGE,
      ...NAV_GROUPS.PRODUCE,
      ...NAV_GROUPS.INTELLIGENCE,
      ...NAV_GROUPS.OPS,
    ].map((l) => l.href);
    assert.equal(all.length, new Set(all).size);
  });
});
