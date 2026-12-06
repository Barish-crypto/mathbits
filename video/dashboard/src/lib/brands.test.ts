import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultPickFromBrand, type ChannelBrand, type BrandPreference } from "./brands.js";

function sampleBrand(): ChannelBrand {
  return {
    id: "xam-nhung-co-tam",
    displayName: "Xàm nhưng có tâm",
    language: "vi",
    tagline: "test",
    tone: { voice: ["casual"], do: ["clear"], dont: ["clickbait"], energy: "warm" },
    visualStyleHint: "neon desk",
    niches: [
      { id: "tech", labelVi: "Tech", audience: "genz", sampleTopics: ["HTTP"] },
      { id: "life", labelVi: "Đời", audience: "all", sampleTopics: ["cafe"] },
    ],
    hooks: [
      { style: "cau_hoi", templateVi: "Sao {x}?", example: "Sao cafe đắt?" },
      { style: "xam_mo", templateVi: "Nghe này", example: "Nghe này" },
    ],
    scriptTemplates: [
      {
        id: "hook-body-cta",
        nameVi: "Hook-Body-CTA",
        beats: ["hook", "body", "cta"],
        skeletonVi: "…",
        preferStyle: "curiosity",
      },
    ],
    ctaBank: ["follow"],
    hashtagMix: ["#xam"],
  };
}

describe("Brand smoke helpers", () => {
  it("defaultPickFromBrand uses first niche/hook/template", () => {
    const pick = defaultPickFromBrand(sampleBrand());
    assert.equal(pick.brandId, "xam-nhung-co-tam");
    assert.equal(pick.nicheId, "tech");
    assert.equal(pick.hookStyle, "cau_hoi");
    assert.equal(pick.scriptTemplateId, "hook-body-cta");
  });

  it("defaultPickFromBrand prefers saved preference ids", () => {
    const pref: BrandPreference = {
      brandId: "xam-nhung-co-tam",
      nicheId: "life",
      hookStyle: "xam_mo",
      scriptTemplateId: "hook-body-cta",
      updatedAt: "2026-12-06T00:00:00.000Z",
    };
    const pick = defaultPickFromBrand(sampleBrand(), pref);
    assert.equal(pick.nicheId, "life");
    assert.equal(pick.hookStyle, "xam_mo");
  });

  it("brand fetch helpers are exported (smoke import)", async () => {
    const mod = await import("./brands.js");
    assert.equal(typeof mod.fetchBrand, "function");
    assert.equal(typeof mod.fetchBrandPreference, "function");
    assert.equal(typeof mod.saveBrandPreference, "function");
    assert.equal(typeof mod.fetchBrandSummaries, "function");
  });
});
