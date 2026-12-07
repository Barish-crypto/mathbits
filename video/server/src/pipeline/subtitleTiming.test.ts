import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildVoiceSyncedSubtitles,
  clampSubtitleCuesToMediaCap,
  enforceMinCueDwell,
  sanitizeSpokenScript,
  splitIntoCaptionChunks,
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
