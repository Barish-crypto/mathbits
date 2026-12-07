import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NAV_GROUPS } from "./navGroups.js";

describe("AppNav IA groups", () => {
  it("Produce includes Dashboard / Create / Creator Studio / Distribution / Autopilot / Jobs / Virtual Studio / Autonomous Studio", () => {
    const hrefs = NAV_GROUPS.PRODUCE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/",
      "/create",
      "/creator-studio",
      "/distribution",
      "/autopilot",
      "/jobs",
      "/virtual-studio",
      "/studio",
    ]);
  });

  it("Intelligence covers Visual→Analysis engines", () => {
    const hrefs = NAV_GROUPS.INTELLIGENCE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/visual",
      "/audio",
      "/content",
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
      ...NAV_GROUPS.PRODUCE,
      ...NAV_GROUPS.INTELLIGENCE,
      ...NAV_GROUPS.OPS,
    ].map((l) => l.href);
    assert.equal(all.length, new Set(all).size);
  });
});
