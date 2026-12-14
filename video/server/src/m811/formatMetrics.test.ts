/**
 * Golden tests lát cắt 7: vòng lặp chỉ số TikTok → học format.
 * Trung vị đúng, mẫu nhỏ không kết luận, thắng/cắt theo ngưỡng spec,
 * dữ liệu lỗi bị chặn, learned rules chỉ ghi khi đủ mẫu.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  aggregateFormatMetrics,
  loadAppliedFormatWeights,
  median,
  pickWeightedFormat,
  recommendFormatWeights,
  recordFormatMetrics,
  syncFormatLearningToLearnedRules,
  validateFormatMetricsInput,
  type M811FormatId,
  type M811FormatMetricsRecord,
} from "./formatMetrics.js";
import { loadLearnedRules } from "./dynamicQaLearner.js";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const PUBLISHED = "2026-12-10T12:00:00.000Z"; // 10 ngày trước NOW

function record(
  format: M811FormatId,
  index: number,
  overrides: Partial<M811FormatMetricsRecord> = {}
): M811FormatMetricsRecord {
  return {
    schemaVersion: "format-metrics.v1",
    jobId: `job-${format}-${index}`,
    videoId: `vid-${format}-${index}`,
    format,
    topic: `Chủ đề ${format} ${index}`,
    publishedAt: PUBLISHED,
    checkpoint: "72h",
    views: 2000,
    completionRatePct: 40,
    avgWatchSec: 12,
    saves: 40,
    shares: 20,
    comments: 10,
    follows: 4,
    recordedAt: NOW.toISOString(),
    ...overrides,
  };
}

function batch(
  format: M811FormatId,
  count: number,
  overrides: Partial<M811FormatMetricsRecord> = {}
): M811FormatMetricsRecord[] {
  return Array.from({ length: count }, (_, i) => record(format, i, overrides));
}

test("median: lẻ, chẵn, rỗng", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test("aggregate: mỗi video tính một lần bằng mốc lớn nhất, tỉ lệ trên 1000 view", () => {
  const records = [
    record("B", 0, { checkpoint: "24h", views: 500, saves: 5 }),
    record("B", 0, { checkpoint: "72h", views: 2000, saves: 60, shares: 20 }),
    record("B", 1, { checkpoint: "24h", views: 900 }),
  ];
  const agg = aggregateFormatMetrics(records).find((a) => a.format === "B")!;
  assert.equal(agg.totalVideos, 2);
  assert.equal(agg.eligibleVideos, 1);
  assert.equal(agg.medianViews, 2000);
  assert.equal(agg.medianSaveSharePer1000, 40);
});

test("mẫu nhỏ: không cắt format, trọng số bằng nhau", () => {
  const records = [
    ...batch("A", 3, { completionRatePct: 20 }),
    ...batch("B", 6, { completionRatePct: 60 }),
    ...batch("C", 6, { completionRatePct: 55 }),
  ];
  const rec = recommendFormatWeights(records, { now: NOW });
  assert.equal(rec.decision, "insufficient_data");
  assert.deepEqual(rec.appliedWeights, { A: 1, B: 1, C: 1 });
  assert.equal(rec.winner, null);
  assert.deepEqual(rec.cut, []);
});

test("trung vị view dưới 500: chưa đủ phân phối, không tuyên bố thắng thua", () => {
  const records = [
    ...batch("A", 6, { views: 300, saves: 6, shares: 3, comments: 2, follows: 1 }),
    ...batch("B", 6, { views: 400, saves: 8, shares: 4, comments: 2, follows: 1, completionRatePct: 70 }),
    ...batch("C", 6, { views: 350, saves: 7, shares: 3, comments: 2, follows: 1 }),
  ];
  const rec = recommendFormatWeights(records, { now: NOW });
  assert.equal(rec.decision, "insufficient_distribution");
  assert.deepEqual(rec.appliedWeights, { A: 1, B: 1, C: 1 });
});

test("format thắng rõ + format thua bị giảm trọng số", () => {
  const records = [
    // A: completion 25%, save+share 15/1000
    ...batch("A", 6, { completionRatePct: 25, saves: 20, shares: 10 }),
    // B: completion 60%, save+share 50/1000 → thắng
    ...batch("B", 6, { completionRatePct: 60, saves: 70, shares: 30 }),
    // C: completion 45%, save+share 35/1000 → giữ
    ...batch("C", 6, { completionRatePct: 45, saves: 50, shares: 20 }),
  ];
  const rec = recommendFormatWeights(records, { now: NOW });
  assert.equal(rec.decision, "scale_winner");
  assert.equal(rec.winner, "B");
  assert.deepEqual(rec.cut, ["A"]);
  assert.equal(rec.appliedWeights.B, 2);
  assert.equal(rec.appliedWeights.A, 0.25);
  assert.equal(rec.appliedWeights.C, 1);
  assert.ok(rec.reasons.some((r) => r.includes("60%")));
});

test("cách biệt nhỏ: hoà, giữ cả ba", () => {
  const records = [
    ...batch("A", 6, { completionRatePct: 42 }),
    ...batch("B", 6, { completionRatePct: 45 }),
    ...batch("C", 6, { completionRatePct: 43 }),
  ];
  const rec = recommendFormatWeights(records, { now: NOW });
  assert.equal(rec.decision, "keep_all");
  assert.deepEqual(rec.appliedWeights, { A: 1, B: 1, C: 1 });
});

test("cờ tắt: chỉ đề xuất, không áp dụng", () => {
  const records = [
    ...batch("A", 6, { completionRatePct: 25, saves: 20, shares: 10 }),
    ...batch("B", 6, { completionRatePct: 60, saves: 70, shares: 30 }),
    ...batch("C", 6, { completionRatePct: 45, saves: 50, shares: 20 }),
  ];
  const rec = recommendFormatWeights(records, { now: NOW, weightsEnabled: false });
  assert.equal(rec.weights.B, 2);
  assert.deepEqual(rec.appliedWeights, { A: 1, B: 1, C: 1 });
});

test("validate: dữ liệu lỗi bị chặn", () => {
  const base = {
    videoId: "vid-x",
    format: "B",
    topic: "Binary Search",
    publishedAt: PUBLISHED,
    checkpoint: "72h",
    views: 2000,
    saves: 10,
  };
  assert.throws(
    () => validateFormatMetricsInput({ ...base, views: -5 }, NOW),
    /M811_FORMAT_METRICS_INVALID/
  );
  assert.throws(
    () => validateFormatMetricsInput({ ...base, saves: 3000 }, NOW),
    /không thể lớn hơn views/
  );
  assert.throws(
    () => validateFormatMetricsInput({ ...base, completionRatePct: 140 }, NOW),
    /completionRatePct/
  );
  assert.throws(
    () => validateFormatMetricsInput({ ...base, format: "D" }, NOW),
    /format phải là/
  );
  // Chưa tới mốc 72h
  assert.throws(
    () =>
      validateFormatMetricsInput(
        { ...base, publishedAt: "2026-12-20T00:00:00.000Z" },
        NOW
      ),
    /chưa tới mốc 72h/
  );
  const ok = validateFormatMetricsInput(base, NOW);
  assert.equal(ok.format, "B");
  assert.equal(ok.shares, 0);
});

test("record + learned rules: chỉ ghi khi đủ mẫu, upsert cùng mốc", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m811-format-metrics-"));
  const storePath = path.join(dir, "metrics.json");
  const learnedPath = path.join(dir, "learned.json");
  try {
    // Mẫu nhỏ: sync không ghi learned rule
    const small = recommendFormatWeights(batch("B", 2), { now: NOW });
    assert.equal(syncFormatLearningToLearnedRules(small, learnedPath), null);
    assert.equal(fs.existsSync(learnedPath), false);

    // Ghi thật qua recordFormatMetrics + upsert
    const input = {
      videoId: "vid-1",
      format: "B",
      topic: "Binary Search",
      publishedAt: PUBLISHED,
      checkpoint: "72h",
      views: 2000,
      completionRatePct: 55,
      saves: 60,
      shares: 20,
      comments: 5,
      follows: 3,
    };
    recordFormatMetrics(input, { storePath, now: NOW });
    const { records } = recordFormatMetrics(
      { ...input, views: 2500 },
      { storePath, now: NOW }
    );
    assert.equal(records.length, 1);
    assert.equal(records[0]!.views, 2500);
    // Đổi format cùng videoId bị chặn
    assert.throws(
      () => recordFormatMetrics({ ...input, format: "A" }, { storePath, now: NOW }),
      /đã ghi format B/
    );

    // Đủ mẫu thắng rõ: learned rule được ghi và đọc lại thành trọng số áp dụng
    const full = [
      ...batch("A", 6, { completionRatePct: 25, saves: 20, shares: 10 }),
      ...batch("B", 6, { completionRatePct: 60, saves: 70, shares: 30 }),
      ...batch("C", 6, { completionRatePct: 45, saves: 50, shares: 20 }),
    ];
    const rec = recommendFormatWeights(full, { now: NOW });
    const rule = syncFormatLearningToLearnedRules(rec, learnedPath);
    assert.ok(rule);
    assert.equal(loadLearnedRules(learnedPath).formatLearning?.winner, "B");
    assert.deepEqual(loadAppliedFormatWeights(learnedPath, {}), { A: 0.25, B: 2, C: 1 });
    // Cờ tắt → trọng số bằng nhau dù đã học
    assert.deepEqual(
      loadAppliedFormatWeights(learnedPath, { M811_FORMAT_WEIGHTS_ENABLED: "0" }),
      { A: 1, B: 1, C: 1 }
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("pickWeightedFormat: bằng nhau thì null (giữ hành vi cũ), lệch thì xác định", () => {
  assert.equal(pickWeightedFormat(["A", "B"], { A: 1, B: 1, C: 1 }, "seed"), null);
  const weights = { A: 0.25, B: 2, C: 1 };
  const first = pickWeightedFormat(["A", "B"], weights, "job-1:binary-search");
  assert.equal(first, pickWeightedFormat(["A", "B"], weights, "job-1:binary-search"));
  // Tỉ lệ dài hạn nghiêng về B
  let bCount = 0;
  for (let i = 0; i < 200; i++) {
    if (pickWeightedFormat(["A", "B"], weights, `seed-${i}`) === "B") bCount++;
  }
  assert.ok(bCount > 140, `B được chọn ${bCount}/200, kỳ vọng nghiêng mạnh về B`);
});
