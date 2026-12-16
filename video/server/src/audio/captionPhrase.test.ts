import assert from "node:assert/strict";
import test from "node:test";
import {
  assertCaptionDisplayCues,
  buildShortCaptionCues,
  countCaptionWords,
  extractCaptionPhrases,
  validateCaptionDisplayCues,
} from "./captionPhrase.js";

const COFER_SEGMENTS = [
  {
    segmentId: "hook-01",
    displayText: "Đồng tiền ai cũng tin nhất, đang lặng lẽ mất chỗ.",
    startSec: 0,
    endSec: 2.96,
  },
  {
    segmentId: "hook-02",
    displayText:
      "Quý 2/2026, theo COFER của IMF, đô la Mỹ còn 56,70% dự trữ ngoại hối toàn cầu.",
    startSec: 3.28,
    endSec: 11.6,
  },
  {
    segmentId: "hook-03",
    displayText: "Euro đứng thứ hai, với 20,60%.",
    startSec: 11.92,
    endSec: 15.28,
  },
  {
    segmentId: "hook-04",
    displayText: "Thấp nhất trong nhiều thập kỷ — trật tự đổi chiều chăng?",
    startSec: 15.6,
    endSec: 18.64,
  },
];

test("caption keyword phrase: COFER sample phrases are 5-7 words, numbers kept", () => {
  const cues = buildShortCaptionCues(COFER_SEGMENTS);
  for (const cue of cues) {
    assert.ok(
      cue.wordCount >= 5 && cue.wordCount <= 7,
      `${cue.text} has ${cue.wordCount} words`
    );
    assert.equal(cue.text.split(/\s+/).length, cue.wordCount);
  }
  const joined = cues.map((c) => c.text).join(" | ");
  // Số liệu + mốc + nguồn không được mất khi rút ngắn.
  for (const must of ["2/2026", "COFER", "IMF", "56,70%", "20,60%", "Euro"]) {
    assert.ok(joined.includes(must), `missing ${must} in ${joined}`);
  }
  // Không còn nguyên câu dài trên màn hình.
  assert.ok(cues.every((c) => c.text !== c.sourceText || c.wordCount <= 7));
});

test("caption keyword phrase: segment timing bounds unchanged", () => {
  const cues = buildShortCaptionCues(COFER_SEGMENTS);
  for (const segment of COFER_SEGMENTS) {
    const own = cues.filter((c) => c.segmentId === segment.segmentId);
    assert.ok(own.length >= 1);
    assert.equal(own[0]!.startSec, segment.startSec);
    assert.equal(own.at(-1)!.endSec, segment.endSec);
    for (let i = 1; i < own.length; i++) {
      assert.ok(own[i]!.startSec >= own[i - 1]!.startSec);
      assert.ok(own[i]!.endSec > own[i]!.startSec);
    }
  }
});

test("caption keyword phrase: does not split noun compounds", () => {
  const phrases = extractCaptionPhrases(COFER_SEGMENTS[1]!.displayText);
  const joined = phrases.join(" | ");
  assert.ok(!joined.includes("đô | la"), joined);
  assert.ok(!joined.includes("dự | trữ"), joined);
  assert.ok(!joined.includes("ngoại | hối"), joined);
  assert.ok(!joined.includes("toàn | cầu"), joined);
});

test("caption keyword phrase: short narration kept as-is, empty stays empty", () => {
  assert.deepEqual(extractCaptionPhrases("Euro còn 20,60%."), [
    "Euro còn 20,60%",
  ]);
  assert.deepEqual(extractCaptionPhrases(""), []);
  assert.deepEqual(buildShortCaptionCues([]), []);
});

test("caption keyword phrase: long narration splits into 5-7 word phrases", () => {
  const phrases = extractCaptionPhrases(
    "Ngân hàng trung ương giữ lãi suất cao trong nhiều tháng để kéo lạm phát xuống gần mục tiêu hai phần trăm mỗi năm."
  );
  assert.ok(phrases.length >= 2);
  for (const phrase of phrases) {
    const words = phrase.split(/\s+/).length;
    assert.ok(words >= 5 && words <= 7, `${phrase} has ${words} words`);
  }
});

// --- G11 defect injection (Paul hub 2026-12-16T17:30Z, gói 0acf4788) ---

test("G11 validator: COFER sample display cues pass, 0 cue >7 words", () => {
  const cues = buildShortCaptionCues(COFER_SEGMENTS);
  const validation = validateCaptionDisplayCues(cues);
  assert.equal(validation.ok, true, JSON.stringify(validation.violations));
  assert.deepEqual(validation.wordCounts, [7, 7, 7, 5, 5, 5]);
  assert.equal(validation.maxWordCount, 7);
});

test("G11 validator: Paul's two 8-word spec cues are blocked", () => {
  // Nguyên văn 2 cue 8 từ Paul đo trên spec integrate2 (cue #2, #17).
  for (const text of [
    "Giam tu 57,18% o 2026Q1; euro chiem 20,60%.",
    "Du tru va gap khoang 2,75 lan euro.",
  ]) {
    assert.equal(countCaptionWords(text), 8, text);
    const validation = validateCaptionDisplayCues([
      { startSec: 0, endSec: 2, text },
    ]);
    assert.equal(validation.ok, false);
    assert.equal(validation.violations[0]!.kind, "too_many_words");
    assert.throws(
      () => assertCaptionDisplayCues([{ startSec: 0, endSec: 2, text }]),
      /CAPTION_G11_VIOLATION/
    );
  }
});

test("G11 validator: whole-sentence karaoke display is blocked", () => {
  // Renderer hiện cả câu (17 từ) dù spec cue con đều <=7: vẫn FAIL G11.
  const validation = validateCaptionDisplayCues([
    {
      startSec: 0,
      endSec: 6,
      text: "Quý 2/2026, theo COFER của IMF, đô la Mỹ còn 56,70% dự trữ ngoại hối toàn cầu.",
    },
  ]);
  assert.equal(validation.ok, false);
  assert.equal(validation.violations[0]!.kind, "too_many_words");
});

test("G11 validator: overlapping caption phrases blocked, touching ok", () => {
  const overlap = validateCaptionDisplayCues([
    { startSec: 0, endSec: 3, text: "Đồng tiền tin lặng lẽ mất chỗ" },
    { startSec: 2.5, endSec: 5, text: "Euro đứng thứ hai 20,60%" },
  ]);
  assert.equal(overlap.ok, false);
  assert.ok(overlap.violations.some((v) => v.kind === "overlap"));
  // Cụm cũ tắt đúng lúc cụm mới hiện: không chồng.
  const touching = validateCaptionDisplayCues([
    { startSec: 0, endSec: 3, text: "Đồng tiền tin lặng lẽ mất chỗ" },
    { startSec: 3, endSec: 5, text: "Euro đứng thứ hai 20,60%" },
  ]);
  assert.equal(touching.ok, true, JSON.stringify(touching.violations));
});

test("G11 validator: caption overlapping takeaway/overlay layer blocked", () => {
  const cues = [{ startSec: 22.5, endSec: 25.5, text: "Euro đứng thứ hai 20,60%" }];
  for (const layer of ["takeaway", "overlay"]) {
    const validation = validateCaptionDisplayCues(cues, [
      { layer, startSec: 23, endSec: 26, text: "lớp chữ khác" },
    ]);
    assert.equal(validation.ok, false, layer);
    assert.ok(
      validation.violations.some(
        (v) => v.kind === "overlap" && v.detail.includes(layer)
      )
    );
  }
  // Lớp khác hiện ngoài khoảng caption: qua.
  assert.equal(
    validateCaptionDisplayCues(cues, [
      { layer: "takeaway", startSec: 26, endSec: 28 },
    ]).ok,
    true
  );
});

// --- Paul re-QA 2026-12-16T17:39Z: 3 lỗ phá ngưỡng G11 ---

test("caption phrase: negation + directional verb never dropped", () => {
  // Ca nguyên văn Paul: trước vá ra "Các dự trữ đô la năm nay".
  const phrases = extractCaptionPhrases(
    "Các nước không giảm dự trữ đô la năm nay"
  );
  const joined = phrases.join(" ");
  assert.ok(joined.includes("không"), joined);
  assert.ok(joined.includes("giảm"), joined);
  assert.ok(joined.includes("dự trữ"), joined);
  for (const phrase of phrases) {
    assert.ok(phrase.split(/\s+/).length <= 7, phrase);
  }
});

test("G11 validator: caption dropping source negation is blocked", () => {
  const sourceText = "Các nước không giảm dự trữ đô la năm nay";
  const dropped = validateCaptionDisplayCues([
    { startSec: 0, endSec: 2, text: "Các dự trữ đô la năm nay", sourceText },
  ]);
  assert.equal(dropped.ok, false);
  assert.ok(dropped.violations.some((v) => v.kind === "negation_dropped"));
  const kept = validateCaptionDisplayCues([
    { startSec: 0, endSec: 2, text: "không giảm dự trữ đô la", sourceText },
  ]);
  assert.equal(kept.ok, true, JSON.stringify(kept.violations));
});

test("caption phrase: fallback respects 7-word ceiling (8 acronym / 9 numbers)", () => {
  for (const text of [
    "COFER IMF ECB FED BOJ PBOC SNB RBA",
    "1 2 3 4 5 6 7 8 9",
  ]) {
    const phrases = extractCaptionPhrases(text);
    assert.ok(phrases.length >= 2, `${text} -> ${phrases.join(" | ")}`);
    for (const phrase of phrases) {
      const words = phrase.split(/\s+/).length;
      assert.ok(words <= 7, `${phrase} has ${words} words`);
    }
    // Không token không-bỏ-được nào bị mất.
    assert.equal(phrases.join(" "), text);
  }
});

test("caption cues: short segment cues never overlap or overflow segment", () => {
  // Segment 0.6s nhiều cụm: sàn 0.3s cũ gây chồng 0.09/0.06s và
  // cue cuối end 0.75 vượt sang segment kế.
  const cues = buildShortCaptionCues([
    {
      segmentId: "short",
      displayText:
        "Ngân hàng trung ương giữ lãi suất cao trong nhiều tháng để kéo lạm phát xuống gần mục tiêu hai phần trăm mỗi năm",
      startSec: 0,
      endSec: 0.6,
    },
  ]);
  assert.ok(cues.length >= 3, JSON.stringify(cues));
  for (const cue of cues) {
    assert.ok(cue.endSec <= 0.6, `${cue.text} end ${cue.endSec}`);
    assert.ok(cue.endSec > cue.startSec, cue.text);
  }
  const validation = validateCaptionDisplayCues(cues);
  assert.equal(validation.ok, true, JSON.stringify(validation.violations));
});
