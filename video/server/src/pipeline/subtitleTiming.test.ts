import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildVoiceSyncedSubtitles,
  sanitizeSpokenScript,
  splitIntoCaptionChunks,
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
      28
    );
    assert.ok(chunks.length >= 3);
    for (const c of chunks) assert.ok(c.length <= 40, c);
  });

  it("syncs cue timeline to voice duration", () => {
    const script =
      "Dừng cuộn nếu bạn mất ngủ. Thở 4-7-8 trước khi ngủ. Tắt đèn xanh. Follow để ngủ ngon!";
    const voiceSec = 18;
    const cues = buildVoiceSyncedSubtitles(script, voiceSec, { maxChars: 28 });
    assert.ok(cues.length >= 3);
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
    }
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
});
