import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ALGORITHM_TOPIC_SUGGESTIONS,
  INTELLIGENCE,
  KNOWLEDGE,
  MORE_MODULES_NAV,
  NAV_GROUPS,
  OPS,
  PRIMARY,
  PRODUCE,
  QUICK_ACCESS_HUB,
  STUDIO_MODULE_NAV,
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
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.length >= 15);
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /Merge Sort/i.test(t)));
    assert.ok(
      ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /sort|search|big o|hash|bfs|dfs|gradient/i.test(t))
    );
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /bậc hai|ném xiên|DNA/i.test(t)));
    assert.ok(ALGORITHM_TOPIC_SUGGESTIONS.some((t) => /tế bào|Mặt Trời/i.test(t)));
  });

  it("re-exports subject catalog groups", async () => {
    const { CREATE_SUBJECT_GROUPS, GRADE_LEVELS, subjectGroupsForGrade } = await import(
      "./createSubjectCatalog.js"
    );
    assert.ok(CREATE_SUBJECT_GROUPS.some((g) => g.id === "algorithms"));
    assert.ok(CREATE_SUBJECT_GROUPS.some((g) => g.id === "mathematics"));
    assert.deepEqual([...GRADE_LEVELS], [6, 7, 8, 9, 10, 11, 12]);
    assert.ok(subjectGroupsForGrade(6).some((g) => g.id === "biology"));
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
    assert.ok(NAV_GROUPS.STUDIO_MODULE_NAV.length >= 9);
    assert.ok(NAV_GROUPS.MORE_MODULES_NAV.length >= 8);
  });

  it("STUDIO_MODULE_NAV exposes all key studios and modules without duplicates", () => {
    const hrefs = STUDIO_MODULE_NAV.map((l) => l.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
    for (const required of [
      "/studio",
      "/studio-home",
      "/jobs",
      "/dashboard",
      "/knowledge",
      "/rendering",
      "/qa",
      "/m6",
      "/settings",
    ]) {
      assert.ok(hrefs.includes(required), `STUDIO_MODULE_NAV must include ${required}`);
    }
  });

  it("MORE_MODULES_NAV exposes remaining subsystem routes without overlapping STUDIO_MODULE_NAV", () => {
    const moreHrefs = MORE_MODULES_NAV.map((l) => l.href);
    const studioSet = new Set(STUDIO_MODULE_NAV.map((l) => l.href));
    assert.equal(moreHrefs.length, new Set(moreHrefs).size);
    for (const h of moreHrefs) {
      assert.ok(!studioSet.has(h), `${h} should not be duplicated between STUDIO_MODULE_NAV and MORE_MODULES_NAV`);
    }
    for (const required of ["/m43", "/m45", "/m5", "/visual"]) {
      assert.ok(moreHrefs.includes(required), `MORE_MODULES_NAV must include ${required}`);
    }
  });

  it("QUICK_ACCESS_HUB exposes all 10 major studios and modules without duplicates", () => {
    const hrefs = QUICK_ACCESS_HUB.map((item) => item.href);
    assert.equal(hrefs.length, new Set(hrefs).size);
    for (const required of [
      "/studio",
      "/studio-home",
      "/creator-studio",
      "/jobs",
      "/dashboard",
      "/knowledge",
      "/rendering",
      "/qa",
      "/m6",
      "/settings",
    ]) {
      assert.ok(hrefs.includes(required), `QUICK_ACCESS_HUB must include ${required}`);
    }
    for (const item of QUICK_ACCESS_HUB) {
      assert.ok(item.label.trim().length > 0, `Missing label for ${item.href}`);
      assert.ok(item.description.trim().length > 0, `Missing description for ${item.href}`);
    }
  });
});
