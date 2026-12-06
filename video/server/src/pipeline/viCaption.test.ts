import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  localizeCaptionLoanwords,
  splitViCaptionChunks,
  wrapViCaption,
  endsWithBrokenViPair,
} from "./viCaption.js";
import { formatBurnInCaption, splitIntoCaptionChunks } from "./subtitleTiming.js";
import { phrasesFromWords, proportionalWordTimestamps } from "../audio/wordTimestamps.js";

describe("viCaption", () => {
  it("localizes common EN loanwords for burn-in", () => {
    const s = localizeCaptionLoanwords("Save clip này và follow để xem tiếp");
    assert.match(s, /Lưu/i);
    assert.match(s, /theo dõi/i);
    assert.equal(/follow/i.test(s), false);
  });

  it("wrap/split tolerate NaN maxChars", () => {
    const text = "thử ngắn thay vì nhồi hết lý thuyết một lúc";
    const w = wrapViCaption(text, Number.NaN);
    assert.ok(w.length > 0);
    assert.ok(!w.includes("undefined"));
    const chunks = splitViCaptionChunks(text, Number.NaN);
    assert.ok(chunks.length >= 1);
    assert.ok(chunks.every((c) => c.length > 0));
  });

  it("does not break thay vì / quy tắc / lý thuyết across lines", () => {
    const w = wrapViCaption("thử ngắn thay vì nhồi hết lý thuyết một lúc", 22);
    assert.equal(/thay\s*\n\s*vì/i.test(w), false);
    assert.equal(/lý\s*\n\s*thuyết/i.test(w), false);
    const chunks = splitViCaptionChunks(
      "Ghi lại kết quả sau vài lần thử ngắn thay vì nhồi hết lý thuyết một lúc.",
      28
    );
    const joined = chunks.join(" | ");
    assert.equal(/thay\s*\|\s*vì/i.test(joined), false);
    assert.ok(chunks.some((c) => /thay vì/i.test(c)));
  });

  it("keeps tiếp theo and quy tắc in the same cue when packing", () => {
    const chunks = splitIntoCaptionChunks(
      "Save clip này và follow để xem phần tiếp theo về 3 quy tắc vàng để đọc sách.",
      28
    );
    const flat = chunks.join(" || ");
    assert.match(flat, /Lưu/i);
    assert.match(flat, /theo dõi/i);
    assert.equal(/tiếp\s*\|\|\s*theo/i.test(flat), false);
    assert.equal(/quy\s*\|\|\s*tắc/i.test(flat), false);
  });

  it("formatBurnInCaption wraps to two lines max", () => {
    const t = formatBurnInCaption(
      "mỗi ngày dù bận rộn: bắt đầu bằng một ví dụ nhỏ bạn làm được",
      28
    );
    assert.ok(t.split("\n").length <= 2);
    assert.equal(/ví\s*\n\s*dụ/i.test(t), false);
  });

  it("phrasesFromWords does not orphan lý from thuyết", () => {
    const script =
      "Ghi lại kết quả sau vài lần thử ngắn thay vì nhồi hết lý thuyết một lúc.";
    const words = proportionalWordTimestamps(script, 10);
    const phrases = phrasesFromWords(words, 28);
    const texts = phrases.map((p) => p.text);
    for (let i = 0; i < texts.length; i++) {
      assert.equal(endsWithBrokenViPair(texts[i]) && i < texts.length - 1, false);
      if (/\blý\b/i.test(texts[i]) && !/lý thuyết/i.test(texts[i])) {
        assert.fail(`orphaned lý in cue: ${texts[i]}`);
      }
    }
    assert.ok(texts.some((t) => /thay vì/i.test(t)));
  });
});
