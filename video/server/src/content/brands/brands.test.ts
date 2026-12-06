/**
 * Brand pack — Xàm nhưng có tâm
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  XAM_NHUNG_CO_TAM,
  XAM_PILOT_TOPIC,
  isXamBrandHint,
  pickXamNicheTopic,
  renderXamHook,
  renderXamScript,
} from "./index.js";
import { buildBrandAwareScripts } from "./brandScripts.js";

describe("Xàm nhưng có tâm brand pack", () => {
  it("has tone, niches, hooks, and VI script templates", () => {
    assert.equal(XAM_NHUNG_CO_TAM.id, "xam-nhung-co-tam");
    assert.equal(XAM_NHUNG_CO_TAM.language, "vi");
    assert.ok(XAM_NHUNG_CO_TAM.tone.voice.length >= 3);
    assert.ok(XAM_NHUNG_CO_TAM.tone.do.length >= 3);
    assert.ok(XAM_NHUNG_CO_TAM.tone.dont.length >= 3);
    assert.ok(XAM_NHUNG_CO_TAM.niches.length >= 4);
    assert.ok(XAM_NHUNG_CO_TAM.hooks.length >= 4);
    assert.ok(XAM_NHUNG_CO_TAM.scriptTemplates.length >= 3);
    for (const n of XAM_NHUNG_CO_TAM.niches) {
      assert.ok(n.sampleTopics.length >= 2);
      assert.ok(n.labelVi.length > 3);
    }
    for (const h of XAM_NHUNG_CO_TAM.hooks) {
      assert.match(h.templateVi, /\{label\}|\{topic\}/);
      assert.ok(h.example.length > 10);
    }
    for (const t of XAM_NHUNG_CO_TAM.scriptTemplates) {
      assert.match(t.skeletonVi, /\{tipA\}/);
      assert.match(t.skeletonVi, /\{tipB\}/);
      assert.ok(t.beats.includes("cta_am") || t.skeletonVi.toLowerCase().includes("follow"));
    }
  });

  it("detects brand style hints", () => {
    assert.equal(isXamBrandHint("xam-nhung-co-tam faceless"), true);
    assert.equal(isXamBrandHint("Xàm nhưng có tâm vertical"), true);
    assert.equal(isXamBrandHint("silly-sincere bright"), true);
    assert.equal(isXamBrandHint("clean faceless TikTok"), false);
  });

  it("renders hooks and scripts without leftover placeholders", () => {
    const hook = renderXamHook("quên mang sạc", 0);
    assert.ok(!hook.includes("{label}"));
    assert.match(hook, /sạc|xàm|xam/i);
    const script = renderXamScript({
      label: "mua đồ cần gấp",
      tipA: "Chờ 24 giờ trước khi bấm mua.",
      tipB: "Ghi lý do mua vào notes — sáng mai đọc lại.",
    });
    assert.ok(!script.fullText.includes("{tipA}"));
    assert.ok(!script.fullText.includes("{label}"));
    assert.match(script.fullText, /24 giờ|notes|follow/i);
    assert.ok(XAM_PILOT_TOPIC.length > 20);
  });

  it("pickXamNicheTopic cycles sample topics", () => {
    const a = pickXamNicheTopic(0);
    const b = pickXamNicheTopic(1);
    assert.ok(a.length > 10);
    assert.notEqual(a, b);
  });

  it("buildBrandAwareScripts yields 3 VI variants with brand hooks", () => {
    const scripts = buildBrandAwareScripts({
      topic: "Rule 24 giờ trước khi mua đồ cần gấp",
      language: "vi",
      brandId: "xam-nhung-co-tam",
    });
    assert.equal(scripts.length, 3);
    for (const s of scripts) {
      assert.ok(s.hook.length >= 15);
      assert.ok(s.fullText.length > 40);
      assert.ok(s.wordCount > 20);
      assert.ok(!/100%|bác sĩ ghét|guaranteed/i.test(s.fullText));
    }
    assert.ok(scripts.some((s) => /xàm|xam|nghe hơi|suýt|2 ý/i.test(s.hook + s.body)));
  });
});
