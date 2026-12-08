import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALGORITHM_TOPIC_SUGGESTIONS,
  INTELLIGENCE,
  KNOWLEDGE,
  NAV_GROUPS,
  OPS,
  PRIMARY,
  PRODUCE,
  UNAVAILABLE_PRODUCT_ROUTES,
} from "./navGroups.js";

describe("AppNav IA groups", () => {
  it("Primary nav is video→TikTok only (no learning hubs)", () => {
    const hrefs = PRIMARY.map((l) => l.href);
    assert.deepEqual(hrefs, ["/", "/create", "/jobs", "/rendering", "/publishing", "/settings"]);
    for (const blocked of [
      "/explore",
      "/knowledge",
      "/graph",
      "/teacher",
      "/research",
      ...UNAVAILABLE_PRODUCT_ROUTES,
    ]) {
      assert.ok(!hrefs.includes(blocked));
    }
  });

  it("algorithm topic suggestions exist for Create content titles", () => {
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.length >= 5);
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /sort|search|big o|hash|bfs|dfs|gradient/i.test(t)));
  });

  it("Knowledge group still lists legacy pages without being primary", () => {
    const hrefs = KNOWLEDGE.map((l) => l.href);
    assert.ok(hrefs.includes("/create"));
    assert.ok(hrefs.includes("/knowledge"));
  });

  it("Produce keeps ops surfaces with dashboard off home", () => {
    const hrefs = PRODUCE.map((l) => l.href);
    assert.ok(hrefs.includes("/dashboard"));
    assert.ok(!hrefs.includes("/"));
  });

  it("Intelligence covers Visual→Analysis engines", () => {
    const hrefs = INTELLIGENCE.map((l) => l.href);
    assert.ok(hrefs.includes("/visual"));
    assert.ok(hrefs.includes("/analysis"));
  });

  it("Ops covers QA / Production QA / Analytics", () => {
    const hrefs = OPS.map((l) => l.href);
    assert.deepEqual(hrefs, ["/qa", "/production-qa", "/analytics"]);
  });

  it("no duplicate hrefs inside Primary", () => {
    const hrefs = PRIMARY.map((l) => l.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
  });

  it("NAV_GROUPS exports clusters", () => {
    assert.ok(NAV_GROUPS.PRIMARY.length >= 1);
    assert.ok(NAV_GROUPS.PRODUCE.length >= 1);
  });
});
