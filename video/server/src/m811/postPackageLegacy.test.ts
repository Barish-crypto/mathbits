import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseLegacyPostReadyText, upgradeLegacyPostReady } from "./postPackage.js";

/** Artifact post_ready.txt thật của job băng nổi (Abigail gửi 18/12/2026). */
const ICE_POST_READY = `=== MATHBITS TIKTOK POST READY ===
Chủ đề: Vì sao băng nổi (chemistry)

--- CAPTION (COPY ĐĂNG TIKTOK) ---
Vì sao băng nổi? ρ_băng ≈ 0.917 g/cm³ < ρ_nước ≈ 1.000 g/cm³. Đáp án của bạn là gì? Comment nhé
#MathBits #chemistry #icefloats

Music: Cyborg Ninja by Kevin MacLeod (incompetech.com) — CC BY 4.0

--- REVENUE FUNNEL (1) ---
Product URL chưa gắn — set M811_FUNNEL_PRODUCT_URL
Bio hint: Dán link sản phẩm vào TikTok / YouTube bio trước khi đăng.

--- SAAS CREDITS (3) ---
Plan: Free · Credits left: 0/30 · Stripe live: false

--- FILES ---
Video: C:\\Project\\video\\server\\data\\m811_autonomous\\artifacts\\m811_job_1797573441019_871f36\\experience.mp4
Cover: C:\\Project\\video\\server\\data\\m811_autonomous\\artifacts\\m811_job_1797573441019_871f36\\cover.png
`;

/** Vacuum giả lập: số 9.81, hashtag >5 + tiếng Anh, credit ảnh, placeholder. */
const VACUUM_POST_READY = `=== MATHBITS TIKTOK POST READY ===
Chủ đề: Lông vũ và búa rơi cùng lúc (physics)

--- CAPTION (COPY ĐĂNG TIKTOK) ---
Trong chân không, lông vũ và búa chạm đất cùng lúc vì g = 9.81 m/s² cho mọi vật. Guess the answer!
#MathBits #physics #science #vacuum #feather #hammer #quiz
Ảnh: Vacuum chamber — Jane Doe (https://example.org/vacuum) — CC BY 4.0
Music: Volatile Reaction by Kevin MacLeod (incompetech.com) — CC BY 4.0
Product URL chưa gắn — set M811_FUNNEL_PRODUCT_URL

--- REVENUE FUNNEL (1) ---
Bio hint: Dán link sản phẩm vào bio.

--- NỘI BỘ — KHÔNG COPY ĐĂNG ---
QAReport 91/100 · jobId m811_job_x
`;

describe("parseLegacyPostReadyText (làn 10 vòng 18)", () => {
  it("artifact băng nổi thật: trích caption/hashtag/credit, bỏ funnel/SaaS/files", () => {
    const pkg = parseLegacyPostReadyText(ICE_POST_READY);
    assert.equal(pkg.title, "Vì sao băng nổi");
    assert.equal(pkg.domain, "chemistry");
    assert.ok(pkg.caption.includes("Vì sao băng nổi?"));
    assert.ok(pkg.caption.includes("0,917"), "số thập phân chuẩn hoá vi-VN");
    assert.ok(!pkg.caption.includes("#"), "hashtag tách khỏi caption");
    assert.deepEqual(pkg.hashtags, ["#MathBits", "#chemistry", "#icefloats"]);
    assert.deepEqual(pkg.musicCredits, [
      "Music: Cyborg Ninja by Kevin MacLeod (incompetech.com) — CC BY 4.0",
    ]);
    assert.deepEqual(pkg.imageCredits, []);
    assert.ok(pkg.droppedBlocks.some((b) => /FUNNEL/.test(b)));
    assert.ok(pkg.droppedBlocks.some((b) => /SAAS/.test(b)));
    assert.ok(pkg.droppedBlocks.some((b) => /FILES/.test(b)));
    assert.ok(!/M811_FUNNEL|Stripe|C:\\\\Project/.test(pkg.copyText), "copy sạch nội bộ/placeholder/path");
    const codes = pkg.issues.map((i) => i.code);
    assert.ok(codes.includes("LEGACY_HASHTAG_ENGLISH"), "cảnh báo hashtag Anh #chemistry/#icefloats");
    assert.ok(codes.includes("NUMBER_FORMAT_NOT_VI"), "cảnh báo số 0.917");
    assert.ok(pkg.issues.every((i) => i.severity === "warning"), "legacy chỉ cảnh báo, không chặn");
  });

  it("Vacuum giả lập: cảnh báo hashtag >5, chữ Anh, số 9.81; giữ credit nhạc+ảnh", () => {
    const pkg = parseLegacyPostReadyText(VACUUM_POST_READY);
    assert.equal(pkg.hashtags.length, 7, "giữ nguyên hashtag, không tự cắt");
    assert.ok(pkg.caption.includes("9,81"), "9.81 chuẩn hoá thành 9,81");
    assert.ok(!pkg.caption.includes("9.81"));
    assert.equal(pkg.imageCredits.length, 1);
    assert.ok(pkg.imageCredits[0]!.includes("Jane Doe"));
    assert.equal(pkg.musicCredits.length, 1);
    assert.equal(pkg.creditLines.length, 2);
    assert.ok(!/M811_FUNNEL|QAReport|jobId/.test(pkg.copyText));
    const codes = pkg.issues.map((i) => i.code);
    assert.ok(codes.includes("LEGACY_HASHTAG_TOO_MANY"));
    assert.ok(codes.includes("LEGACY_HASHTAG_ENGLISH"));
    assert.ok(codes.includes("LEGACY_CAPTION_ENGLISH_WORDS"));
    assert.ok(codes.includes("NUMBER_FORMAT_NOT_VI"));
    assert.ok(codes.includes("LEGACY_POST_READY_PLACEHOLDER_DROPPED"));
  });

  it("không header khối: coi cả file là caption, vẫn bỏ dòng nội bộ", () => {
    const pkg = parseLegacyPostReadyText(
      "Vì sao sét nóng hơn Mặt Trời?\n#MathBits #vatly #kienthuc\nStripe live: false\nMusic: Track A by B — CC BY 4.0"
    );
    assert.ok(pkg.caption.includes("Vì sao sét nóng hơn Mặt Trời?"));
    assert.deepEqual(pkg.hashtags, ["#MathBits", "#vatly", "#kienthuc"]);
    assert.equal(pkg.musicCredits.length, 1);
    assert.ok(!pkg.copyText.includes("Stripe"));
  });

  it("input rỗng/bẩn không throw, trả package rỗng kèm cảnh báo", () => {
    for (const input of ["", null, undefined, "--- FILES ---\nVideo: C:\\x\\y.mp4"]) {
      const pkg = parseLegacyPostReadyText(input);
      assert.equal(pkg.caption, "");
      assert.ok(pkg.issues.some((i) => i.code === "LEGACY_POST_READY_CAPTION_MISSING"));
    }
  });
});

describe("upgradeLegacyPostReady (làn 10 vòng 19)", () => {
  it("băng nổi thật: gói sạch hashtag Việt, credit giữ, cover hero băng/cá", () => {
    const pkg = upgradeLegacyPostReady(ICE_POST_READY, {
      hook: "Đá lạnh hơn nước, sao lại nổi trên mặt?",
      elements: ["cục băng", "cá"],
      payoff: "ρ_băng ≈ 0,917 g/cm³ < ρ_nước ≈ 1.000 g/cm³",
    });
    assert.equal(pkg.schemaVersion, "post-package.v1");
    assert.equal(pkg.cover.title, "Vì sao băng nổi");
    assert.ok(pkg.cover.subtitle.length > 0);
    assert.deepEqual(
      pkg.cover.layout.hero.pictograms.map((p) => p.icon),
      ["ice", "fish"]
    );
    assert.equal(pkg.cover.layout.hero.textOnly, false);
    assert.ok(pkg.caption.startsWith("Đá lạnh hơn nước, sao lại nổi trên mặt?"));
    assert.ok(!pkg.caption.includes("0,917"), "payoff mật độ không lộ trên caption");
    assert.ok(!pkg.caption.includes("0.917"));
    assert.ok(pkg.hashtags.length >= 3 && pkg.hashtags.length <= 5);
    assert.ok(pkg.hashtags.includes("#hoahoc"));
    assert.ok(!pkg.hashtags.includes("#chemistry") && !pkg.hashtags.includes("#icefloats"));
    assert.deepEqual(pkg.credits, [
      "Music: Cyborg Ninja by Kevin MacLeod (incompetech.com) — CC BY 4.0",
    ]);
    assert.ok(!/M811_FUNNEL|Stripe|C:\\\\Project/.test(pkg.postReadyText.split("NỘI BỘ")[0]!));
    assert.ok(pkg.issues.every((i) => i.severity !== "error"), JSON.stringify(pkg.issues));
    const codes = pkg.issues.map((i) => i.code);
    assert.ok(codes.includes("LEGACY_HASHTAG_ENGLISH"), "issues gộp cảnh báo legacy");
    assert.ok(codes.includes("NUMBER_FORMAT_NOT_VI"));
    assert.equal(pkg.legacy.title, "Vì sao băng nổi");
  });

  it("Vacuum: caption 9,81 không câu Anh/lặp tiêu đề, hashtag 3-5, hero lông vũ/búa/buồng", () => {
    const pkg = upgradeLegacyPostReady(VACUUM_POST_READY, {
      hook: "Lông vũ và búa, cái nào chạm đất trước?",
      topic: "Rơi tự do trong chân không",
      elements: ["lông vũ", "búa", "buồng chân không"],
      commentPrompt: "Bạn đoán vật nào chạm đất trước?",
    });
    assert.equal(pkg.cover.title, "Lông vũ và búa?");
    assert.equal(pkg.cover.subtitle, "Khám phá rơi tự do trong chân không");
    assert.deepEqual(
      pkg.cover.layout.hero.pictograms.map((p) => p.icon),
      ["feather", "hammer", "vacuum_chamber"]
    );
    assert.ok(pkg.caption.startsWith("Lông vũ và búa, cái nào chạm đất trước?"));
    assert.ok(pkg.caption.includes("9,81"), "công thức giữ, số chuẩn vi-VN");
    assert.ok(!pkg.caption.includes("9.81"));
    assert.ok(!/Guess the answer/.test(pkg.caption), "câu tiếng Anh bị bỏ");
    assert.ok(pkg.hashtags.length >= 3 && pkg.hashtags.length <= 5);
    assert.ok(pkg.hashtags.includes("#vatly"));
    for (const english of ["#physics", "#science", "#vacuum", "#feather", "#hammer", "#quiz"]) {
      assert.ok(!pkg.hashtags.includes(english), `hashtag Anh ${english} bị thay`);
    }
    assert.equal(pkg.credits.length, 2, "credit nhạc + ảnh legacy giữ nguyên");
    assert.ok(pkg.credits.some((line) => line.includes("Jane Doe")));
    assert.ok(pkg.credits.some((line) => line.includes("Volatile Reaction")));
    const copyBlock = pkg.postReadyText.split("BIẾN THỂ CAPTION")[0]!;
    assert.ok(!/M811_FUNNEL|QAReport|jobId|Guess/.test(copyBlock));
    assert.ok(pkg.issues.every((i) => i.severity !== "error"), JSON.stringify(pkg.issues));
    const codes = pkg.issues.map((i) => i.code);
    assert.ok(codes.includes("LEGACY_HASHTAG_TOO_MANY"), "issues gộp cảnh báo legacy");
    assert.ok(codes.includes("LEGACY_CAPTION_ENGLISH_WORDS"));
  });

  it("nhận package legacy đã parse và input rỗng không throw", () => {
    const legacy = parseLegacyPostReadyText(ICE_POST_READY);
    const fromParsed = upgradeLegacyPostReady(legacy, { elements: ["cục băng"] });
    assert.equal(fromParsed.cover.title, "Vì sao băng nổi");
    assert.deepEqual(fromParsed.cover.layout.hero.pictograms.map((p) => p.icon), ["ice"]);
    assert.ok(fromParsed.hashtags.length >= 3 && fromParsed.hashtags.length <= 5);
    assert.ok(fromParsed.issues.every((i) => i.severity !== "error"), JSON.stringify(fromParsed.issues));

    const empty = upgradeLegacyPostReady("");
    assert.ok(empty.cover.title.length > 0);
    assert.ok(empty.caption.length > 0);
    assert.ok(empty.hashtags.length >= 3 && empty.hashtags.length <= 5);
    assert.ok(empty.issues.some((i) => i.code === "LEGACY_POST_READY_CAPTION_MISSING"));
  });
});
