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
  it("Primary nav is MathBits-only (Create/Jobs/Knowledge)", () => {
    const hrefs = PRIMARY.map((l) => l.href);
    assert.deepEqual(hrefs, ["/", "/create", "/jobs", "/knowledge", "/settings"]);
    for (const blocked of [
      "/rendering",
      "/publishing",
      "/dashboard",
      "/explore",
      "/graph",
      "/teacher",
      "/research",
      "/creator-studio",
      "/autopilot",
      ...UNAVAILABLE_PRODUCT_ROUTES,
    ]) {
      assert.ok(!hrefs.includes(blocked));
    }
  });

  it("algorithm topic suggestions exist for Create content titles", () => {
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.length >= 5);
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /Merge Sort/i.test(t)));
    assert.ok(
      ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /sort|search|big o|hash|bfs|dfs|gradient/i.test(t))
    );
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /bậc hai|ném xiên|DNA/i.test(t)));
  });

  it("Knowledge group lists studio without stuffing primary", () => {
    const hrefs = KNOWLEDGE.map((l) => l.href);
    assert.ok(hrefs.includes("/knowledge"));
    assert.ok(!PRIMARY.some((l) => l.href === "/explore"));
  });

  it("Produce labs stay off home primary", () => {
    const hrefs = PRODUCE.map((l) => l.href);
    assert.ok(hrefs.includes("/dashboard"));
    assert.ok(hrefs.includes("/rendering"));
    assert.ok(!hrefs.includes("/"));
  });

  it("Intelligence / Ops clusters still exported for deep links", () => {
    assert.ok(INTELLIGENCE.some((l) => l.href === "/analysis"));
    assert.deepEqual(
      OPS.map((l) => l.href),
      ["/qa", "/production-qa", "/analytics"]
    );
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
