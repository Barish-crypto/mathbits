import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  PRODUCTION_PROMPT_VERSION,
  PRODUCTION_PROMPT_HISTORY,
  PRODUCTION_PROMPT_CATALOG,
  renderProductionPrompt,
  listActivePrompts,
  frozenPromptSnapshots,
  detectSilentProdRewrite,
  getPromptTemplate,
} from "./productionPrompts.js";
import {
  gateScriptOutput,
  gateHookText,
  gateResearchOutput,
  gateStoryboardScenes,
  gateVisualPrompt,
  gateQaIntegrity,
} from "./promptQualityGates.js";
import { upsertLocalPrompt, searchLocalLibrary } from "./localLibrary.js";

describe("production prompts versioning", () => {
  it("active version is prod-prompts-v1.3 with frozen history", () => {
    assert.equal(PRODUCTION_PROMPT_VERSION, "prod-prompts-v1.3");
    assert.ok(PRODUCTION_PROMPT_HISTORY.includes("prod-prompts-v1.2"));
    assert.ok(PRODUCTION_PROMPT_HISTORY.includes("prod-prompts-v1.3"));
  });

  it("covers Scriptwriter/Hook/Storyboard/Visual/Research/QA in active set", () => {
    const roles = new Set(listActivePrompts().map((p) => p.role));
    for (const r of ["scriptwriter", "hook", "storyboard", "visual", "research", "qa"]) {
      assert.ok(roles.has(r as never), `missing role ${r}`);
    }
    assert.equal(listActivePrompts().length, 12); // 6 roles × vi/en
  });

  it("renders scriptwriter prompt with placeholders and spendCents 0", () => {
    const r = renderProductionPrompt(
      "scriptwriter",
      { words: 90, dur: 30, topic: "ngủ ngon", research: "tips", craft: "", hookCraft: "", bodyWords: 70 },
      { language: "vi" }
    );
    assert.equal(r.version, "prod-prompts-v1.3");
    assert.equal(r.spendCents, 0);
    assert.match(r.text, /ngủ ngon/);
    assert.match(r.text, /Cấm bịa/);
    assert.ok(r.qualityGates.includes("no_fake_stats"));
  });

  it("frozen v1.2 templates refuse silent rewrite detection", () => {
    const snaps = frozenPromptSnapshots();
    assert.ok(snaps.length >= 12);
    const poisoned = snaps.map((s, i) =>
      i === 0 ? { ...s, template: s.template + "\nSILENT CHANGE" } : s
    );
    const fails = detectSilentProdRewrite(poisoned);
    assert.ok(fails.some((f) => f.startsWith("silent_rewrite_forbidden:")));
    assert.deepEqual(detectSilentProdRewrite(snaps), []);
  });

  it("getPromptTemplate can still load frozen v1.2", () => {
    const t = getPromptTemplate("research", "en", "prod-prompts-v1.2");
    assert.equal(t.frozen, true);
    assert.ok(!/FORBIDDEN/.test(t.template));
  });

  it("catalog entries for same role differ across versions", () => {
    const v12 = getPromptTemplate("scriptwriter", "en", "prod-prompts-v1.2");
    const v13 = getPromptTemplate("scriptwriter", "en", "prod-prompts-v1.3");
    assert.notEqual(v12.template, v13.template);
    assert.ok(v13.qualityGates.length > v12.qualityGates.length);
  });
});

describe("prompt quality gates", () => {
  it("rejects fake stats / broken hook in script", () => {
    const bad = gateScriptOutput({
      hook: "You won't believe this 100% tip tiết sai chỗ",
      body: "Có 5 mẹo nhưng chỉ nói một.",
      cta: "Follow now",
      durationTargetSec: 30,
    });
    assert.equal(bad.passed, false);
    assert.ok(bad.failReasons.includes("no_fake_stats") || bad.failReasons.includes("broken_hook"));
    assert.equal(bad.spendCents, 0);
  });

  it("accepts clean padded script for 30s", () => {
    const body = Array.from({ length: 40 }, (_, i) => `Tip step ${i + 1} keep going.`).join(" ");
    const good = gateScriptOutput({
      hook: "Stop if sleep debt keeps winning.",
      body,
      cta: "Save this and follow for more!",
      durationTargetSec: 30,
    });
    assert.equal(good.passed, true, good.failReasons.join(","));
  });

  it("gates hook length and topic", () => {
    const g = gateHookText("Ba giây nữa bạn sẽ nhìn giấc ngủ khác đi.", { topic: "giấc ngủ" });
    assert.ok(g.results.some((r) => r.gateId === "hook_length" && r.passed));
  });

  it("gates research invented URL in claim text", () => {
    const bad = gateResearchOutput({
      summary: "Short summary about sleep hygiene tips for night workers.",
      claims: [
        { claim: "See https://fake-study.example/paper for proof", sources: ["freellm"] },
        { claim: "Dim lights an hour before bed", sources: ["knowledge"] },
      ],
    });
    assert.ok(bad.failReasons.includes("no_invented_citation"));
  });

  it("gates storyboard duration sum", () => {
    const scenes = [
      { durationSec: 15, visualPrompt: "bright desk laptop workspace no text overlay", shotType: "close-up" },
      { durationSec: 15, visualPrompt: "bright bedroom night lamp clear subject", shotType: "medium" },
      { durationSec: 15, visualPrompt: "bright person stretching morning light", shotType: "wide" },
      { durationSec: 15, visualPrompt: "bright phone save button metaphor photoreal", shotType: "medium" },
    ];
    const g = gateStoryboardScenes({ scenes, durationTargetSec: 60 });
    assert.equal(g.passed, true, g.failReasons.join(","));
  });

  it("storyboard duration_sum fails closed on NaN scene/target", () => {
    const scenes = [
      { durationSec: Number.NaN, visualPrompt: "bright desk laptop workspace no text overlay", shotType: "close-up" },
      { durationSec: 30, visualPrompt: "bright bedroom night lamp clear subject photoreal", shotType: "medium" },
    ];
    const nanScene = gateStoryboardScenes({ scenes, durationTargetSec: 30 });
    assert.ok(nanScene.failReasons.includes("duration_sum"));
    const nanTarget = gateStoryboardScenes({
      scenes: [
        { durationSec: 15, visualPrompt: "bright desk laptop workspace no text overlay", shotType: "close-up" },
        { durationSec: 15, visualPrompt: "bright bedroom night lamp clear subject photoreal", shotType: "medium" },
      ],
      durationTargetSec: Number.NaN,
    });
    assert.ok(nanTarget.failReasons.includes("duration_sum"));
  });

  it("gates visual prompt thinness", () => {
    assert.equal(gateVisualPrompt("x").passed, false);
    assert.equal(
      gateVisualPrompt("bright vertical photo desk laptop daylight no text overlay").passed,
      true
    );
  });

  it("QA integrity never fake pass without live path", () => {
    const g = gateQaIntegrity({
      hasLiveResults: false,
      productionSuccess: false,
      contentFailReasons: ["broken_hook_truncation"],
    });
    assert.ok(g.failReasons.includes("never_fake_pass"));
    assert.ok(g.failReasons.includes("content_hook_gates"));
  });

  it("QA integrity skips non-finite subtitle/media durations", () => {
    const g = gateQaIntegrity({
      hasLiveResults: true,
      productionSuccess: true,
      subtitleEndSec: 10,
      mediaDurationSec: Number.POSITIVE_INFINITY,
      expectedDurationSec: Number.NaN,
      actualDurationSec: 30,
    });
    assert.equal(g.results.some((r) => r.gateId === "subtitle_sync"), false);
    assert.equal(g.results.some((r) => r.gateId === "duration_target"), false);
  });
});

describe("local library versioned prod seeds", () => {
  it("finds prod-prompts-v1.3 seeds without rewriting legacy local-* ids", () => {
    const hooks = searchLocalLibrary("prod-prompts-v1.3", "hook");
    assert.ok(hooks.some((h) => h.id === "prod-hook-v1.3"));
  });

  it("refuses silent overwrite of versioned prod id", () => {
    assert.throws(
      () =>
        upsertLocalPrompt({
          id: "prod-hook-v1.3",
          title: "Hook craft (v1.3)",
          content: "SILENTLY CHANGED CONTENT THAT MUST FAIL",
          role: "hook",
          source: "local",
          tags: ["hook", "prod-prompts-v1.3"],
          category: "production",
        }),
      /silent_prod_rewrite_forbidden/
    );
  });
});

describe("catalog integrity", () => {
  it("every frozen entry is marked frozen and every active is not", () => {
    for (const p of PRODUCTION_PROMPT_CATALOG) {
      if (p.version === "prod-prompts-v1.2") assert.equal(p.frozen, true);
      if (p.version === "prod-prompts-v1.3") assert.equal(p.frozen, false);
    }
  });
});
