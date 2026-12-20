import assert from "node:assert/strict";
import test from "node:test";
import {
  creditsPoint,
  filterCatalog,
  foldVi,
  nextPollDelayMs,
  qaDimensionPoints,
} from "./dashboardInsights";

test("qaDimensionPoints: fraction + tone theo ngưỡng", () => {
  const pts = qaDimensionPoints([
    { label: "Hình", score: 13, maxScore: 15 },
    { label: "Chữ", score: 9, maxScore: 15 },
    { label: "Âm thanh", score: 3, maxScore: 10 },
  ]);
  assert.equal(pts[0].tone, "ok");
  assert.equal(pts[1].tone, "warn");
  assert.equal(pts[2].tone, "danger");
  assert.ok(Math.abs(pts[0].fraction - 13 / 15) < 1e-9);
});

test("creditsPoint: hết lượt là danger, còn lại đúng", () => {
  assert.deepEqual(creditsPoint(30, 30), {
    used: 30,
    total: 30,
    remaining: 0,
    fractionUsed: 1,
    tone: "danger",
  });
  assert.equal(creditsPoint(3, 30).tone, "ok");
});

test("filterCatalog: tìm không dấu + lọc môn", () => {
  const topics = [
    { id: "1", title: "Vì sao băng nổi?", subject: "chemistry", tags: ["mật độ"] },
    { id: "2", title: "Sét nóng hơn Mặt Trời?", subject: "physics" },
    { id: "3", title: "Counting Sort", subject: "math" },
  ];
  assert.equal(foldVi("Băng Nổi Đẹp"), "bang noi dep");
  assert.deepEqual(filterCatalog(topics, "bang noi").map((t) => t.id), ["1"]);
  assert.deepEqual(filterCatalog(topics, "mat do").map((t) => t.id), ["1"]);
  assert.deepEqual(filterCatalog(topics, "", "physics").map((t) => t.id), ["2"]);
  assert.deepEqual(filterCatalog(topics, "khong co"), []);
});

test("nextPollDelayMs: đổi stage thì nhanh, đứng yên thì backoff có trần", () => {
  assert.equal(nextPollDelayMs({ unchangedPolls: 9, stageChanged: true }), 1500);
  assert.equal(nextPollDelayMs({ unchangedPolls: 0, stageChanged: false }), 1500);
  assert.equal(nextPollDelayMs({ unchangedPolls: 2, stageChanged: false }), 6000);
  assert.equal(nextPollDelayMs({ unchangedPolls: 99, stageChanged: false }), 10000);
});
