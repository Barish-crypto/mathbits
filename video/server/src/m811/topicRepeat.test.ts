import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { selectAutonomousTopic } from "./topicAndResearch.js";
import { normalizeM811CreateOptions } from "./createOptions.js";

const TOPIC = "Binary Search: tìm một số trong một triệu số";

function queueWith(topic: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "topic-repeat-"));
  const queuePath = path.join(dir, "queue.json");
  fs.writeFileSync(
    queuePath,
    JSON.stringify({ userQueue: [topic], savedBacklog: [], configuredSeries: [] })
  );
  return queuePath;
}

describe("allowTopicRepeat", () => {
  it("keeps the near-duplicate redirect by default", () => {
    const selection = selectAutonomousTopic({
      queuePath: queueWith(TOPIC),
      producedTopics: [{ topic: TOPIC, normalizedTopic: TOPIC, domain: "algorithms" }],
      preferViralFormats: false,
    });
    assert.notEqual(selection.selectedTopic, TOPIC);
  });

  it("re-produces the same topic when the redirect is disabled", () => {
    const selection = selectAutonomousTopic({
      queuePath: queueWith(TOPIC),
      producedTopics: [{ topic: TOPIC, normalizedTopic: TOPIC, domain: "algorithms" }],
      preferViralFormats: false,
      allowTopicRepeat: true,
    });
    assert.equal(selection.selectedTopic, TOPIC);
  });

  it("parses allowTopicRepeat and textOverlay create options", () => {
    const options = normalizeM811CreateOptions({
      allowTopicRepeat: "true",
      textOverlay: [{ fromSec: 0, toSec: 2, text: "Hook", role: "hook" }],
    });
    assert.equal(options.allowTopicRepeat, true);
    assert.deepEqual(options.textOverlay, [
      { fromSec: 0, toSec: 2, text: "Hook", role: "hook" },
    ]);
    assert.throws(
      () => normalizeM811CreateOptions({ allowTopicRepeat: "maybe" }),
      /M811_INVALID_ALLOW_TOPIC_REPEAT/
    );
  });
});
