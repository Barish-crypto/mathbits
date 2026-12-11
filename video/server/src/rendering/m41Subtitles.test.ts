import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  M41_ASS_ALIGNMENT,
  M41_ASS_FONT_SIZE,
  M41_ASS_MARGIN_V,
  M41_ASS_PLAY_RES,
  sanitizeAssDialogueText,
  srtTimeToAss,
  srtToAssBottom,
} from "./m41Subtitles.js";

describe("M4.1.1 ASS subtitle burn-in regression", () => {
  it("keeps vertical PlayRes and bottom-safe style constants", () => {
    assert.equal(M41_ASS_PLAY_RES.x, 1080);
    assert.equal(M41_ASS_PLAY_RES.y, 1920);
    assert.ok(M41_ASS_FONT_SIZE >= 36, "FontSize must stay mobile-readable");
    assert.equal(M41_ASS_FONT_SIZE, 42);
    assert.equal(M41_ASS_MARGIN_V, 108);
    assert.equal(M41_ASS_ALIGNMENT, 2);
  });

  it("sanitizes commas so ASS Dialogue fields do not split", () => {
    assert.equal(sanitizeAssDialogueText("B, C, rồi D"), "B — C — rồi D");
    assert.ok(!sanitizeAssDialogueText("a,b").includes(","));
  });

  it("converts SRT centiseconds to ASS timestamp", () => {
    assert.equal(srtTimeToAss("00:00:24,256"), "00:00:24.25");
  });

  it("builds bottom-aligned ASS without literal backslash-comma escapes", () => {
    const srt = `1
00:00:00,000 --> 00:00:02,000
BFS và DFS khác nhau chỗ nào?

2
00:00:24,256 --> 00:00:28,901
B, C, rồi D, E. DFS thăm A, B
`;
    const ass = srtToAssBottom(srt);
    assert.match(ass, /PlayResX: 1080/);
    assert.match(ass, /PlayResY: 1920/);
    assert.match(ass, new RegExp(`Style: Default,Arial,${M41_ASS_FONT_SIZE},`));
    assert.match(ass, /,2,48,48,108,1/);
    assert.ok(!ass.includes("\\,"));
    assert.match(ass, /B — C — rồi D — E/);
    assert.match(ass, /Dialogue: 0,00:00:00\.00,00:00:02\.00,/);
  });
});
