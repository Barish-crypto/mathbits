import assert from "node:assert/strict";
import test from "node:test";
import {
  buildShortCaptionCues,
  extractCaptionPhrases,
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
