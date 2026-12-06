import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NAV_GROUPS } from "./navGroups.js";

describe("AppNav IA groups", () => {
  it("Produce includes Create / Jobs / Virtual Studio", () => {
    const hrefs = NAV_GROUPS.PRODUCE.map((l) => l.href);
    assert.ok(hrefs.includes("/create"));
    assert.ok(hrefs.includes("/jobs"));
    assert.ok(hrefs.includes("/virtual-studio"));
  });

  it("Intelligence covers Visual→Analysis engines", () => {
    const hrefs = NAV_GROUPS.INTELLIGENCE.map((l) => l.href);
    assert.deepEqual(hrefs, ["/visual", "/audio", "/content", "/prompts", "/analysis"]);
  });

  it("Ops covers QA / Render / Publish / Analytics / Settings", () => {
    const hrefs = NAV_GROUPS.OPS.map((l) => l.href);
    assert.ok(hrefs.includes("/qa"));
    assert.ok(hrefs.includes("/publishing"));
    assert.ok(hrefs.includes("/settings"));
  });
});
