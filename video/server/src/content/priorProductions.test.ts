import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { brandTopicCandidates } from "./brands/registry.js";
import { pickFreshTopic, sentenceWasSpoken, topicTooClose } from "./priorProductions.js";

describe("prior productions", () => {
  it("picks the next niche topic when first sorting topic was already produced", () => {
    const used = "Bubble Sort hoạt động thế nào";
    const candidates = brandTopicCandidates({
      brandId: "xam-nhung-co-tam",
      nicheId: "sorting",
    });
    assert.equal(candidates[0], used);
    const fresh = pickFreshTopic(candidates, [used]);
    assert.ok(fresh);
    assert.equal(topicTooClose(used, [used]), true);
    assert.equal(topicTooClose(fresh!, [used]), false);
    assert.notEqual(fresh, used);
  });

  it("treats a sentence inside an older voiceover as already spoken", () => {
    const line =
      "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.";
    const video = `Nghe đơn giản nha. ${line} Save lại.`;
    assert.equal(sentenceWasSpoken(line, [video]), true);
    assert.equal(sentenceWasSpoken("Save lại.", [video]), false);
  });
});
