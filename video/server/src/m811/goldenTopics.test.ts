/**
 * Golden-topic regression (lát cắt 6): TopicBrief → DesignPlan → QAReport
 * ở tầng contract, fixture không mạng/không render. Chạy được trong CI.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GOLDEN_TOPICS, formatGoldenTable, runGoldenTopics } from "./goldenTopics.js";

describe("golden topics contract harness", () => {
  it("đa domain + bẫy: mọi chủ đề đạt kỳ vọng pass/refuse/downgrade", async () => {
    const rows = await runGoldenTopics();
    assert.equal(rows.length, GOLDEN_TOPICS.length);
    const failed = rows.filter((r) => !r.passed);
    assert.equal(
      failed.length,
      0,
      `Golden topics lệch kỳ vọng:\n${formatGoldenTable(rows)}\n${failed.map((r) => `${r.topic}: ${r.detail}`).join("\n")}`
    );
  });

  it("QA contract-only không bao giờ publishable khi thiếu bằng chứng render", async () => {
    const rows = await runGoldenTopics();
    for (const r of rows) {
      assert.equal(r.qaPublishable, false, `${r.topic}: QA thiếu evidence mà publishable`);
      if (r.qaScore != null) assert.ok(r.qaScore <= 84, `${r.topic}: score ${r.qaScore} vượt trần evidence`);
    }
  });

  it("bảng báo cáo có đủ cột pass/refuse/downgrade", async () => {
    const table = formatGoldenTable(await runGoldenTopics());
    assert.ok(table.includes("Binary Search"));
    assert.ok(table.includes("refuse"));
    assert.ok(table.includes("downgrade"));
    assert.ok(table.includes(`${GOLDEN_TOPICS.length}/${GOLDEN_TOPICS.length}`));
  });
});
