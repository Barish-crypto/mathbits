import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { promisify } from "node:util";
import { getFFmpegCommand, getFFprobeCommand } from "../utils/platform.js";
import { resetAdaptiveConcurrencyCacheForTests } from "../perf/adaptiveConcurrency.js";
import { renderForConfig } from "../rendering/renderJobManager.js";
import type { RenderJobConfig, RenderSubtitle } from "../rendering/types.js";
import {
  LEGACY_SAFE_ZONE,
  MAX_SHOT_CONCURRENCY,
  directedInputFromConfig,
  editDecisionsForSequence,
  isDirectedConfig,
  longestFirstOrder,
  mapBounded,
  renderDirectedSequence,
  rerenderShots,
  resolveSafeZone,
  resolveShotConcurrency,
} from "./sequenceRenderer.js";
import { getStyleProfile } from "./styleProfiles.js";
import type { DirectedSequence, ProductionMode, ShotAssetRef, ShotSpec, TransitionKind } from "./types.js";

const execFileAsync = promisify(execFile);

function makeShot(over: Partial<ShotSpec> & { shotId: string }): ShotSpec {
  return {
    sceneId: "scene-1",
    segmentId: "seg-1",
    index: 0,
    narrativePurpose: "context",
    subject: "desk",
    composition: "centered",
    shotType: "medium",
    cameraMovement: "push_in",
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "natural_daylight",
    colorPalette: [],
    durationSec: 1,
    startSec: 0,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: "seg-1",
    visualAssets: [],
    continuityReferences: [],
    productionMode: "2d_composition",
    ...over,
  };
}

function asset(localPath: string, w: number, h: number): ShotAssetRef {
  return { assetId: path.basename(localPath), localPath, provider: "test", kind: "photo", metadataText: "test", width: w, height: h };
}

interface ShotPlan {
  dur: number;
  transitionIn: TransitionKind;
  mode: ProductionMode;
  movement: ShotSpec["cameraMovement"];
  asset?: ShotAssetRef;
  shotType?: ShotSpec["shotType"];
}

function makeSequence(plans: ShotPlan[]): DirectedSequence {
  let acc = 0;
  const shots = plans.map((p, i) => {
    const s = makeShot({
      shotId: `shot-${i + 1}`,
      index: i,
      segmentId: `seg-${i + 1}`,
      startSec: acc,
      durationSec: p.dur,
      transitionIn: i === 0 ? "hard_cut" : p.transitionIn,
      productionMode: p.mode,
      cameraMovement: p.movement,
      shotType: p.shotType ?? "medium",
      narrativePurpose: i === 0 ? "hook" : "explanation",
      visualAssets: p.asset ? [p.asset] : [],
    });
    acc += p.dur;
    return s;
  });
  return {
    version: "m30.1",
    jobId: "test-job",
    brief: { topic: "test", language: "en", durationSec: acc },
    approach: "test",
    style: getStyleProfile("documentary"),
    segments: [],
    shots,
    totalSec: Math.round(acc * 1000) / 1000,
    notes: [],
    approved: true,
    revisions: 0,
    createdAt: new Date(0).toISOString(),
  };
}

async function ff(args: string[]): Promise<void> {
  await execFileAsync(getFFmpegCommand(), ["-y", "-v", "error", ...args], { maxBuffer: 64 * 1024 * 1024 });
}

async function probe(file: string): Promise<{ formatSec: number; videoFrames: number; hasAudio: boolean; width: number; height: number }> {
  const { stdout } = await execFileAsync(getFFprobeCommand(), [
    "-v", "error", "-count_frames", "-show_entries", "format=duration:stream=codec_type,nb_read_frames,width,height", "-of", "json", file,
  ]);
  const j = JSON.parse(stdout);
  const v = j.streams.find((s: { codec_type: string }) => s.codec_type === "video");
  return {
    formatSec: Number(j.format.duration),
    videoFrames: Number(v.nb_read_frames),
    hasAudio: j.streams.some((s: { codec_type: string }) => s.codec_type === "audio"),
    width: Number(v.width),
    height: Number(v.height),
  };
}

async function grayCrop(file: string, t: number, crop: string): Promise<Buffer> {
  const { stdout } = await execFileAsync(
    getFFmpegCommand(),
    ["-v", "error", "-ss", String(t), "-i", file, "-vf", `${crop},format=gray`, "-frames:v", "1", "-f", "rawvideo", "-"],
    { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 }
  );
  return stdout as unknown as Buffer;
}

function meanAbsDiff(a: Buffer, b: Buffer): number {
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += Math.abs(a[i]! - b[i]!);
  return n ? s / n : 0;
}

async function makeAudio(dir: string, sec: number): Promise<{ voice: string; music: string }> {
  const voice = path.join(dir, "voice.wav");
  const music = path.join(dir, "music.wav");
  await ff(["-f", "lavfi", "-i", `sine=frequency=440:sample_rate=44100:duration=${sec}`, voice]);
  await ff(["-f", "lavfi", "-i", `sine=frequency=220:sample_rate=44100:duration=${sec + 5}`, music]);
  return { voice, music };
}

let ffmpegOk = false;
try {
  await execFileAsync(getFFmpegCommand(), ["-version"], { windowsHide: true });
  ffmpegOk = true;
} catch {
  ffmpegOk = false;
}

describe("editDecisionsForSequence", () => {
  const seq = (plans: Array<[number, TransitionKind]>) =>
    makeSequence(plans.map(([dur, t]) => ({ dur, transitionIn: t, mode: "2d_composition" as const, movement: "push_in" as const })));

  it("quantises to frames, ends exactly at totalSec and maps transitions", () => {
    const d = editDecisionsForSequence(seq([[2, "hard_cut"], [3.01, "crossfade"], [2.5, "dissolve"], [1.49, "match_cut"]]), 30);
    assert.deepEqual(d.map((x) => x.transitionIn), ["hard_cut", "crossfade", "dissolve", "match_cut"]);
    assert.deepEqual(d.map((x) => Math.round(x.transitionSec * 30)), [0, 9, 12, 0]);
    const totalFrames = Math.round(d.reduce((a, x) => a + x.durationSec, 0) * 30);
    assert.equal(totalFrames, Math.round(9 * 30));
    for (const x of d) assert.ok(Math.abs(x.startSec * 30 - Math.round(x.startSec * 30)) < 1e-9);
  });

  it("shortens or demotes a transition that does not fit the neighbouring shots", () => {
    const d = editDecisionsForSequence(seq([[1, "hard_cut"], [0.2, "dissolve"], [0.0667, "crossfade"]]), 30);
    assert.equal(Math.round(d[1]!.transitionSec * 30), 5, "6-frame shot → 5-frame dissolve");
    assert.equal(Math.round(d[2]!.durationSec * 30), 2);
    assert.equal(d[2]!.transitionIn, "hard_cut", "2-frame shot → no room → hard cut");
    assert.equal(d[2]!.transitionSec, 0);
  });

  it("falls back to proportional durations when starts are unusable", () => {
    const s = seq([[1, "hard_cut"], [1, "hard_cut"], [2, "hard_cut"]]);
    s.shots.forEach((x) => (x.startSec = 0));
    const d = editDecisionsForSequence(s, 30);
    assert.deepEqual(d.map((x) => Math.round(x.durationSec * 30)), [30, 30, 60]);
  });
});

describe("sequenceRenderer helpers + job routing", () => {
  it("mapBounded never exceeds the limit and keeps order", async () => {
    let live = 0;
    let peak = 0;
    const out = await mapBounded([5, 1, 4, 2, 3, 6, 7], 3, async (x) => {
      live++;
      peak = Math.max(peak, live);
      await new Promise((r) => setTimeout(r, x * 3));
      live--;
      return x * 2;
    });
    assert.deepEqual(out, [10, 2, 8, 4, 6, 12, 14]);
    assert.ok(peak <= 3);
  });

  it("mapBounded honours a dispatch order; longestFirstOrder puts expensive shots first", async () => {
    const started: number[] = [];
    const out = await mapBounded(["a", "b", "c", "d"], 1, async (x, i) => (started.push(i), x.toUpperCase()), [2, 0, 3, 1]);
    assert.deepEqual(out, ["A", "B", "C", "D"]);
    assert.deepEqual(started, [2, 0, 3, 1]);
    assert.deepEqual(longestFirstOrder(["2d_composition", "procedural_3d", "stock_composite", "2_5d_layered"], [2, 2, 3, 2]), [1, 0, 3, 2]);
  });

  it("safe-zone darkening boxes are opt-in", () => {
    assert.equal(resolveSafeZone(undefined), undefined);
    assert.equal(resolveSafeZone(null), undefined);
    assert.deepEqual(resolveSafeZone(LEGACY_SAFE_ZONE), LEGACY_SAFE_ZONE);
  });

  it("shot concurrency is hard-capped at 4", () => {
    assert.equal(MAX_SHOT_CONCURRENCY, 4);
    assert.equal(resolveShotConcurrency(16), 4);
    assert.equal(resolveShotConcurrency(2), 2);
    const auto = resolveShotConcurrency();
    assert.ok(auto >= 1 && auto <= 4);
  });

  const base: RenderJobConfig = {
    jobId: "j1",
    width: 270,
    height: 480,
    fps: 30,
    scenes: [{ sceneNumber: 1, type: "image", mediaPath: "x.png", durationSec: 1 }],
    audio: {},
    subtitles: [],
    outputPath: "out.mp4",
  };

  it("renderForConfig routes directed configs to the directed renderer", async () => {
    const calls: string[] = [];
    const deps = {
      legacy: async () => (calls.push("legacy"), "legacy.mp4"),
      directed: async () => (calls.push("directed"), "directed.mp4"),
    };
    const seq = makeSequence([{ dur: 1, transitionIn: "hard_cut", mode: "2d_composition", movement: "static" }]);
    assert.equal(await renderForConfig({ ...base, directed: { sequence: seq, workDir: "w" } }, () => {}, deps), "directed.mp4");
    assert.equal(await renderForConfig(base, () => {}, deps), "legacy.mp4");
    assert.equal(await renderForConfig({ ...base, directed: { sequence: { ...seq, shots: [] }, workDir: "w" } }, () => {}, deps), "legacy.mp4");
    assert.deepEqual(calls, ["directed", "legacy", "legacy"]);
  });

  it("directedInputFromConfig maps the job config", () => {
    const seq = makeSequence([{ dur: 1, transitionIn: "hard_cut", mode: "2d_composition", movement: "static" }]);
    const cfg = { ...base, directed: { sequence: seq, workDir: "w" } };
    assert.ok(isDirectedConfig(cfg));
    assert.equal(isDirectedConfig(base), false);
    const inp = directedInputFromConfig(cfg);
    assert.equal(inp.workDir, "w");
    assert.equal(inp.sequence, seq);
    assert.equal(inp.outputPath, "out.mp4");
    assert.throws(() => directedInputFromConfig(base));
  });
});

describe("renderDirectedSequence + rerenderShots — ffmpeg (270×480)", { skip: ffmpegOk ? false : "ffmpeg not found" }, () => {
  let dir = "";
  let seq: DirectedSequence;
  let voice = "";
  let music = "";
  const subs: RenderSubtitle[] = [
    { text: "First line", startSec: 0.2, endSec: 1.3 },
    { text: "SECOND LINE OF TEXT", startSec: 1.4, endSec: 2.8 },
    { text: "Third", startSec: 2.9, endSec: 3.9 },
  ];

  before(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "m30-seq-"));
    const land = path.join(dir, "land.png");
    const port = path.join(dir, "port.jpg");
    await ff(["-f", "lavfi", "-i", "testsrc2=s=1600x1067", "-frames:v", "1", land]);
    await ff(["-f", "lavfi", "-i", "smptehdbars=s=720x1280", "-frames:v", "1", port]);
    ({ voice, music } = await makeAudio(dir, 4));
    seq = makeSequence([
      { dur: 1, transitionIn: "hard_cut", mode: "2d_composition", movement: "push_in", asset: asset(port, 720, 1280) },
      { dur: 1, transitionIn: "crossfade", mode: "2_5d_layered", movement: "pan_right", asset: asset(land, 1600, 1067), shotType: "wide" },
      { dur: 1, transitionIn: "hard_cut", mode: "procedural_3d", movement: "dolly_in" },
      { dur: 1, transitionIn: "dissolve", mode: "2d_composition", movement: "pan_left", asset: asset(land, 1600, 1067) },
    ]);
  });

  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("renders the sequence to exactly totalSec with audio, burned subs and a manifest; rerender touches one shot", async () => {
    const workDir = path.join(dir, "work");
    const outputPath = path.join(dir, "out", "final.mp4");
    const progress: number[] = [];
    const r = await renderDirectedSequence({
      sequence: seq,
      audio: { voiceoverPath: voice, musicPath: music, voiceDurationSec: 4 },
      subtitles: subs,
      outputPath,
      width: 270,
      height: 480,
      fps: 30,
      workDir,
      concurrency: 2,
      encoder: "libx264",
      onProgress: (p) => progress.push(p),
    });
    assert.equal(r.clips.length, 4);
    assert.deepEqual(r.clips.map((c) => c.motionClass), ["2d_transform", "2_5d_parallax", "true_3d", "2d_transform"]);
    assert.ok(r.clips.every((c) => !c.cacheHit && c.encoder === "libx264"));
    assert.deepEqual(r.decisions.map((d) => d.transitionIn), ["hard_cut", "crossfade", "hard_cut", "dissolve"]);
    // Outgoing clips carry the next transition's overlap.
    assert.deepEqual(r.clips.map((c) => c.frames), [39, 30, 42, 30]);
    assert.equal(r.encoderSummary.concurrency, 2);
    assert.ok(r.peakRssMb > 0);
    assert.equal(progress[progress.length - 1], 100);

    const p = await probe(outputPath);
    assert.equal(p.hasAudio, true);
    assert.deepEqual([p.width, p.height], [270, 480]);
    assert.ok(Math.abs(p.videoFrames - 120) <= 1, `frames ${p.videoFrames}`);
    assert.ok(Math.abs(p.formatSec - seq.totalSec) <= 1 / 30 + 1e-6, `duration ${p.formatSec}`);

    assert.ok(fs.existsSync(path.join(workDir, "finish", "subs.srt")));
    // Subtitles are burned near the bottom: the final differs from the assembly far more there than at the top.
    const assembled = path.join(workDir, "assembled.mp4");
    const bottom = meanAbsDiff(await grayCrop(assembled, 1.8, "crop=iw:ih*0.3:0:ih*0.7"), await grayCrop(outputPath, 1.8, "crop=iw:ih*0.3:0:ih*0.7"));
    const top = meanAbsDiff(await grayCrop(assembled, 1.8, "crop=iw:ih*0.3:0:0"), await grayCrop(outputPath, 1.8, "crop=iw:ih*0.3:0:0"));
    assert.ok(bottom > top * 2 + 0.5, `bottom diff ${bottom} vs top diff ${top}`);

    const manifest = JSON.parse(fs.readFileSync(r.manifestPath, "utf8"));
    assert.equal(manifest.clips.length, 4);
    assert.equal(manifest.clips[1].filterHash, r.clips[1]!.filterHash);
    assert.equal(manifest.clips[2].motionClass, "true_3d");
    assert.ok(manifest.timings.totalMs > 0);

    const rr = await rerenderShots({
      sequence: seq,
      audio: { voiceoverPath: voice, musicPath: music, voiceDurationSec: 4 },
      subtitles: subs,
      outputPath,
      width: 270,
      height: 480,
      fps: 30,
      workDir,
      concurrency: 2,
      encoder: "libx264",
      shotIds: ["shot-2"],
      previousOutputPath: outputPath,
      version: 1,
    });
    assert.deepEqual(rr.rerendered, ["shot-2"]);
    assert.deepEqual(rr.reused, ["shot-1", "shot-3", "shot-4"]);
    assert.equal(rr.rollbackPath, path.join(path.dirname(outputPath), "final.v1.mp4"));
    assert.ok(fs.existsSync(rr.rollbackPath));
    assert.ok(Math.abs((await probe(rr.rollbackPath)).formatSec - seq.totalSec) <= 1 / 30 + 1e-6);
    const p2 = await probe(outputPath);
    assert.ok(Math.abs(p2.videoFrames - 120) <= 1);
    assert.ok(rr.clipsMs < r.clipsMs, `rerender clips ${rr.clipsMs}ms vs full ${r.clipsMs}ms`);

    await assert.rejects(() => rerenderShots({ ...rr, sequence: seq, audio: {}, subtitles: [], outputPath, width: 270, height: 480, fps: 30, workDir, shotIds: ["nope"], previousOutputPath: outputPath, version: 2 }));
  });

  it("renders without audio or subtitles at exact length", async () => {
    const workDir = path.join(dir, "work_silent");
    const outputPath = path.join(dir, "out", "silent.mp4");
    const short = makeSequence([
      { dur: 0.5, transitionIn: "hard_cut", mode: "2d_composition", movement: "static", asset: seq.shots[0]!.visualAssets[0] },
      { dur: 0.7, transitionIn: "whip_left", mode: "2d_composition", movement: "push_in", asset: seq.shots[1]!.visualAssets[0] },
    ]);
    await renderDirectedSequence({ sequence: short, audio: {}, subtitles: [], outputPath, width: 270, height: 480, fps: 30, workDir, encoder: "libx264", safeZone: null });
    const p = await probe(outputPath);
    assert.equal(p.hasAudio, false);
    assert.ok(Math.abs(p.videoFrames - 36) <= 1, `frames ${p.videoFrames}`);
  });
});

// ───────────────────────── Benchmark (M30_BENCH=1) ─────────────────────────

/** Whole-host CPU busy % from os.cpus() tick deltas: mean over the run + peak 1s window. */
function sampleCpu(): { stop: () => Promise<{ meanPct: number; peakPct: number; samples: number }> } {
  const ticks = () => os.cpus().reduce((a, c) => {
    const t = c.times;
    return { idle: a.idle + t.idle, total: a.total + t.idle + t.user + t.nice + t.sys + t.irq };
  }, { idle: 0, total: 0 });
  const busy = (a: { idle: number; total: number }, b: { idle: number; total: number }) =>
    b.total > a.total ? (100 * (1 - (b.idle - a.idle) / (b.total - a.total))) : 0;
  const first = ticks();
  let prev = first;
  const windows: number[] = [];
  const timer = setInterval(() => {
    const cur = ticks();
    windows.push(busy(prev, cur));
    prev = cur;
  }, 1000);
  return {
    stop: async () => {
      clearInterval(timer);
      const r1 = (n: number) => Math.round(n * 10) / 10;
      return { meanPct: r1(busy(first, ticks())), peakPct: r1(windows.length ? Math.max(...windows) : Number.NaN), samples: windows.length };
    },
  };
}

describe("benchmark: 6-shot 15s 1080×1920 sequence", { skip: ffmpegOk && process.env.M30_BENCH === "1" ? false : "set M30_BENCH=1" }, () => {
  it("libx264 vs h264_nvenc intermediates (final libx264), plus NVENC final", { timeout: 1_800_000 }, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "m30-bench-"));
    const stills: Array<[string, string]> = [
      ["land.png", "testsrc2=s=1600x1067"],
      ["port.jpg", "smptehdbars=s=1080x1920"],
      ["square.jpg", "mandelbrot=s=1080x1080"],
      ["big.jpg", "testsrc2=s=4000x3000"],
      ["tall.png", "rgbtestsrc=s=800x2000"],
    ];
    for (const [name, src] of stills) await ff(["-f", "lavfi", "-i", src, "-frames:v", "1", path.join(dir, name)]);
    const a = (n: string, w: number, h: number) => asset(path.join(dir, n), w, h);
    const { voice, music } = await makeAudio(dir, 15);
    const seq = makeSequence([
      { dur: 2, transitionIn: "hard_cut", mode: "2d_composition", movement: "push_in", asset: a("port.jpg", 1080, 1920) },
      { dur: 3, transitionIn: "crossfade", mode: "2_5d_layered", movement: "pan_right", asset: a("land.png", 1600, 1067), shotType: "wide" },
      { dur: 2.5, transitionIn: "hard_cut", mode: "2d_composition", movement: "orbit_left", asset: a("square.jpg", 1080, 1080) },
      { dur: 2.5, transitionIn: "dissolve", mode: "procedural_3d", movement: "dolly_in" },
      { dur: 2, transitionIn: "whip_left", mode: "2_5d_layered", movement: "truck_left", asset: a("big.jpg", 4000, 3000), shotType: "wide" },
      { dur: 3, transitionIn: "zoom_through", mode: "2d_composition", movement: "tilt_up", asset: a("tall.png", 800, 2000) },
    ]);
    const subs: RenderSubtitle[] = [
      { text: "Opening line", startSec: 0.3, endSec: 4 },
      { text: "Middle of the story", startSec: 5, endSec: 9.5 },
      { text: "The payoff", startSec: 10.5, endSec: 14.5 },
    ];
    const prevEnc = process.env.RENDER_VIDEO_ENCODER;
    const runs: Array<{ name: string; intermediate: "libx264" | "h264_nvenc"; final: "libx264" | "h264_nvenc"; concurrency?: number; ss?: number }> = [
      { name: "x264/x264", intermediate: "libx264", final: "libx264" },
      { name: "nvenc/x264", intermediate: "h264_nvenc", final: "libx264" },
      { name: "nvenc/nvenc", intermediate: "h264_nvenc", final: "h264_nvenc" },
      { name: "x264/x264 c4", intermediate: "libx264", final: "libx264", concurrency: 4 },
      { name: "x264/x264 ss1.5", intermediate: "libx264", final: "libx264", ss: 1.5 },
    ];
    const report: unknown[] = [];
    try {
      for (const run of runs) {
        process.env.RENDER_VIDEO_ENCODER = run.final;
        resetAdaptiveConcurrencyCacheForTests();
        const cpu = sampleCpu();
        const outputPath = path.join(dir, `final_${run.name.replace(/[^a-z0-9]+/gi, "_")}.mp4`);
        const r = await renderDirectedSequence({
          sequence: seq,
          audio: { voiceoverPath: voice, musicPath: music, voiceDurationSec: 15 },
          subtitles: subs,
          outputPath,
          width: 1080,
          height: 1920,
          fps: 30,
          workDir: path.join(dir, `work_${run.name.replace(/[^a-z0-9]+/gi, "_")}`),
          encoder: run.intermediate,
          concurrency: run.concurrency,
          cameraSupersample: run.ss,
        });
        const c = await cpu.stop();
        const p = await probe(outputPath);
        assert.ok(Math.abs(p.formatSec - 15) <= 1 / 30 + 1e-6, `duration ${p.formatSec}`);
        report.push({
          run: run.name,
          totalMs: r.totalMs,
          clipsMs: r.clipsMs,
          assemblyMs: r.assemblyMs,
          finishMs: r.finishMs,
          perClip: r.clips.map((x) => ({ id: x.shotId, mode: x.productionMode, motion: x.motionClass, enc: x.encoder, ms: x.renderMs })),
          encoderSummary: r.encoderSummary,
          peakRssMb: r.peakRssMb,
          cpu: c,
          durationSec: p.formatSec,
          frames: p.videoFrames,
        });
      }
    } finally {
      if (prevEnc === undefined) delete process.env.RENDER_VIDEO_ENCODER;
      else process.env.RENDER_VIDEO_ENCODER = prevEnc;
      resetAdaptiveConcurrencyCacheForTests();
    }
    const out = path.join(os.tmpdir(), "m30_render_bench.json");
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    console.log(`BENCH ${out}\n${JSON.stringify(report, null, 2)}`);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
