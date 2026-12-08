/**
 * Brand pack — MathBits (id: xam-nhung-co-tam)
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  XAM_NHUNG_CO_TAM,
  XAM_PILOT_TOPIC,
  isXamBrandHint,
  pickXamNicheTopic,
  renderXamHook,
  renderXamScript,
  listBrandSummaries,
  getBrandPack,
  buildBrandStyleHint,
  resolveBrandTopic,
  parseBrandHintTokens,
  readBrandPreference,
  writeBrandPreference,
} from "./index.js";
import { buildBrandAwareScripts } from "./brandScripts.js";

describe("MathBits brand pack", () => {
  it("has tone, niches, hooks, and VI script templates", () => {
    assert.equal(XAM_NHUNG_CO_TAM.id, "xam-nhung-co-tam");
    assert.equal(XAM_NHUNG_CO_TAM.displayName, "MathBits");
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
    assert.equal(isXamBrandHint("MathBits vertical"), true);
    assert.equal(isXamBrandHint("silly-sincere bright"), true);
    assert.equal(isXamBrandHint("clean faceless TikTok"), false);
  });

  it("renders hooks and scripts without leftover placeholders", () => {
    const hook = renderXamHook("Binary Search", 0);
    assert.ok(!hook.includes("{label}"));
    assert.match(hook, /Binary Search|phỏng vấn|đơn giản/i);
    const script = renderXamScript({
      label: "Binary Search",
      tipA: "Chỉ tìm trên mảng đã sort.",
      tipB: "Mỗi bước loại một nửa khoảng tìm.",
    });
    assert.ok(!script.fullText.includes("{tipA}"));
    assert.ok(!script.fullText.includes("{label}"));
    assert.match(script.fullText, /sort|nửa|Follow|MathBits/i);
    assert.ok(XAM_PILOT_TOPIC.length > 20);
  });

  it("pickXamNicheTopic cycles sample topics", () => {
    const a = pickXamNicheTopic(0);
    const b = pickXamNicheTopic(1);
    assert.ok(a.length > 10);
    assert.notEqual(a, b);
  });

  it("pickXamNicheTopic / renderXamHook tolerate NaN indexes", () => {
    const t = pickXamNicheTopic(Number.NaN);
    assert.ok(t.length > 10);
    assert.equal(pickXamNicheTopic(Number.NaN), pickXamNicheTopic(0));
    const h = renderXamHook("ngủ ngon", Number.NaN);
    assert.ok(h.length > 5);
  });

  it("buildBrandAwareScripts yields 3 VI variants with brand hooks", () => {
    const scripts = buildBrandAwareScripts({
      topic: "Binary Search tìm kiếm nhị phân",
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
    assert.ok(scripts.some((s) => /MathBits|thuật toán|Binary|sort|Big O|Follow/i.test(s.hook + s.body)));
  });

  it("registry lists pack and builds style hints", () => {
    const summaries = listBrandSummaries();
    assert.ok(summaries.some((b) => b.id === "xam-nhung-co-tam"));
    const pack = getBrandPack("xam-nhung-co-tam");
    assert.ok(pack);
    assert.equal(pack!.displayName, "MathBits");
    const hint = buildBrandStyleHint({
      brandId: "xam-nhung-co-tam",
      nicheId: "sorting",
      hookStyle: "xam_mo",
      scriptTemplateId: "xam-lat-tip",
    });
    assert.match(hint, /xam-nhung-co-tam/);
    assert.match(hint, /niche:sorting/);
    assert.match(hint, /hook:xam_mo/);
    const tokens = parseBrandHintTokens(hint);
    assert.equal(tokens.brandId, "xam-nhung-co-tam");
    assert.equal(tokens.nicheId, "sorting");
    assert.equal(tokens.hookStyle, "xam_mo");
    assert.equal(tokens.scriptTemplateId, "xam-lat-tip");
    const topic = resolveBrandTopic({ brandId: "xam-nhung-co-tam", nicheId: "sorting" });
    assert.ok(topic && topic.length > 10);
  });

  it("brand preference read/write round-trip", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "brand-pref-"));
    const dbPath = path.join(dir, "dummy.db");
    const pref = writeBrandPreference(
      {
        brandId: "xam-nhung-co-tam",
        nicheId: "complexity",
        hookStyle: "cau_hoi",
        scriptTemplateId: "tu-thu-co-tam",
      },
      dbPath
    );
    assert.equal(pref.nicheId, "complexity");
    assert.equal(pref.hookStyle, "cau_hoi");
    const loaded = readBrandPreference(dbPath);
    assert.equal(loaded.scriptTemplateId, "tu-thu-co-tam");
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("skips a spoken cafe sentence and a hook already used", () => {
    const prior =
      "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.";
    const first = buildBrandAwareScripts({
      topic: "Tại sao cafe mang đi rẻ lại đắt hơn bạn nghĩ",
      language: "vi",
      brandId: "xam-nhung-co-tam",
    })[0]!;
    const next = buildBrandAwareScripts({
      topic: "Tại sao cafe mang đi rẻ lại đắt hơn bạn nghĩ",
      language: "vi",
      brandId: "xam-nhung-co-tam",
      priorScripts: [first.fullText],
    })[0]!;
    assert.match(first.fullText, /cafe mang đi mỗi ngày/i);
    assert.doesNotMatch(next.fullText, /cafe mang đi mỗi ngày/i);
    assert.doesNotMatch(next.fullText, /nghe xàm nha/i);
    assert.notEqual(next.hook, first.hook);
    assert.ok(prior.length > 20);
  });

  it("leads a cafe topic with the cafe fact, not a generic money rule", () => {
    const scripts = buildBrandAwareScripts({
      topic: "Tại sao cafe mang đi rẻ lại đắt hơn bạn nghĩ",
      language: "vi",
      brandId: "xam-nhung-co-tam",
    });
    const spoken = scripts.map((s) => s.fullText).join(" ");
    assert.match(spoken, /cafe mang đi/i);
    assert.match(spoken, /Save lại trước khi gọi ly cafe/);
    assert.doesNotMatch(spoken, /kế hoạch 10 bước|Hãy ghi nhớ điều này|ghi nhận nhịp|não drama|24 giờ/);
  });

  it("honors preferred hook style in brand scripts", () => {
    const scripts = buildBrandAwareScripts({
      topic: "Binary Search tìm kiếm nhị phân",
      language: "vi",
      brandId: "xam-nhung-co-tam",
      hookStyle: "cau_hoi",
      scriptTemplateId: "hai-y-nho",
    });
    assert.equal(scripts.length, 3);
    assert.equal(scripts[0]!.style, "educational");
    assert.match(scripts[0]!.hook, /Bạn phân biệt|Ba giây/i);
  });
});
