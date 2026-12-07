import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { XAM_NHUNG_CO_TAM } from "../content/brands/xamNhungCoTam.js";
import { nicheSpokenFacts } from "../content/nicheFacts.js";
import type { NarrationSegment } from "./types.js";
import { segmentNarration, splitClauses } from "./narrationSegments.js";

function assertTiles(segs: NarrationSegment[], total: number): void {
  assert.ok(segs.length > 0);
  assert.equal(segs[0].startSec, 0);
  assert.equal(segs[segs.length - 1].endSec, total);
  segs.forEach((s, i) => {
    assert.equal(s.index, i);
    assert.equal(s.segmentId, `seg-${i + 1}`);
    assert.ok(s.endSec > s.startSec, `${s.segmentId} has positive duration`);
    if (i > 0) assert.equal(s.startSec, segs[i - 1].endSec);
  });
}

const topic = XAM_NHUNG_CO_TAM.niches.find((n) => n.id === "tien-tui")!.sampleTopics[0];
const fact = nicheSpokenFacts(topic, "vi").find((f) => f.startsWith("Cafe mang đi"))!;
const SCRIPT = `${topic}? ${fact} Save lại trước khi gọi ly cafe tiếp theo.`;

describe("narrationSegments", () => {
  it("splits at sentence, dash and connector boundaries", () => {
    const c = splitClauses("Nghe xàm nha — nhưng quên mang sạc đang phá ngày bạn. Thay vì lo, hãy thử.");
    assert.deepEqual(c.map((x) => x.words.join(" ")), ["Nghe xàm nha", "nhưng quên mang sạc đang phá ngày bạn.", "Thay vì lo, hãy thử."]);
    assert.equal(c[1].strength, 2);
    assert.deepEqual(splitClauses("   "), []);
  });

  it("assigns purposes for a real 15s brand script and tiles exactly", () => {
    const segs = segmentNarration({ spokenText: SCRIPT, totalSec: 15, language: "vi" });
    assertTiles(segs, 15);
    assert.ok(segs.length >= 3 && segs.length <= Math.ceil(15 / 2.4));
    assert.equal(segs[0].purpose, "hook");
    const last = segs[segs.length - 1];
    assert.equal(last.purpose, "cta");
    assert.match(last.text, /Save lại/);
    assert.equal(segs[segs.length - 2].purpose, "payoff");
    assert.ok(segs.every((s) => s.timingFromTts === false));
    assert.ok(segs.every((s) => s.endSec - s.startSec >= 1.2), segs.map((s) => s.endSec - s.startSec).join(","));
    assert.ok(segs[0].concepts.some((c) => c.key === "takeaway_coffee"));
    assert.ok(last.concepts.some((c) => c.key === "save_cta"));
    assert.ok(segs.every((s) => s.concepts.length > 0));
  });

  it("marks the second segment as a problem when it carries negative cues", () => {
    const segs = segmentNarration({
      spokenText: "Bạn có hay mua đồ rồi hối không? Mua xong là mất tiền oan. Mình ghi vào notes và chờ đến ngày mai. Follow để nghe tiếp.",
      totalSec: 12,
      language: "vi",
    });
    assertTiles(segs, 12);
    assert.equal(segs[1].purpose, "problem");
    assert.equal(segs[segs.length - 1].purpose, "cta");
  });

  it("detects step, example and evidence segments", () => {
    const segs = segmentNarration({
      spokenText: "Chia lương kiểu không hoàn hảo. Nghe hơi lạ thật đấy bạn ơi. Một: để riêng tiền nhà trước tiên. Ví dụ lương mười triệu thì để riêng ba. Chi tiêu còn lại khoảng 30% cho ăn uống. Cuối tháng bạn sẽ thấy nhẹ đầu hơn hẳn. Follow để nghe tiếp nha.",
      totalSec: 21,
      language: "vi",
      maxSegments: 7,
    });
    assertTiles(segs, 21);
    assert.deepEqual(segs.map((s) => s.purpose), ["hook", "context", "explanation", "example", "evidence", "payoff", "cta"]);
    assert.equal(segs[0].concepts[0].key, "salary_budget");
  });

  it("uses TTS phrases, merging short ones and splitting long ones", () => {
    const phrases = [
      { text: "Tại sao cafe mang đi", startSec: 0.1, endSec: 1.0 },
      { text: "rẻ lại đắt hơn bạn nghĩ?", startSec: 1.1, endSec: 2.4 },
      { text: "Cafe mang đi mỗi ngày trông rẻ, nhưng cộng cả tháng thường đắt hơn gói tự pha có chủ đích.", startSec: 2.6, endSec: 10.2 },
      { text: "Save lại trước khi gọi ly cafe tiếp theo.", startSec: 10.4, endSec: 13.6 },
    ];
    const segs = segmentNarration({ spokenText: SCRIPT, totalSec: 14, language: "vi", phrases });
    assertTiles(segs, 14);
    assert.ok(segs.every((s) => s.timingFromTts));
    assert.equal(segs[0].text, "Tại sao cafe mang đi rẻ lại đắt hơn bạn nghĩ?");
    assert.ok(segs.every((s) => s.endSec - s.startSec <= 4.5 + 1e-9), segs.map((s) => s.endSec - s.startSec).join(","));
    assert.equal(segs[segs.length - 1].purpose, "cta");
    assert.ok(segs.length >= 4);
  });

  it("clamps phrases that overrun totalSec and ignores junk phrases", () => {
    const segs = segmentNarration({
      spokenText: "",
      totalSec: 6,
      language: "vi",
      phrases: [
        { text: "Quên mang sạc hoài.", startSec: 0, endSec: 3 },
        { text: "", startSec: 3, endSec: 4 },
        { text: "Để sạc ngay cạnh chìa khóa.", startSec: 3.2, endSec: 8 },
        { text: "bad", startSec: Number.NaN, endSec: 2 },
      ],
    });
    assertTiles(segs, 6);
    assert.equal(segs.length, 2);
  });

  it("refines estimated boundaries from word timings", () => {
    const text = "Quên mang sạc hoài luôn. Để sạc ngay cạnh chìa khóa nha.";
    const ws = text.split(" ");
    const words = ws.map((w, i) => ({ word: w, startSec: i < 5 ? i * 0.3 : 4 + (i - 5) * 0.5, endSec: i < 5 ? i * 0.3 + 0.25 : 4.4 + (i - 5) * 0.5 }));
    const segs = segmentNarration({ spokenText: text, totalSec: 8, language: "vi", words });
    assertTiles(segs, 8);
    // Second clause spans 5.3s > 4.5s, so it is split once more.
    assert.equal(segs.length, 3);
    assert.ok(segs[0].timingFromTts);
    assert.ok(Math.abs(segs[0].endSec - (words[4].endSec + words[5].startSec) / 2) < 1e-6, String(segs[0].endSec));
  });

  it("respects maxSegments and the default cap of 12", () => {
    const long = Array.from({ length: 30 }, (_, i) => `Câu số ${i} nói về thói quen nhỏ.`).join(" ");
    assert.equal(segmentNarration({ spokenText: long, totalSec: 60, language: "vi", maxSegments: 5 }).length, 5);
    const def = segmentNarration({ spokenText: long, totalSec: 60, language: "vi" });
    assert.ok(def.length <= 12);
    assertTiles(def, 60);
  });

  it("is NaN/empty safe", () => {
    assert.deepEqual(segmentNarration({ spokenText: "", totalSec: 10, language: "vi" }), []);
    const segs = segmentNarration({ spokenText: "Một câu ngắn thôi.", totalSec: Number.NaN, language: "vi" });
    assert.equal(segs.length, 1);
    assert.ok(Number.isFinite(segs[0].endSec) && segs[0].endSec > 0);
    assert.equal(segs[0].purpose, "hook");
  });
});
