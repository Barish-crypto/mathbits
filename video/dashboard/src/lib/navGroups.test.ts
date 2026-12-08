import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DISCOVER,
  INTELLIGENCE,
  KNOWLEDGE,
  NAV_GROUPS,
  OPS,
  PRODUCE,
  UNAVAILABLE_PRODUCT_ROUTES,
} from "./navGroups.js";

describe("AppNav IA groups", () => {
  it("Discover primary nav has only real product destinations", () => {
    const hrefs = DISCOVER.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/",
      "/explore",
      "/knowledge",
      "/graph",
      "/teacher",
      "/research",
      "/create",
      "/settings",
    ]);
    for (const blocked of UNAVAILABLE_PRODUCT_ROUTES) {
      assert.ok(!hrefs.includes(blocked));
    }
  });

  it("Knowledge group keeps studio destinations without empty shells", () => {
    const hrefs = KNOWLEDGE.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/explore",
      "/knowledge",
      "/research",
      "/graph",
      "/teacher",
      "/content",
      "/create",
    ]);
  });

  it("Produce keeps ops surfaces with dashboard relocated off home", () => {
    const hrefs = PRODUCE.map((l) => l.href);
    assert.ok(hrefs.includes("/dashboard"));
    assert.ok(!hrefs.includes("/"));
    assert.ok(hrefs.includes("/virtual-studio"));
    assert.ok(hrefs.includes("/content"));
  });

  it("Intelligence covers Visual→Analysis engines", () => {
    const hrefs = INTELLIGENCE.map((l) => l.href);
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

  it("Ops covers QA / Production QA / Render / Publish / Analytics", () => {
    const hrefs = OPS.map((l) => l.href);
    assert.deepEqual(hrefs, [
      "/qa",
      "/production-qa",
      "/rendering",
      "/publishing",
      "/analytics",
    ]);
  });

  it("no duplicate hrefs inside Discover", () => {
    const hrefs = DISCOVER.map((l) => l.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
  });

  it("NAV_GROUPS exports all clusters", () => {
    assert.ok(NAV_GROUPS.DISCOVER.length >= 1);
    assert.ok(NAV_GROUPS.PRODUCE.length >= 1);
    assert.ok(NAV_GROUPS.INTELLIGENCE.length >= 1);
    assert.ok(NAV_GROUPS.OPS.length >= 1);
  });
});
