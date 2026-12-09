import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  localeTag,
  normalizeUiLang,
  primaryNav,
  uiCopy,
} from "./uiLocale.js";

describe("uiLocale", () => {
  it("normalizes en/vi", () => {
    assert.equal(normalizeUiLang("en"), "en");
    assert.equal(normalizeUiLang("ENGLISH"), "en");
    assert.equal(normalizeUiLang("vi"), "vi");
    assert.equal(normalizeUiLang(""), "vi");
  });

  it("localeTag maps to BCP47", () => {
    assert.equal(localeTag("vi"), "vi-VN");
    assert.equal(localeTag("en"), "en-US");
  });

  it("home/jobs copy differs by language", () => {
    assert.match(uiCopy.home("vi", "title"), /thuật toán|reel/i);
    assert.match(uiCopy.home("en", "title"), /algorithm|reel/i);
    assert.match(uiCopy.home("vi", "blurb"), /Merge Sort/i);
    assert.match(uiCopy.home("en", "blurb"), /Merge Sort/i);
    assert.match(uiCopy.home("vi", "blurb"), /M4\.2/);
    assert.match(uiCopy.home("vi", "domainsTitle"), /M4\.2/);
    assert.match(uiCopy.home("en", "domainsBlurb"), /quadratic|projectile|DNA/i);
    assert.match(uiCopy.home("vi", "p5"), /qa_failed|xem được MP4/i);
    assert.match(uiCopy.home("en", "p5"), /qa_failed|viewable/i);
    assert.match(uiCopy.jobs("vi", "create"), /Tạo/i);
    assert.match(uiCopy.jobs("en", "create"), /Create/i);
    assert.match(uiCopy.jobs("en", "banner", { n: 2 }), /2 job/);
    assert.match(uiCopy.jobs("vi", "statusLegend"), /qa_failed|xem được MP4/i);
    assert.match(uiCopy.jobs("en", "qaFailedBanner"), /QA failed|quality-passed/i);
    assert.match(uiCopy.jobs("vi", "qaFailedBanner"), /chưa tính là video đạt chất lượng/i);
  });

  it("knowledge/settings copy differs by language", () => {
    assert.match(uiCopy.knowledge("vi", "eyebrow"), /Học/i);
    assert.match(uiCopy.knowledge("en", "eyebrow"), /Interactive/i);
    assert.match(uiCopy.knowledge("vi", "workflow"), /Quy trình/i);
    assert.match(uiCopy.knowledge("vi", "objectsFoot"), /music_only|15–120s|20–25s|không hook/i);
    assert.match(uiCopy.knowledge("vi", "enginesHint"), /algo-merge-sort/i);
    assert.match(uiCopy.knowledge("vi", "enginesHint"), /M4\.2|domains/i);
    assert.match(uiCopy.create("vi", "metaDomains"), /M4\.2/);
    assert.match(uiCopy.knowledge("en", "demoMerge"), /Merge Sort/i);
    assert.match(uiCopy.settings("vi", "langTitle"), /Ngôn ngữ/i);
    assert.match(uiCopy.settings("en", "langTitle"), /UI language/i);
    assert.match(uiCopy.settings("vi", "title"), /Cài đặt/i);
    assert.match(uiCopy.settings("en", "title"), /System Settings/i);
    assert.match(uiCopy.settings("vi", "tabFree"), /Free MathBits/i);
    assert.match(uiCopy.settings("vi", "brandNoHook"), /không dùng hook/i);
    assert.match(uiCopy.settings("vi", "musicChain"), /nhạc epic|music_only/i);
    assert.match(uiCopy.settings("en", "epidemicReady"), /Epidemic MCP ready/i);
    assert.match(uiCopy.settings("vi", "epidemicKeyFile"), /File key/i);
    assert.match(uiCopy.settings("vi", "epidemicDisabled"), /EPIDEMIC_MUSIC/i);
    assert.match(uiCopy.settings("en", "epidemicFallback"), /lavfi/i);
    assert.match(uiCopy.create("vi", "title"), /Tạo video/i);
    assert.match(uiCopy.create("en", "title"), /Create/i);
    assert.match(uiCopy.create("vi", "metaLine"), /music_only|15–120s/i);
    assert.match(uiCopy.create("en", "metaLine"), /music_only|15–120s/i);
    assert.match(uiCopy.create("vi", "durationHelp"), /15–120|nhập tay/i);
    assert.match(uiCopy.create("en", "durationHelp"), /15–120|Type/i);
    assert.match(uiCopy.create("vi", "gradeLabel"), /lớp/i);
    assert.match(uiCopy.create("en", "gradeLabel"), /grade/i);
    assert.match(uiCopy.create("vi", "gradeHelp"), /6.*12|lớp 6/i);
    assert.match(uiCopy.create("vi", "progress2"), /Merge/i);
    assert.match(uiCopy.create("en", "progressFoot", { sec: 90, elapsed: 12 }), /90|12/);
    assert.doesNotMatch(uiCopy.create("vi", "metaLine"), /15\s*giây|15s/i);
    assert.match(uiCopy.knowledge("vi", "blurb"), /lớp 6–12|Create lọc/i);
  });

  it("ops dashboard copy is MathBits framing", () => {
    assert.match(uiCopy.dashboard("vi", "title"), /Ops|Bảng/i);
    assert.match(uiCopy.dashboard("en", "title"), /Ops Dashboard/i);
    assert.match(uiCopy.dashboard("vi", "productMeta"), /music_only|15–120s|không hook/i);
    assert.match(uiCopy.dashboard("en", "productMeta"), /music_only|15–120s|no hook/i);
    assert.match(uiCopy.dashboard("vi", "linkCreate"), /Tạo/i);
    assert.match(uiCopy.dashboard("en", "linkJobs"), /Jobs/i);
  });

  it("primaryNav has five MathBits links with VI labels", () => {
    const navEn = primaryNav("en");
    assert.equal(navEn.length, 5);
    assert.equal(navEn[0]!.href, "/");
    assert.ok(navEn.some((l) => l.href === "/create"));
    const navVi = primaryNav("vi");
    assert.match(navVi[0]!.label, /Trang chủ/i);
    assert.match(navVi.find((l) => l.href === "/jobs")!.label, /Công việc/i);
    assert.match(navVi.find((l) => l.href === "/settings")!.label, /Cài đặt/i);
  });

  it("settings copy covers MathBits production profile and localized brand save", () => {
    assert.match(uiCopy.settings("vi", "createDefaultsDuration"), /15–120s/i);
    assert.match(uiCopy.settings("en", "createDefaultsDuration"), /15–120s/i);
    assert.match(uiCopy.settings("vi", "createDefaultsCatalog"), /0 EXPERIMENTAL/i);
    assert.match(uiCopy.settings("en", "createDefaultsCatalog"), /0 EXPERIMENTAL/i);
    assert.match(uiCopy.settings("vi", "saveBrand"), /thương hiệu/i);
    assert.match(uiCopy.settings("en", "saveBrand"), /Save default brand/i);
    assert.match(uiCopy.settings("vi", "resetDayBtn"), /Refresh ngày mới/i);
    assert.match(uiCopy.settings("en", "resetDayBtn"), /Reset new day/i);
  });
});
