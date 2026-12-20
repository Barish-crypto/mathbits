import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAutonomousPostReadyPackage,
  buildViralPostReadyCopy,
} from "./autonomousCreator.js";
import { copyBlockOf } from "./postPackage.js";

/**
 * Làn C nối post_ready qua buildPostPackage (làn 10) — artifact bệnh
 * Vacuum m811_job_1797642402883_5c2c94/post_ready.txt: caption lặp
 * tiêu đề, 9.81 dấu chấm, 8 hashtag, placeholder funnel + "Link
 * trong bio" nằm trong phần copy đăng.
 */
const ARTIFACT_TITLE = "Thử thách: Bi Sắt Hay Lông Vũ Rơi Trước? — MathBits";
const ARTIFACT_CAPTION = [
  "Bi sắt hay lông rơi trước? Thử thách: Bi Sắt Hay Lông Vũ Rơi Trước? — F = m·g = m·a => a = g = 9.81 m/s² (Khối lượng m tự triệt tiêu!)",
  "Muốn học sâu hơn? Link trong bio 👇",
  "(Chưa gắn link sản phẩm — set M811_FUNNEL_PRODUCT_URL)",
].join("\n");
const ARTIFACT_HASHTAGS = [
  "#MathBits", "#VatLy", "#HocCungTikTok", "#KienThucThuVi",
  "#STEM", "#MathBitsPack", "#HocSTEM", "#LinkInBio",
];

function vacuumPackage() {
  const legacy = buildViralPostReadyCopy({
    topic: "Vacuum Fall Feather vs Hammer Quiz",
    fallbackTitle: ARTIFACT_TITLE,
    tiktokTitle: ARTIFACT_TITLE,
    tiktokDescription: ARTIFACT_CAPTION,
    tiktokHashtags: ARTIFACT_HASHTAGS,
    language: "vi",
    includeFunnelCta: true,
  });
  // Funnel pack chỉ cho nội bộ; description đầu vào bẩn được
  // buildAutonomousPostReadyPackage/buildPostPackage làm sạch.
  assert.ok(legacy.funnel, "funnel pack cho internalLines");
  return buildAutonomousPostReadyPackage({
    hook: "Bi sắt hay lông rơi trước?",
    topic: ARTIFACT_TITLE,
    domain: "physics",
    payoff: "Đặt câu hỏi ngược trực giác đời thường khi loại bỏ hoàn toàn lực.",
    commentPrompt: "Đáp án của bạn là gì? Comment nhé",
    elements: ["lông vũ", "búa", "bi sắt"],
    caption: legacy.description,
    legacyTitles: [legacy.title, ARTIFACT_TITLE],
    existingCoverTitle: "Bi sắt hay lông rơi trước?",
    existingCoverSubtitle: "Đặt câu hỏi ngược trực giác đời thường",
    existingHashtags: legacy.hashtagLine.split(/\s+/),
    locale: "vi",
    music: {
      title: "Hero Down",
      author: "Kevin MacLeod",
      license: "CC BY 4.0",
      provider: "incompetech",
      sourceUrl: "https://incompetech.com",
    },
    internalLines: [
      "--- REVENUE FUNNEL (1) ---",
      "Product URL chưa gắn — set M811_FUNNEL_PRODUCT_URL",
      "Bio hint: Dán link sản phẩm vào TikTok / YouTube bio trước khi đăng.",
    ],
  });
}

describe("post_ready qua buildPostPackage (làn C, Vacuum)", () => {
  it("caption hook+payoff 9,81+câu hỏi comment, không lặp tiêu đề/placeholder/link bio", () => {
    const pkg = vacuumPackage();
    assert.match(pkg.caption, /^Bi sắt hay lông rơi trước\?/);
    assert.ok(pkg.caption.includes("9,81 m/s²"), pkg.caption);
    assert.ok(!pkg.caption.includes("9.81"), pkg.caption);
    assert.ok(!pkg.caption.includes("Thử thách: Bi Sắt Hay Lông Vũ Rơi Trước?"), pkg.caption);
    assert.ok(
      !/M811_|chưa gắn|link trong bio|muốn học sâu hơn/i.test(pkg.caption),
      pkg.caption
    );
    assert.match(pkg.caption, /Comment nhé/);
    assert.ok(pkg.caption.length <= 350, `${pkg.caption.length}: ${pkg.caption}`);
    assert.deepEqual(
      pkg.issues.filter((i) => i.severity === "error"),
      [],
      JSON.stringify(pkg.issues)
    );
  });

  it("hashtag 8 -> 3..5, cover hero feather/hammer", () => {
    const pkg = vacuumPackage();
    assert.ok(pkg.hashtags.length >= 3 && pkg.hashtags.length <= 5, pkg.hashtags.join(" "));
    assert.ok(
      !pkg.hashtags.some((t) => /linkinbio|mathbitspack|#stem$/i.test(t)),
      pkg.hashtags.join(" ")
    );
    const icons = pkg.cover.layout.hero.pictograms.map((p) => p.icon);
    assert.ok(icons.includes("feather") && icons.includes("hammer"), icons.join(","));
  });

  it("post_ready: placeholder funnel chỉ ở mục nội bộ, khối copy đăng được ngay", () => {
    const pkg = vacuumPackage();
    const copyBlock = copyBlockOf(pkg.postReadyText);
    const internal = pkg.postReadyText.split("--- NỘI BỘ — KHÔNG COPY ĐĂNG ---")[1] ?? "";
    assert.ok(
      !/M811_|chưa gắn|link trong bio|REVENUE FUNNEL/i.test(copyBlock),
      copyBlock
    );
    assert.ok(copyBlock.includes("9,81") && !copyBlock.includes("9.81"), copyBlock);
    assert.ok(copyBlock.includes("CC BY 4.0"), "credit version giữ dấu chấm");
    const tags = copyBlock.match(/#[\p{L}\p{N}_]+/gu) ?? [];
    // Khối copy gồm caption chính + biến thể A/B (không hashtag riêng).
    assert.ok(tags.length >= 3 && tags.length <= 5, tags.join(" "));
    assert.ok(internal.includes("M811_FUNNEL_PRODUCT_URL"), internal);
  });
});
