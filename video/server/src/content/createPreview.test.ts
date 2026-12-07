import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { previewCreateVoiceover } from "./createPreview.js";

const CAFE = "Tại sao cafe mang đi 'rẻ' lại đắt hơn bạn nghĩ";

describe("create preview", () => {
  it("shows the cafe voiceover when that topic is still free", () => {
    const preview = previewCreateVoiceover({
      brandId: "xam-nhung-co-tam",
      nicheId: "tien-tui",
      language: "vi",
    });
    assert.equal(preview.topic, CAFE);
    assert.equal(preview.redirectedFrom, null);
    assert.match(preview.script, /cafe mang đi mỗi ngày/i);
    assert.equal(preview.source, "brand_template");
    assert.equal(preview.usedTopics.length, 0);
  });

  it("switches off a topic that already has a video and drops its sentence", () => {
    const spoken =
      "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.";
    const preview = previewCreateVoiceover({
      topic: CAFE,
      brandId: "xam-nhung-co-tam",
      nicheId: "tien-tui",
      language: "vi",
      priorTopics: [CAFE],
      priorScripts: [spoken],
    });
    assert.notEqual(preview.topic, CAFE);
    assert.equal(preview.redirectedFrom, CAFE);
    assert.ok(preview.usedTopics.includes(CAFE));
    assert.doesNotMatch(preview.script, /cafe mang đi mỗi ngày/i);
    assert.ok(preview.script.length > 40);
  });
});
