import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { planVoice, resolveVoiceId } from "./voicePlanner.js";
import { expandPronunciation, insertPacingPauses, prepareTtsText } from "./pronunciation.js";
import {
  proportionalWordTimestamps,
  phrasesFromWords,
  parseVttPhrases,
  tokenizeWords,
} from "./wordTimestamps.js";
import { buildAdvancedVoiceMusicMix, burnInSubtitleStyleAudioSafe } from "./audioMixEngine.js";
import { renderMoodMusic } from "./musicLibrary.js";
import { subtitleSyncDriftSec, AUDIO_SCORE_PASS } from "./audioScore.js";
import { formatEdgeRate, splitTextForEdgeTts } from "../providers/adapters/edgeTtsAdapter.js";
import { TTS_TEXT_MAX_CHARS } from "./pronunciation.js";

describe("voicePlanner", () => {
  it("selects Vietnamese male voice for tech content", () => {
    const p = planVoice({
      topic: "WebAssembly vs JavaScript",
      script: "WASM helps when CPU bound loops hurt.",
      language: "vi",
      category: "tech_explainer",
    });
    assert.equal(p.persona, "clear_male");
    assert.match(p.voiceId, /NamMinh|Guy/i);
    assert.ok(p.ttsText.length > 0);
    assert.ok(p.providerPreference.includes("edge_tts"));
  });

  it("selects warm female for educational facts", () => {
    const p = planVoice({
      topic: "sleep science facts",
      script: "Five facts about sleep cycles.",
      language: "en",
      category: "educational_facts",
    });
    assert.equal(p.mood, "curious_learn");
    assert.equal(resolveVoiceId(p.persona, "en"), process.env.EDGE_TTS_VOICE_EN || "en-US-JennyNeural");
  });
});

describe("pronunciation", () => {
  it("expands VN tech abbreviations", () => {
    const s = expandPronunciation("Dùng API và AI trong TTS", "vi");
    assert.match(s, /ây pi ai/i);
    assert.match(s, /ây ai/i);
  });

  it("inserts pacing pauses", () => {
    const s = insertPacingPauses("Hello world. Next idea.", "en");
    assert.match(s, /…/);
  });

  it("prepareTtsText keeps diacritics", () => {
    const s = prepareTtsText("Đây là tiếng Việt có dấu.", "vi");
    assert.match(s, /Việt/);
    assert.match(s, /đây|Đây/i);
  });

  it("prepareTtsText allows long scripts beyond legacy 1400 cap", () => {
    const long = "Mẹo nhỏ mỗi ngày. ".repeat(120);
    const s = prepareTtsText(long, "vi");
    assert.ok(s.length > 1400, `len=${s.length}`);
    assert.ok(s.length <= TTS_TEXT_MAX_CHARS);
  });
});

describe("edgeTts chunking", () => {
  it("formatEdgeRate keeps negative rates as single token", () => {
    assert.equal(formatEdgeRate(-4), "-4%");
    assert.equal(formatEdgeRate(0), "+0%");
  });

  it("splitTextForEdgeTts chunks long copy without hard truncate", () => {
    const long = Array.from({ length: 40 }, (_, i) => `Câu số ${i + 1} về thói quen tốt mỗi sáng.`).join(
      " "
    );
    assert.ok(long.length > 1400);
    const chunks = splitTextForEdgeTts(long, 1200);
    assert.ok(chunks.length >= 2);
    const rejoined = chunks.join(" ");
    assert.ok(rejoined.length >= long.length - chunks.length);
    for (const c of chunks) assert.ok(c.length <= 1200);
  });
});

describe("TTS provider duration integrity helpers", () => {
  it("voicePlanner prefers sapi before freellm when text > 500 chars", () => {
    const long = "Mẹo nhỏ mỗi ngày để ngủ ngon hơn. ".repeat(40);
    const p = planVoice({
      topic: "ngủ ngon",
      script: long,
      language: "vi",
      category: "educational_facts",
    });
    assert.ok(p.ttsText.length > 500);
    assert.deepEqual(p.providerPreference.slice(0, 3), ["edge_tts", "sapi_tts", "freellmapi"]);
  });

  it("freeLlmSpeechFits rejects oversize scripts", async () => {
    const { freeLlmSpeechFits, FREELLM_TTS_MAX_CHARS } = await import(
      "../providers/adapters/freeLlmApiAdapter.js"
    );
    assert.equal(freeLlmSpeechFits("ok short"), true);
    assert.equal(freeLlmSpeechFits("x".repeat(FREELLM_TTS_MAX_CHARS + 1)), false);
  });

  it("splitTextForSapi chunks past legacy 1500 cap", async () => {
    const { splitTextForSapi } = await import("../providers/adapters/sapiTtsAdapter.js");
    const long = "Next tip for better sleep tonight. ".repeat(80);
    assert.ok(long.length > 1500);
    const chunks = splitTextForSapi(long, 1200);
    assert.ok(chunks.length >= 2);
    for (const c of chunks) assert.ok(c.length <= 1200);
  });
});

describe("wordTimestamps", () => {
  it("tokenizes Vietnamese words with diacritics", () => {
    const w = tokenizeWords("Xin chào các bạn");
    assert.deepEqual(w, ["Xin", "chào", "các", "bạn"]);
  });

  it("builds proportional word + phrase timeline", () => {
    const words = proportionalWordTimestamps("one two three four", 4);
    assert.equal(words.length, 4);
    assert.ok(Math.abs(words[words.length - 1].endSec - 4) < 0.05);
    const phrases = phrasesFromWords(words, 10);
    assert.ok(phrases.length >= 1);
  });

  it("parses VTT cues", () => {
    const vtt = `WEBVTT

00:00:00.000 --> 00:00:01.200
Xin chào

00:00:01.200 --> 00:00:02.500
bạn nhé
`;
    const cues = parseVttPhrases(vtt);
    assert.equal(cues.length, 2);
    assert.equal(cues[0].text, "Xin chào");
    assert.ok(subtitleSyncDriftSec(cues, 2.5) < 0.01);
  });
});

describe("audioMixEngine", () => {
  it("builds duck + loudnorm + limiter chain", () => {
    const { filterComplex, report } = buildAdvancedVoiceMusicMix({
      musicVolume: 0.07,
      voiceDurationSec: 18,
    });
    assert.match(filterComplex, /sidechaincompress/);
    assert.match(filterComplex, /threshold=0\.022/);
    assert.match(filterComplex, /ratio=14/);
    assert.match(filterComplex, /loudnorm=I=-14/);
    assert.match(filterComplex, /alimiter/);
    assert.match(filterComplex, /afade/);
    assert.equal(report.ducked, true);
    assert.equal(report.loudnormApplied, true);
  });

  it("exposes safe subtitle margins", () => {
    const s = burnInSubtitleStyleAudioSafe();
    assert.match(s, /MarginV=42/);
    assert.match(s, /MarginL=48/);
  });
});

describe("edge rate helper", () => {
  it("formats rate percent for edge-tts", () => {
    assert.equal(formatEdgeRate(0), "+0%");
    assert.equal(formatEdgeRate(8), "+8%");
    assert.equal(formatEdgeRate(-4), "-4%");
  });

  it("CLI rate must use equals form so negative rates are not parsed as flags", () => {
    // Mirrors edgeTtsAdapter spawn argv: `--rate=${formatEdgeRate(n)}`
    for (const n of [0, 8, -2, -4, -50, 50]) {
      const flag = `--rate=${formatEdgeRate(n)}`;
      assert.match(flag, /^--rate=[+-]?\d+%$/);
    }
    assert.equal(`--rate=${formatEdgeRate(-4)}`, "--rate=-4%");
    // Separate `--rate` + `-4%` argv is rejected by argparse (treated as a flag).
    assert.ok(formatEdgeRate(-4).startsWith("-"));
  });
});

describe("musicLibrary", () => {
  it("renders mood bed with attribution", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-music-"));
    const out = path.join(tmp, "bed.mp3");
    const r = await renderMoodMusic(out, "tech_focus", 4);
    assert.equal(r.provider, "ffmpeg_local");
    assert.ok(fs.existsSync(r.localPath));
    assert.ok(fs.statSync(r.localPath).size > 200);
    assert.equal(r.attribution.commercialUse, true);
    assert.match(r.attribution.license, /project-owned/i);
  });
});

describe("audioScore constants", () => {
  it("exposes pass threshold", () => {
    assert.ok(AUDIO_SCORE_PASS >= 50);
  });
});
