import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildVoiceSyncedSubtitles,
  clampSubtitleCuesToMediaCap,
  enforceMinCueDwell,
  limitCueLines,
  SUBTITLE_BURN_IN_LINE_CHARS,
  sanitizeSpokenScript,
  splitIntoCaptionChunks,
  splitSpokenSentences,
  SUBTITLE_DEFAULT_MIN_CUE_SEC,
} from "./subtitleTiming.js";

describe("subtitleTiming", () => {
  it("strips LLM meta from spoken script", () => {
    const s = sanitizeSpokenScript(
      'Dưới đây là kịch bản:\n**HOOK** "Xin chào!"\n**BODY** Mẹo 1: ngủ sớm.'
    );
    assert.equal(s.includes("HOOK"), false);
    assert.equal(s.includes("**"), false);
    assert.match(s, /Xin chào/i);
    assert.match(s, /ngủ sớm/i);
  });

  it("REGRESSION: bare HOOK/BODY label lines do not leave a stray leading period", () => {
    const s = sanitizeSpokenScript("**HOOK**\nXin chào bạn");
    assert.equal(s.startsWith("."), false);
    assert.equal(/^\s*\./.test(s), false);
    assert.match(s, /^Xin chào bạn/i);
    assert.equal(s.includes("HOOK"), false);
  });

  it("restores full stops an LLM dropped between lines and inside run-ons", () => {
    assert.equal(
      sanitizeSpokenScript("Đặt laptop trên bề mặt cứng\nKê cao phía sau laptop"),
      "Đặt laptop trên bề mặt cứng. Kê cao phía sau laptop"
    );
    const runOn =
      "Đặt laptop trên bề mặt cứng bằng phẳng giúp tối ưu hóa luồng không khí qua khe tản nhiệt Sử dụng laptop trên bề mặt mềm như sofa làm tăng nguy cơ bịt kín khe thông khí.";
    assert.deepEqual(splitSpokenSentences(runOn), [
      "Đặt laptop trên bề mặt cứng bằng phẳng giúp tối ưu hóa luồng không khí qua khe tản nhiệt.",
      "Sử dụng laptop trên bề mặt mềm như sofa làm tăng nguy cơ bịt kín khe thông khí.",
    ]);
    // Names inside sentences stay: short sentences, binding words, acronyms.
    const names = "Hãy thử áp dụng Quy tắc 24 giờ trước khi mua bất cứ thứ gì bạn nghĩ là cần gấp ngay lúc này.";
    assert.deepEqual(splitSpokenSentences(names), [names]);
    const bound = "Ví dụ: áp dụng 1 bước nhỏ liên quan Cách giữ laptop không bị nóng khi làm việc ngay hôm nay nhé.";
    assert.deepEqual(splitSpokenSentences(bound), [bound]);
    const acronym = "Bạn có thể nhờ trợ lý viết lại email dài dòng rồi ChatGPT sẽ tóm tắt ý chính giúp bạn ngay.";
    assert.deepEqual(splitSpokenSentences(acronym), [acronym]);
  });

  it("REGRESSION: does not split multi-word names or preposition+Name run-ons", () => {
    const vietNam =
      "Nhiều bạn trẻ đang chọn đi du lịch bụi khắp các tỉnh thành ở Việt Nam để trải nghiệm văn hóa địa phương.";
    assert.deepEqual(splitSpokenSentences(vietNam), [vietNam]);
    const facebook =
      "Hãy chia sẻ mẹo này với bạn bè của mình và đăng bài lên trang cá nhân trên Facebook để mọi người cùng biết nhé.";
    assert.deepEqual(splitSpokenSentences(facebook), [facebook]);
  });

  it("REGRESSION job-free-1796649203215: a 60-char cue is split into ≤2-line cues of ≤26 chars", () => {
    const cue = {
      text: "giờ và xem xét lại. Hãy thử ngay và\nkiểm soát chi tiêu của bạn!",
      startSec: 11.25,
      endSec: 15.66,
    };
    const out = limitCueLines([cue], SUBTITLE_BURN_IN_LINE_CHARS, SUBTITLE_DEFAULT_MIN_CUE_SEC);
    assert.ok(out.length >= 2, JSON.stringify(out));
    for (const c of out) {
      const lines = c.text.split("\n");
      assert.ok(lines.length <= 2, c.text);
      for (const l of lines) assert.ok(l.length <= SUBTITLE_BURN_IN_LINE_CHARS, l);
      // split-off pieces of one phrase may dwell down to 0.75 × the cue minimum
      assert.ok(c.endSec - c.startSec >= SUBTITLE_DEFAULT_MIN_CUE_SEC * 0.75 - 1e-9, `${c.text} ${c.endSec - c.startSec}`);
    }
    assert.equal(out[0]!.startSec, 11.25);
    assert.equal(out[out.length - 1]!.endSec, 15.66);
    assert.equal(out.map((c) => c.text.replace(/\n/g, " ")).join(" "), cue.text.replace(/\n/g, " "));
    // Too short to split → stays one cue rather than flashing.
    assert.equal(limitCueLines([{ ...cue, startSec: 0, endSec: 2 }]).length, 1);
    // Short cues pass through.
    assert.deepEqual(limitCueLines([{ text: "Lưu lại nhé!", startSec: 0, endSec: 2 }]), [{ text: "Lưu lại nhé!", startSec: 0, endSec: 2 }]);
  });

  it("REGRESSION: short comma clauses pack into ≤2 lines instead of 3 burn-in lines", () => {
    const out = limitCueLines(
      [{ text: "Dùng laptop, ngủ đủ, sống khỏe", startSec: 0, endSec: 2.5 }],
      SUBTITLE_BURN_IN_LINE_CHARS,
      SUBTITLE_DEFAULT_MIN_CUE_SEC
    );
    assert.equal(out.length, 1);
    assert.ok(out[0]!.text.split("\n").length <= 2, out[0]!.text);
    assert.match(out[0]!.text.replace(/\n/g, " "), /Dùng laptop.*sống khỏe/);
  });

  it("splits into short caption chunks", () => {
    const chunks = splitIntoCaptionChunks(
      "Hook mở đầu gây chú ý. Hai mẹo cụ thể giúp bạn ngủ ngon hơn mỗi đêm. Follow để xem tiếp!",
      36
    );
    assert.ok(chunks.length >= 2);
    for (const c of chunks) assert.ok(c.length <= 80, c);
  });

  it("syncs cue timeline to voice duration with readable dwell", () => {
    const script =
      "Dừng cuộn nếu bạn mất ngủ. Thở 4-7-8 trước khi ngủ. Tắt đèn xanh. Follow để ngủ ngon!";
    const voiceSec = 18;
    const cues = buildVoiceSyncedSubtitles(script, voiceSec);
    assert.ok(cues.length >= 2);
    assert.equal(cues[0].startSec, 0);
    const last = cues[cues.length - 1];
    assert.ok(Math.abs(last.endSec - voiceSec) < 0.05, `end=${last.endSec}`);
    for (let i = 1; i < cues.length; i++) {
      assert.ok(cues[i].startSec >= cues[i - 1].endSec - 0.001);
    }
    for (const c of cues) {
      assert.ok(c.endSec > c.startSec);
      assert.ok(c.text.length > 0);
      assert.ok(c.text.split("\n").length <= 2);
      // VP-90: each cue should be readable (last may be slightly short after clamp)
      if (c !== last) {
        assert.ok(
          c.endSec - c.startSec + 0.05 >= SUBTITLE_DEFAULT_MIN_CUE_SEC * 0.85,
          `cue too short: ${c.endSec - c.startSec} text=${c.text}`
        );
      }
    }
  });

  it("enforceMinCueDwell merges flash cues", () => {
    const merged = enforceMinCueDwell(
      [
        { text: "một", startSec: 0, endSec: 0.4 },
        { text: "hai ba", startSec: 0.4, endSec: 0.9 },
        { text: "bốn năm sáu bảy", startSec: 0.9, endSec: 3.2 },
      ],
      1.4,
      36
    );
    assert.ok(merged.length <= 2);
    assert.ok(merged.every((c) => c.endSec - c.startSec >= 1.3 || merged.length === 1));
  });

  it("buildVoiceSyncedSubtitles ignores NaN cue bounds", () => {
    const script = "Một câu ngắn. Hai câu ngắn. Ba câu ngắn về thói quen tốt.";
    const cues = buildVoiceSyncedSubtitles(script, 12, {
      maxChars: Number.NaN,
      minCueSec: Number.NaN,
      maxCueSec: Number.NaN,
    });
    assert.ok(cues.length >= 1);
    for (const c of cues) {
      assert.ok(Number.isFinite(c.startSec) && Number.isFinite(c.endSec));
      assert.ok(c.endSec > c.startSec);
    }
  });

  it("splitIntoCaptionChunks rejects Infinity maxChars", () => {
    const chunks = splitIntoCaptionChunks(
      "Một hai ba bốn năm sáu bảy tám chín mười mười một mười hai.",
      Number.POSITIVE_INFINITY
    );
    assert.ok(chunks.length >= 1);
    assert.ok(chunks.every((c) => c.length > 0 && c.length < 200));
  });

  it("clampSubtitleCuesToMediaCap drops NaN/Infinity and clamps to cap", () => {
    const out = clampSubtitleCuesToMediaCap(
      [
        { text: "ok", startSec: 1, endSec: 3 },
        { text: "nan", startSec: Number.NaN, endSec: Number.POSITIVE_INFINITY },
        { text: "over", startSec: 10, endSec: 20 },
        { text: "tiny", startSec: 0, endSec: 0.01 },
      ],
      8
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].text, "ok");
    assert.equal(out[0].startSec, 1);
    assert.equal(out[0].endSec, 3);
    const empty = clampSubtitleCuesToMediaCap([{ text: "x", startSec: 0, endSec: 1 }], Number.NaN);
    assert.deepEqual(empty, []);
  });
});
