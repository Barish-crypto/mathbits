import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brandPreview } from "./brandPreview.js";

describe("brandPreview", () => {
  it("returns null for empty", () => {
    assert.equal(brandPreview(null), null);
    assert.equal(brandPreview({ id: "", displayName: "x" }), null);
  });

  it("summarizes Xàm-like pack without inventing fields", () => {
    const v = brandPreview({
      id: "xam-nhung-co-tam",
      displayName: "Xàm nhưng có tâm",
      tagline: "test tag",
      visualStyleHint: "neon desk",
      language: "vi",
      nicheCount: 2,
      hookCount: 3,
      scriptTemplateCount: 1,
    });
    assert.ok(v);
    assert.equal(v!.title, "Xàm nhưng có tâm");
    assert.match(v!.counts, /2 niches/);
    assert.equal(v!.visual, "neon desk");
  });

  it("ignores NaN counts and non-array lists", () => {
    const v = brandPreview({
      id: "b1",
      displayName: "B",
      nicheCount: Number.NaN,
      niches: "oops" as unknown as unknown[],
      hooks: [{}, {}],
    });
    assert.ok(v);
    assert.match(v!.counts, /0 niches · 2 hooks · 0 templates/);
  });
});
