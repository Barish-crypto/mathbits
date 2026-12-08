import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { previewCreateVoiceover } from "./createPreview.js";

const BUBBLE = "Bubble Sort hoạt động thế nào";

describe("create preview", () => {
  it("shows the first sorting topic voiceover when that topic is still free", () => {
    const preview = previewCreateVoiceover({
      brandId: "xam-nhung-co-tam",
      nicheId: "sorting",
      language: "vi",
    });
    assert.equal(preview.topic, BUBBLE);
    assert.equal(preview.redirectedFrom, null);
    assert.ok(preview.script.length > 40);
    assert.equal(preview.source, "brand_template");
    assert.equal(preview.usedTopics.length, 0);
  });

  it("switches off a topic that already has a video", () => {
    const preview = previewCreateVoiceover({
      topic: BUBBLE,
      brandId: "xam-nhung-co-tam",
      nicheId: "sorting",
      language: "vi",
      priorTopics: [BUBBLE],
      priorScripts: [`Hook về ${BUBBLE}. Tip ngắn. Follow MathBits.`],
    });
    assert.notEqual(preview.topic, BUBBLE);
    assert.equal(preview.redirectedFrom, BUBBLE);
    assert.ok(preview.usedTopics.includes(BUBBLE));
    assert.ok(preview.script.length > 40);
  });
});
