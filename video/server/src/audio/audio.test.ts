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
import {
  clampMusicDurationSec,
  clampSfxDurationSec,
  musicLeadVolume,
  renderMoodMusic,
  resolveFreeAudioMode,
  resolveTrendEpicMusic,
} from "./musicLibrary.js";
import { subtitleSyncDriftSec, AUDIO_SCORE_PASS, runAudioGates } from "./audioScore.js";
import { AudioIntelligenceEngine } from "./audioEngine.js";
import {
  formatEdgeRate,
  splitTextForEdgeTts,
  isEdgeIpBlockError,
  isTransientEdgeError,
  cooldownMsForEdgeError,
  isEdgeTtsCircuitOpen,
  tripEdgeTtsCircuit,
  resetEdgeTtsCircuit,
  resolvePythonCommand,
  piperVoicePath,
  piperLengthScale,
  piperProsody,
} from "../providers/adapters/edgeTtsAdapter.js";
import { TTS_TEXT_MAX_CHARS } from "./pronunciation.js";
import { ensureSpokenWordBudget } from "../pipeline/durationIntegrity.js";
import { FREELLM_TTS_MAX_CHARS } from "../providers/adapters/freeLlmApiAdapter.js";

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

  it("expands Vietnamese STEM symbols and arrows for natural TTS speech", () => {
    const s = expandPronunciation("SHA-256 đạt O(1) => tách H2O và CO2 -> O(n log n) và dp[i][w] từ O(2^N) xuống O(N·W)", "vi");
    assert.match(s, /ét hát ây hai năm sáu/i);
    assert.match(s, /ô một/i);
    assert.match(s, /dẫn tới/i);
    assert.match(s, /hát hai ô/i);
    assert.match(s, /xê ô hai/i);
    assert.match(s, /ô nờ lốc nờ/i);
    assert.match(s, /đê pê i vê kép/i);
    assert.match(s, /ô hai mũ nờ/i);
    assert.match(s, /ô nờ nhân vê kép/i);
    assert.ok(!s.includes("=>") && !s.includes("->"), `ASCII arrows should be spoken words, got: ${s}`);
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

  it("prepareTtsText rejects NaN maxChars", () => {
    const long = "Mẹo nhỏ mỗi ngày. ".repeat(120);
    const s = prepareTtsText(long, "vi", { maxChars: Number.NaN });
    assert.ok(s.length > 0);
    assert.ok(s.length <= TTS_TEXT_MAX_CHARS);
  });
});

describe("edgeTts chunking", () => {
  it("formatEdgeRate keeps negative rates as single token", () => {
    assert.equal(formatEdgeRate(-4), "-4%");
    assert.equal(formatEdgeRate(0), "+0%");
    assert.equal(formatEdgeRate(Number.NaN), "+0%");
  });

  it("splitTextForEdgeTts rejects NaN/too-small maxChars", () => {
    const sample = "Một câu ngắn thôi.";
    assert.deepEqual(splitTextForEdgeTts(sample, Number.NaN), [sample]);
    assert.deepEqual(splitTextForEdgeTts(sample, 0), [sample]);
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
    assert.ok(p.ttsText.length > FREELLM_TTS_MAX_CHARS);
    assert.deepEqual(p.providerPreference.slice(0, 3), ["edge_tts", "sapi_tts", "freellmapi"]);
  });

  it("60–90s spoken budget stays under TTS soft cap and prefers SAPI over FreeLLM", () => {
    for (const target of [60, 90] as const) {
      const spoken = ensureSpokenWordBudget("Hook ngắn về ngủ ngon.", target, {
        language: "vi",
        topic: "ngủ ngon",
      });
      const p = planVoice({
        topic: "ngủ ngon",
        script: spoken,
        language: "vi",
        category: "educational_facts",
      });
      // Soft FreeLLM TTS cap (~500) is exceeded for 60–90s; SAPI stays before FreeLLM.
      assert.ok(p.ttsText.length > FREELLM_TTS_MAX_CHARS, `len@${target}=${p.ttsText.length}`);
      assert.ok(p.ttsText.length <= TTS_TEXT_MAX_CHARS, `cap@${target}=${p.ttsText.length}`);
      assert.deepEqual(p.providerPreference.slice(0, 3), ["edge_tts", "sapi_tts", "freellmapi"]);
      const edgeChunks = splitTextForEdgeTts(p.ttsText, 1200);
      assert.ok(edgeChunks.length >= 1, `edge chunks@${target}`);
      // ~2.55 w/s budget: 60–90s often fits one edge chunk; multi-chunk when >1200.
      if (p.ttsText.length > 1200) {
        assert.ok(edgeChunks.length >= 2, `multi-chunk@${target} len=${p.ttsText.length}`);
      }
      for (const c of edgeChunks) assert.ok(c.length <= 1200);
    }
  });

  it("freeLlmSpeechFits rejects oversize scripts", async () => {
    const { freeLlmSpeechFits } = await import("../providers/adapters/freeLlmApiAdapter.js");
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

  it("splitTextForSapi rejects NaN/too-small maxChars", async () => {
    const { splitTextForSapi } = await import("../providers/adapters/sapiTtsAdapter.js");
    const sample = "One short tip.";
    assert.deepEqual(splitTextForSapi(sample, Number.NaN), [sample]);
    assert.deepEqual(splitTextForSapi(sample, 0), [sample]);
  });
});

describe("edge-tts 1006/IP hardening", () => {
  it("classifies IP block vs plain 1006 and sets cooldown", () => {
    const ip = new Error("blocking of your IP address — try again later");
    const ws = new Error("ConnectionClosedBeforeAudio close code 1006");
    assert.equal(isEdgeIpBlockError(ip), true);
    assert.equal(isTransientEdgeError(ip), true);
    assert.equal(isEdgeIpBlockError(ws), false);
    assert.equal(isTransientEdgeError(ws), true);
    assert.equal(cooldownMsForEdgeError(ip), 120_000);
    assert.equal(cooldownMsForEdgeError(ws), 15_000);
    assert.equal(cooldownMsForEdgeError(new Error("weird boom")), 60_000);
  });

  it("process-local circuit opens on IP trip and resets", () => {
    resetEdgeTtsCircuit();
    assert.equal(isEdgeTtsCircuitOpen(), false);
    tripEdgeTtsCircuit(5_000);
    assert.equal(isEdgeTtsCircuitOpen(), true);
    resetEdgeTtsCircuit();
    assert.equal(isEdgeTtsCircuitOpen(), false);
  });

  it("tripEdgeTtsCircuit rejects non-finite ms (no Invalid Date openUntil)", async () => {
    const { getEdgeTtsCircuitSnapshot } = await import("../providers/adapters/edgeTtsAdapter.js");
    resetEdgeTtsCircuit();
    tripEdgeTtsCircuit(Number.POSITIVE_INFINITY);
    const snap = getEdgeTtsCircuitSnapshot();
    assert.equal(snap.open, true);
    assert.ok(snap.openUntil);
    assert.ok(Number.isFinite(Date.parse(snap.openUntil!)));
    resetEdgeTtsCircuit();
    tripEdgeTtsCircuit(Number.NaN);
    assert.equal(isEdgeTtsCircuitOpen(), true); // falls back to EDGE_IP_CIRCUIT_MS
    resetEdgeTtsCircuit();
  });

  it("circuit snapshot reports reason + remaining while open", async () => {
    const { getEdgeTtsCircuitSnapshot, EDGE_TRANSIENT_CIRCUIT_MS } = await import(
      "../providers/adapters/edgeTtsAdapter.js"
    );
    resetEdgeTtsCircuit();
    const closed = getEdgeTtsCircuitSnapshot();
    assert.equal(closed.open, false);
    assert.equal(closed.reason, null);
    tripEdgeTtsCircuit(EDGE_TRANSIENT_CIRCUIT_MS, Date.now(), "transient_exhausted");
    const snap = getEdgeTtsCircuitSnapshot();
    assert.equal(snap.open, true);
    assert.equal(snap.reason, "transient_exhausted");
    assert.ok((snap.remainingMs || 0) > 0);
    assert.ok(snap.openUntil);
    resetEdgeTtsCircuit();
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

  it("proportionalWordTimestamps rejects non-finite duration", () => {
    assert.deepEqual(proportionalWordTimestamps("one two", Number.NaN), []);
    assert.deepEqual(proportionalWordTimestamps("one two", Number.POSITIVE_INFINITY), []);
    const phrases = phrasesFromWords(proportionalWordTimestamps("one two three", 3), Number.NaN);
    assert.ok(phrases.length >= 1); // NaN maxChars → fallback 28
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
    const nanMix = buildAdvancedVoiceMusicMix({
      musicVolume: Number.NaN,
      targetLufs: Number.NaN,
      fadeInSec: Number.NaN,
      fadeOutSec: Number.NaN,
      voiceDurationSec: Number.NaN,
    });
    assert.match(nanMix.filterComplex, /volume=0\.070/);
    assert.match(nanMix.filterComplex, /loudnorm=I=-14/);
    assert.equal(Number.isFinite(nanMix.report.fadeInSec), true);
    const style = burnInSubtitleStyleAudioSafe({ fontSize: Number.NaN, marginV: Number.NaN });
    assert.match(style, /FontSize=12/);
    assert.match(style, /MarginV=42/);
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
  it("clampMusicDurationSec rejects NaN", () => {
    assert.equal(clampMusicDurationSec(12), 12);
    assert.equal(clampMusicDurationSec(Number.NaN), 15);
    assert.equal(clampMusicDurationSec(0), 15);
    assert.equal(clampMusicDurationSec(-3, 8), 8);
    assert.equal(clampMusicDurationSec(Number.NaN, Number.POSITIVE_INFINITY), 15);
  });

  it("clampSfxDurationSec rejects NaN/Infinity", () => {
    assert.equal(clampSfxDurationSec(0.5), 0.5);
    assert.equal(clampSfxDurationSec(Number.NaN), 0.35);
    assert.equal(clampSfxDurationSec(Number.POSITIVE_INFINITY), 0.35);
    assert.equal(clampSfxDurationSec(0), 0.35);
    assert.equal(clampSfxDurationSec(5), 1.2);
    assert.equal(clampSfxDurationSec(0.01), 0.12);
    assert.equal(clampSfxDurationSec(Number.NaN, Number.POSITIVE_INFINITY), 0.35);
  });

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

  it("defaults free audio mode to music_only", () => {
    assert.equal(resolveFreeAudioMode(undefined), "music_only");
    assert.equal(resolveFreeAudioMode("voice"), "voice");
    assert.equal(resolveFreeAudioMode("tts"), "voice");
    assert.equal(musicLeadVolume("epic_trend"), 0.92);
  });

  it("renders epic_trend bed loud enough for music-only lead", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-epic-"));
    const out = path.join(tmp, "epic.mp3");
    const emptyMusic = path.join(tmp, "empty-music");
    fs.mkdirSync(emptyMusic, { recursive: true });
    const prevEpidemic = process.env.EPIDEMIC_MUSIC;
    const prevMusicDir = process.env.FREE_MUSIC_DIR;
    process.env.EPIDEMIC_MUSIC = "0";
    process.env.FREE_MUSIC_DIR = emptyMusic;
    try {
      const r = await resolveTrendEpicMusic(out, 5);
      assert.ok(fs.existsSync(r.localPath));
      // Multi-layer epic filter_complex (~40KB+/5s) — quiet sine fallback was ~8–12KB and wrong path.
      assert.ok(fs.statSync(r.localPath).size > 20_000, `epic bed too small: ${fs.statSync(r.localPath).size}`);
      assert.equal(r.mood, "epic_trend");
      assert.equal(r.provider, "ffmpeg_local");
    } finally {
      if (prevEpidemic === undefined) delete process.env.EPIDEMIC_MUSIC;
      else process.env.EPIDEMIC_MUSIC = prevEpidemic;
      if (prevMusicDir === undefined) delete process.env.FREE_MUSIC_DIR;
      else process.env.FREE_MUSIC_DIR = prevMusicDir;
    }
  });

  it("prefers Epidemic Sound when MCP key is configured and local library is empty", async () => {
    const { isEpidemicConfigured } = await import("./epidemicMcp.js");
    if (!isEpidemicConfigured()) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-epidemic-"));
    const out = path.join(tmp, "epic.mp3");
    const emptyMusic = path.join(tmp, "empty-music");
    fs.mkdirSync(emptyMusic, { recursive: true });
    const prevMusicDir = process.env.FREE_MUSIC_DIR;
    const prevEpidemic = process.env.EPIDEMIC_MUSIC;
    process.env.FREE_MUSIC_DIR = emptyMusic;
    process.env.EPIDEMIC_MUSIC = "1";
    try {
      const r = await resolveTrendEpicMusic(out, 5);
      assert.equal(r.provider, "epidemic_sound");
      assert.equal(r.mood, "epic_trend");
      assert.ok(fs.existsSync(r.localPath));
      assert.ok(fs.statSync(r.localPath).size > 5_000);
      assert.equal(r.attribution.provider, "epidemic_sound");
    } finally {
      if (prevMusicDir === undefined) delete process.env.FREE_MUSIC_DIR;
      else process.env.FREE_MUSIC_DIR = prevMusicDir;
      if (prevEpidemic === undefined) delete process.env.EPIDEMIC_MUSIC;
      else process.env.EPIDEMIC_MUSIC = prevEpidemic;
    }
  });

  it("prefers local Pixabay epic beds over lavfi when present", async () => {
    const musicRoot = path.resolve(process.cwd(), "data", "music");
    const pixabay = fs
      .readdirSync(musicRoot)
      .filter((f) => /^pixabay_epic_.*\.mp3$/i.test(f));
    if (!pixabay.length) return;
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-pixabay-"));
    const out = path.join(tmp, "bed.mp3");
    const prevEpidemic = process.env.EPIDEMIC_MUSIC;
    const prevMusicDir = process.env.FREE_MUSIC_DIR;
    process.env.EPIDEMIC_MUSIC = "0";
    process.env.FREE_MUSIC_DIR = musicRoot;
    try {
      const { pickLocalTrendMusic, attributionForLocalMusic } = await import("./musicLibrary.js");
      const picked = pickLocalTrendMusic(musicRoot);
      assert.ok(picked);
      assert.match(path.basename(picked!), /pixabay/i);
      const attr = attributionForLocalMusic(picked!);
      assert.equal(attr.provider, "pixabay");
      assert.equal(attr.commercialUse, true);
      const r = await resolveTrendEpicMusic(out, 6);
      assert.equal(r.provider, "pixabay");
      assert.ok(fs.existsSync(r.localPath));
      assert.ok(fs.statSync(r.localPath).size > 8_000);
    } finally {
      if (prevEpidemic === undefined) delete process.env.EPIDEMIC_MUSIC;
      else process.env.EPIDEMIC_MUSIC = prevEpidemic;
      if (prevMusicDir === undefined) delete process.env.FREE_MUSIC_DIR;
      else process.env.FREE_MUSIC_DIR = prevMusicDir;
    }
  });

  it("renderMoodMusic epic_trend uses filter_complex bed (not quiet sine)", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-epic-fc-"));
    const out = path.join(tmp, "epic_fc.mp3");
    const r = await renderMoodMusic(out, "epic_trend", 4);
    assert.equal(r.mood, "epic_trend");
    assert.ok(fs.statSync(r.localPath).size > 16_000);
  });

  it("copyOrLoopMusicToDuration with start offset terminates (no -ss + -stream_loop -1 hang)", async () => {
    const { copyOrLoopMusicToDuration, listLocalMusicFiles } = await import("./musicLibrary.js");
    const src = listLocalMusicFiles(path.resolve(process.cwd(), "data/music/incompetech"))[0];
    assert.ok(src, "expected a bundled incompetech track");
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m811-offset-"));
    const out = path.join(tmp, "offset_bed.mp3");
    const run = copyOrLoopMusicToDuration(src, out, 10, 24);
    // Hard bound: the regression was an ffmpeg process that never exited.
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("copyOrLoopMusicToDuration did not finish in 90s")), 90_000).unref()
    );
    const r = await Promise.race([run, timeout]);
    assert.equal(r.durationSec, 10);
    assert.ok(fs.statSync(r.localPath).size > 10_000);
  });
});

describe("music_only audio engine", () => {
  it("resolveAll music_only skips voice and passes music gates", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-mo-"));
    const engine = new AudioIntelligenceEngine({ dbPath: path.join(tmp, "q.db") });
    const report = await engine.resolveAll({
      jobId: "job-music-only",
      topic: "Binary Search",
      script: "Binary Search chia doi mang da sort.",
      language: "vi",
      workDir: tmp,
      videoDurationSec: 8,
      audioMode: "music_only",
    });
    assert.equal(report.voice, undefined);
    assert.ok(report.music?.localPath);
    assert.ok(fs.existsSync(report.music!.localPath));
    assert.equal(report.music!.mood, "epic_trend");
    assert.ok(report.audioPassed, report.failReasons.join(","));
    const mix = AudioIntelligenceEngine.mixFilterFor(report);
    assert.equal(mix.duckUnderVoice, false);
    assert.ok(mix.musicVolume >= 0.8);
  });

  it("runAudioGates musicOnly does not require voice", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-gate-"));
    const bed = path.join(tmp, "bed.mp3");
    await renderMoodMusic(bed, "epic_trend", 4);
    const r = await runAudioGates({
      musicPath: bed,
      mixedPath: bed,
      musicDurationSec: 4,
      videoDurationSec: 4,
      musicOnly: true,
    });
    assert.ok(r.gates.some((g) => g.checkId === "music_present" && g.passed));
    assert.ok(!r.failReasons.includes("missing_voice"));
    assert.ok(r.audioPassed);
  });
  it("pickLocalTrendMusic rotates away from recently used tracks", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-rot-"));
    const a = path.join(tmp, "pixabay_epic_alpha.mp3");
    const b = path.join(tmp, "pixabay_epic_beta.mp3");
    const c = path.join(tmp, "pixabay_epic_gamma.mp3");
    fs.writeFileSync(a, "aaa");
    fs.writeFileSync(b, "bbb");
    fs.writeFileSync(c, "ccc");

    const { pickLocalTrendMusic } = await import("./musicLibrary.js");
    const first = pickLocalTrendMusic(tmp);
    assert.equal(first, a);

    const second = pickLocalTrendMusic(tmp, { excludeTracks: [path.basename(first!)] });
    assert.equal(second, b);

    const third = pickLocalTrendMusic(tmp, {
      excludeTracks: [path.basename(second!), path.basename(first!)],
    });
    assert.equal(third, c);

    // After all 3 are used, must pick least-recently-used (first = a), never repeating third (c)
    const fourth = pickLocalTrendMusic(tmp, {
      excludeTracks: [path.basename(third!), path.basename(second!), path.basename(first!)],
    });
    assert.equal(fourth, a);
    assert.notEqual(fourth, third);
  });

  it("pickLocalTrendMusic rotates by attribution title (e.g. Adventure Epic -> Dramatic Action) and deduplicates track IDs", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-title-rot-"));
    const pixDir = path.join(tmp, "pixabay");
    fs.mkdirSync(pixDir, { recursive: true });
    fs.writeFileSync(
      path.join(pixDir, "ATTRIBUTION.json"),
      JSON.stringify({
        license: "Pixabay Content License",
        tracks: [
          { id: "645072", file: "pixabay_atlasaudio_adventure_epic_645072.mp3", rootAlias: "pixabay_epic_adventure_645072.mp3", title: "Adventure Epic", author: "AtlasAudio" },
          { id: "645581", file: "pixabay_atlasaudio_dramatic_action_645581.mp3", rootAlias: "pixabay_epic_dramatic_645581.mp3", title: "Dramatic Action", author: "AtlasAudio" },
          { id: "110409", file: "pixabay_universehero_distant_110409.mp3", rootAlias: "pixabay_epic_distant_110409.mp3", title: "Distant", author: "UniverseHero" },
        ],
      }),
      "utf8"
    );
    // Write both canonical + root alias duplicates just like real data/music
    fs.writeFileSync(path.join(pixDir, "pixabay_atlasaudio_adventure_epic_645072.mp3"), "aaaa");
    fs.writeFileSync(path.join(tmp, "pixabay_epic_adventure_645072.mp3"), "aaaa");
    fs.writeFileSync(path.join(pixDir, "pixabay_atlasaudio_dramatic_action_645581.mp3"), "bbbb");
    fs.writeFileSync(path.join(tmp, "pixabay_epic_dramatic_645581.mp3"), "bbbb");
    fs.writeFileSync(path.join(pixDir, "pixabay_universehero_distant_110409.mp3"), "cccc");

    const { listLocalMusicFiles, pickLocalTrendMusic, attributionForLocalMusic } = await import("./musicLibrary.js");
    const deduped = listLocalMusicFiles(tmp);
    assert.equal(deduped.length, 3, "Duplicate rootAlias + pixabay copies of same track ID must collapse to 3 unique tracks");

    const pick1 = pickLocalTrendMusic(tmp);
    const title1 = attributionForLocalMusic(pick1!).title ?? "";
    const pick2 = pickLocalTrendMusic(tmp, { excludeTracks: [title1] });
    const title2 = attributionForLocalMusic(pick2!).title ?? "";
    const pick3 = pickLocalTrendMusic(tmp, { excludeTracks: [title2, title1] });
    const title3 = attributionForLocalMusic(pick3!).title ?? "";

    assert.equal(new Set([title1, title2, title3]).size, 3, `Expected 3 distinct rotated titles, got: ${title1}, ${title2}, ${title3}`);
  });

  it("attributionForLocalMusic & pickLocalTrendMusic rotate across pixabay and incompetech catalogs", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m14-multi-cat-"));
    const pixDir = path.join(tmp, "pixabay");
    const incDir = path.join(tmp, "incompetech");
    fs.mkdirSync(pixDir, { recursive: true });
    fs.mkdirSync(incDir, { recursive: true });
    fs.writeFileSync(
      path.join(pixDir, "ATTRIBUTION.json"),
      JSON.stringify({
        license: "Pixabay Content License",
        tracks: [{ id: "110409", file: "pixabay_universehero_distant_110409.mp3", title: "Distant", author: "UNIVERSEHERO" }],
      }),
      "utf8"
    );
    fs.writeFileSync(
      path.join(incDir, "ATTRIBUTION.json"),
      JSON.stringify({
        provider: "incompetech",
        license: "Creative Commons Attribution 4.0 International (CC BY 4.0)",
        licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
        tracks: [
          { id: "inc_1", file: "incompetech_epic_volatile_reaction.mp3", title: "Volatile Reaction", author: "Kevin MacLeod (incompetech.com)" },
          { id: "inc_2", file: "incompetech_epic_clash_defiant.mp3", title: "Clash Defiant", author: "Kevin MacLeod (incompetech.com)" },
        ],
      }),
      "utf8"
    );
    fs.writeFileSync(path.join(pixDir, "pixabay_universehero_distant_110409.mp3"), "aaaa");
    fs.writeFileSync(path.join(incDir, "incompetech_epic_volatile_reaction.mp3"), "bbbb");
    fs.writeFileSync(path.join(incDir, "incompetech_epic_clash_defiant.mp3"), "cccc");
    fs.writeFileSync(path.join(tmp, "epic_trend_mathbits.mp3"), "dddd");

    const { pickLocalTrendMusic, attributionForLocalMusic } = await import("./musicLibrary.js");
    const p1 = pickLocalTrendMusic(tmp)!;
    const a1 = attributionForLocalMusic(p1);
    assert.equal(a1.provider, "pixabay");
    assert.equal(a1.title, "Distant");

    const p2 = pickLocalTrendMusic(tmp, { excludeTracks: [a1.title!] })!;
    const a2 = attributionForLocalMusic(p2);
    assert.equal(a2.provider, "incompetech");
    assert.equal(a2.commercialUse, true);
    assert.equal(a2.title, "Clash Defiant");

    const p3 = pickLocalTrendMusic(tmp, { excludeTracks: [a2.title!, a1.title!] })!;
    const a3 = attributionForLocalMusic(p3);
    assert.equal(a3.provider, "incompetech");
    assert.equal(a3.commercialUse, true);
    assert.equal(a3.title, "Volatile Reaction");
  });

  it("pickLocalTrendMusic covers all 13 real epic tracks (3 Pixabay + 10 Incompetech) with zero repeats before touching lavfi fallback", async () => {
    const musicRoot = path.resolve(process.cwd(), "data", "music");
    const { pickLocalTrendMusic, attributionForLocalMusic } = await import("./musicLibrary.js");

    const avoid: string[] = [];
    const pickedPaths: string[] = [];
    const pickedProviders: string[] = [];

    for (let i = 0; i < 13; i++) {
      const picked = pickLocalTrendMusic(musicRoot, { excludeTracks: avoid });
      assert.ok(picked, `Expected track on pick #${i + 1}`);
      const base = path.basename(picked!).toLowerCase();
      assert.notEqual(
        base,
        "epic_trend_mathbits.mp3",
        `Pick #${i + 1} fell back to lavfi track before exhausting all 13 real epic tracks`
      );
      const attr = attributionForLocalMusic(picked!);
      assert.ok(
        attr.provider === "pixabay" || attr.provider === "incompetech",
        `Pick #${i + 1} expected pixabay or incompetech, got ${attr.provider} (${base})`
      );
      assert.equal(attr.commercialUse, true);

      pickedPaths.push(picked!);
      pickedProviders.push(attr.provider);
      // Record newest-first history using attribution title (matching production callers)
      avoid.unshift(attr.title || path.basename(picked!));
    }

    assert.equal(
      new Set(pickedPaths).size,
      13,
      `Expected 13 unique real epic tracks, got ${new Set(pickedPaths).size}`
    );
    const pixabayCount = pickedProviders.filter((p) => p === "pixabay").length;
    const incompetechCount = pickedProviders.filter((p) => p === "incompetech").length;
    assert.equal(pixabayCount, 3, `Expected 3 Pixabay tracks, got ${pixabayCount}`);
    assert.equal(incompetechCount, 10, `Expected 10 Incompetech tracks, got ${incompetechCount}`);
  });
});

describe("audioScore constants", () => {
  it("exposes pass threshold", () => {
    assert.ok(AUDIO_SCORE_PASS >= 50);
  });
});

describe("python command + piper fallback (Muse VM lane 6)", () => {
  it("honors EDGE_TTS_PYTHON override, else platform default", () => {
    const prev = process.env.EDGE_TTS_PYTHON;
    try {
      process.env.EDGE_TTS_PYTHON = "/opt/venv/bin/python";
      assert.equal(resolvePythonCommand(), "/opt/venv/bin/python");
      delete process.env.EDGE_TTS_PYTHON;
      delete process.env.PYTHON_BIN;
      assert.equal(
        resolvePythonCommand(),
        process.platform === "win32" ? "python" : "python3"
      );
    } finally {
      if (prev === undefined) delete process.env.EDGE_TTS_PYTHON;
      else process.env.EDGE_TTS_PYTHON = prev;
    }
  });

  it("piperLengthScale maps rate percent inversely and clamps", () => {
    assert.equal(piperLengthScale("+0%"), 1);
    assert.equal(piperLengthScale("+25%"), 0.8);
    assert.equal(piperLengthScale("-20%"), 1.25);
    assert.equal(piperLengthScale("+500%"), piperLengthScale("+50%"));
    assert.equal(piperLengthScale("junk"), 1);
  });

  it("piperProsody: hook punchy, payoff slower+loud, silence tight", () => {
    const hook = piperProsody(0, 4, "+0%");
    const body = piperProsody(1, 4, "+0%");
    const payoff = piperProsody(3, 4, "+0%");
    assert.ok(hook.lengthScale < body.lengthScale);
    assert.ok(payoff.lengthScale > 1);
    assert.ok(payoff.volume > hook.volume && hook.volume > body.volume);
    assert.equal(payoff.sentenceSilence, 0.12);
    assert.equal(piperProsody(0, 1, "+0%").volume, 1);
  });

  it("piperVoicePath only when model file exists", () => {
    const prev = process.env.PIPER_VOICE_PATH;
    try {
      process.env.PIPER_VOICE_PATH = "/nonexistent/voice.onnx";
      assert.equal(piperVoicePath(), null);
      delete process.env.PIPER_VOICE_PATH;
      assert.equal(piperVoicePath(), null);
    } finally {
      if (prev === undefined) delete process.env.PIPER_VOICE_PATH;
      else process.env.PIPER_VOICE_PATH = prev;
    }
  });
});
