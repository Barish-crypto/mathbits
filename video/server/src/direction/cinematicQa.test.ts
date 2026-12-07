import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import {
  analyzeFinalMp4,
  buildCinematicReport,
  derivePseudoShots,
  escapeFilterPath,
  parseDetectLog,
  parseMetadataLog,
  probeTechnical,
  runSignalPass,
  type FrameStat,
  type SignalPassResult,
  type TechnicalInfo,
} from "./cinematicQa.js";
import type { AlignmentResult, CameraPath, DirectedSequence, MotionClass, ShotSpec } from "./types.js";

function ffmpegAvailable(): boolean {
  try {
    execFileSync(getFFmpegCommand(), ["-version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function camera(motionClass: MotionClass): CameraPath {
  return {
    movement: motionClass === "static" ? "static" : "push_in",
    motionClass,
    keyframes: [
      { t: 0, cx: 0.5, cy: 0.5, zoom: 1 },
      { t: 1, cx: 0.5, cy: 0.5, zoom: motionClass === "static" ? 1 : 1.15 },
    ],
  };
}

function shot(i: number, startSec: number, durationSec: number, extra: Partial<ShotSpec> = {}): ShotSpec {
  return {
    shotId: `shot-${i}`,
    sceneId: `scene-${i}`,
    segmentId: `seg-${i}`,
    index: i - 1,
    narrativePurpose: i === 1 ? "hook" : "explanation",
    subject: "test pattern",
    composition: "centered",
    shotType: "medium",
    cameraMovement: "push_in",
    camera: camera("ken_burns"),
    focalLengthMm: 35,
    depthOfField: "medium",
    lighting: "studio",
    colorPalette: [],
    durationSec,
    startSec,
    transitionIn: "hard_cut",
    transitionOut: "hard_cut",
    narrationSegment: `seg-${i}`,
    visualAssets: [],
    continuityReferences: [],
    productionMode: "2d_composition",
    ...extra,
  };
}

function sequence(shots: ShotSpec[]): DirectedSequence {
  const totalSec = shots.reduce((a, s) => a + s.durationSec, 0);
  return {
    version: "m30.1",
    brief: { topic: "test", language: "en", durationSec: totalSec },
    approach: "synthetic",
    style: {
      id: "studio",
      label: "Studio",
      exposure: 0,
      contrast: 1,
      saturation: 1,
      colorTemperatureK: 6500,
      highlights: 0,
      shadows: 0,
      vignette: 0,
      grain: 0,
      palette: [],
    },
    segments: [],
    shots,
    totalSec,
    notes: [],
    approved: true,
    revisions: 0,
    createdAt: "2026-12-07T00:00:00.000Z",
  };
}

const TECH_OK: TechnicalInfo = { width: 1080, height: 1920, fps: 30, durationSec: 0, videoCodec: "h264", audioCodec: "aac", hasAudio: true };

/** Frames at 30fps with a per-shot (ydif, yavg, satavg) profile. */
function fakePass(profile: Array<{ dur: number; ydif: number; yavg: number; sat: number }>, extra: Partial<SignalPassResult> = {}): SignalPassResult {
  const frames: FrameStat[] = [];
  let t = 0;
  for (const p of profile) {
    const n = Math.round(p.dur * 30);
    for (let k = 0; k < n; k++) {
      frames.push({ t: Math.round(t * 1e4) / 1e4, ydif: p.ydif, yavg: p.yavg, satavg: p.sat, scdScore: 0 });
      t += 1 / 30;
    }
  }
  return { frames, black: [], freeze: [], cuts: [], elapsedMs: 0, ...extra };
}

describe("cinematicQa parsers", () => {
  it("parses blackdetect / freezedetect / scdet log lines and closes an open freeze at EOF", () => {
    const log = [
      "[Parsed_blackdetect_2 @ 000001] black_start:4.5 black_end:5 black_duration:0.5",
      "[Parsed_freezedetect_3 @ 000001] lavfi.freezedetect.freeze_start: 2.033",
      "[Parsed_freezedetect_3 @ 000001] lavfi.freezedetect.freeze_duration: 2.467",
      "[Parsed_freezedetect_3 @ 000001] lavfi.freezedetect.freeze_end: 4.5",
      "[Parsed_scdet_4 @ 000001] lavfi.scd.score: 31.2, lavfi.scd.time: 2",
      "[Parsed_freezedetect_3 @ 000001] lavfi.freezedetect.freeze_start: 8.1",
    ].join("\r\n");
    const r = parseDetectLog(log, 10);
    assert.deepEqual(r.black, [{ startSec: 4.5, endSec: 5, durationSec: 0.5 }]);
    assert.equal(r.freeze.length, 2);
    assert.equal(r.freeze[0]!.startSec, 2.033);
    assert.equal(r.freeze[1]!.endSec, 10);
    assert.deepEqual(r.cuts, [{ t: 2, score: 31.2 }]);
  });

  it("parses metadata=print frames", () => {
    const txt = [
      "frame:0    pts:0       pts_time:0",
      "lavfi.signalstats.YAVG=32.5",
      "lavfi.signalstats.SATAVG=13.3",
      "lavfi.signalstats.YDIF=0",
      "lavfi.scd.score=0.000",
      "frame:1    pts:512     pts_time:0.0333333",
      "lavfi.signalstats.YAVG=33",
      "lavfi.signalstats.YDIF=1.25",
      "lavfi.scd.score=12.5",
    ].join("\n");
    const f = parseMetadataLog(txt);
    assert.equal(f.length, 2);
    assert.equal(f[1]!.t, 0.0333333);
    assert.equal(f[1]!.ydif, 1.25);
    assert.equal(f[1]!.scdScore, 12.5);
    assert.equal(f[0]!.satavg, 13.3);
  });

  it("escapes Windows paths for filter options", () => {
    assert.equal(escapeFilterPath("C:\\a b\\m.txt"), "C\\:/a b/m.txt");
  });

  it("derives pseudo-shots from scdet cuts, else equal windows", () => {
    const a = derivePseudoShots(10, [{ t: 0.03, score: 16 }, { t: 3, score: 40 }, { t: 3.2, score: 20 }, { t: 7, score: 30 }]);
    assert.equal(a.mode, "scdet");
    assert.deepEqual(a.shots.map((s) => [s.startSec, s.durationSec]), [[0, 3], [3, 4], [7, 3]]);
    const b = derivePseudoShots(15.8, []);
    assert.equal(b.mode, "windows");
    assert.equal(b.shots.length, 6);
    assert.equal(b.shots[5]!.startSec, 12.5);
    assert.ok(Math.abs(b.shots[5]!.durationSec - 3.3) < 1e-9);
  });
});

describe("cinematicQa report rules (synthetic stats)", () => {
  const missingVideo = path.join(os.tmpdir(), "cqa-does-not-exist.mp4");

  it("flags static, drift, monotone rhythm, alignment and hook; skips static-by-design", async () => {
    const lowAlign: AlignmentResult = { score: 0.2, method: "lexical_metadata", matchedTerms: [], contradictions: [], confidence: "low" };
    const contra: AlignmentResult = { score: 0.1, method: "lexical_metadata", matchedTerms: ["seed"], contradictions: ["seeds"], confidence: "low" };
    const shots = [
      shot(1, 0, 3, { alignment: lowAlign }),
      shot(2, 3, 3, { camera: camera("static"), cameraMovement: "static" }),
      shot(3, 6, 3, { alignment: contra }),
      shot(4, 9, 3),
      shot(5, 12, 3),
    ];
    const pass = fakePass([
      { dur: 3, ydif: 0.05, yavg: 100, sat: 20 },
      { dur: 3, ydif: 0.01, yavg: 100, sat: 20 },
      { dur: 3, ydif: 2, yavg: 100, sat: 20 },
      { dur: 3, ydif: 2, yavg: 20, sat: 20 },
      { dur: 3, ydif: 2, yavg: 100, sat: 20 },
    ]);
    const r = await buildCinematicReport(missingVideo, sequence(shots), { ...TECH_OK, durationSec: 15 }, pass, { targetDurationSec: 15 });
    const ids = r.findings.map((f) => f.id);
    assert.ok(ids.includes("static:shot-1"));
    assert.ok(!ids.includes("static:shot-2"), "planned static shot must not be flagged static");
    assert.ok(ids.includes("drift:shot-4"));
    assert.ok(ids.includes("rhythm:monotone"));
    assert.ok(ids.includes("hook:long") && ids.includes("hook:static"));
    assert.equal(r.findings.find((f) => f.id === "alignment:shot-1")!.severity, "warn");
    const c = r.findings.find((f) => f.id === "alignment:shot-3")!;
    assert.equal(c.severity, "fail");
    assert.match(String(c.evidence[0]!.detail), /contradictions=\[seeds\]/);
    assert.equal(r.passed, false);
    assert.equal(r.metrics.motionClassCounts.ken_burns, 4);
    assert.equal(r.metrics.motionClassCounts.static, 1);
    assert.equal(r.metrics.alignmentMean, 0.15);
    assert.ok(r.metrics.shotDurationCv < 0.12);
    assert.ok(!r.methods.includes("dhash"), "dhash must not be listed when it did not run");
    for (const f of r.findings) assert.ok(f.evidence.length > 0, `${f.id} has evidence`);
  });

  it("reports technical failures and ignores a planned fade_black ending", async () => {
    const shots = [shot(1, 0, 1.5), shot(2, 1.5, 2.5, { transitionOut: "fade_black" })];
    const pass = fakePass([{ dur: 1.5, ydif: 2, yavg: 90, sat: 20 }, { dur: 2.5, ydif: 2, yavg: 90, sat: 20 }], {
      black: [{ startSec: 3.6, endSec: 4, durationSec: 0.4 }],
    });
    const tech: TechnicalInfo = { width: 720, height: 1280, fps: 25, durationSec: 4, videoCodec: "hevc", audioCodec: "none", hasAudio: false };
    const r = await buildCinematicReport(missingVideo, sequence(shots), tech, pass, { targetDurationSec: 6 });
    const sev = Object.fromEntries(r.findings.map((f) => [f.id, f.severity]));
    assert.equal(sev["technical:resolution"], "fail");
    assert.equal(sev["technical:fps"], "warn");
    assert.equal(sev["technical:duration"], "fail");
    assert.equal(sev["technical:audio"], "fail");
    assert.equal(sev["technical:video_codec"], "warn");
    assert.ok(!r.findings.some((f) => f.id.startsWith("black:") || f.id === "ending:dead_tail"));

    const unplanned = sequence([shot(1, 0, 1.5), shot(2, 1.5, 2.5)]);
    const r2 = await buildCinematicReport(missingVideo, unplanned, { ...TECH_OK, durationSec: 4 }, pass);
    assert.ok(r2.findings.some((f) => f.id.startsWith("black:") && f.severity === "fail" && f.shotId === "shot-2"));
    assert.ok(r2.findings.some((f) => f.id === "ending:dead_tail"));
  });
});

describe("analyzeFinalMp4 on a synthetic MP4", () => {
  const hasFfmpeg = ffmpegAvailable();
  let dir = "";
  let video = "";
  const shots = () => [
    shot(1, 0, 2), // moving testsrc2
    shot(2, 2, 2.5), // frozen still (= mandelbrot frame 30)
    shot(3, 4.5, 0.5), // black
    shot(4, 5, 2), // moving mandelbrot; mid-frame == shot-2 still
  ];

  before(() => {
    if (!hasFfmpeg) return;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "cqa-test-"));
    video = path.join(dir, "synthetic.mp4");
    const graph = [
      "testsrc2=s=270x480:r=30:d=2,format=yuv420p,setsar=1[a]",
      "mandelbrot=s=270x480:r=30,trim=start_frame=30:end_frame=31,setpts=PTS-STARTPTS,loop=loop=74:size=1:start=0,setpts=N/30/TB,format=yuv420p,setsar=1[b]",
      "color=c=black:s=270x480:r=30:d=0.5,format=yuv420p,setsar=1[c]",
      "mandelbrot=s=270x480:r=30,trim=end_frame=60,setpts=PTS-STARTPTS,format=yuv420p,setsar=1[d]",
      "[a][b][c][d]concat=n=4:v=1:a=0[v]",
      "sine=f=440:d=7[aud]",
    ].join(";");
    execFileSync(getFFmpegCommand(), [
      "-y", "-v", "error", "-filter_complex", graph, "-map", "[v]", "-map", "[aud]",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-shortest", video,
    ]);
  });
  after(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  });

  it("detects freeze, black and repeated visual with shot attribution and evidence", { skip: !hasFfmpeg }, async () => {
    const work = path.join(dir, "work");
    const r = await analyzeFinalMp4(video, sequence(shots()), { workDir: work, targetDurationSec: 7 });

    const freeze = r.findings.find((f) => f.id.startsWith("freeze:"));
    assert.ok(freeze, `freeze finding missing: ${r.findings.map((f) => f.id)}`);
    assert.equal(freeze.shotId, "shot-2");
    assert.equal(freeze.component, "camera");
    assert.equal(freeze.severity, "fail");
    assert.ok(Math.abs(freeze.evidence[0]!.timeSec! - 2) < 0.15, `freeze start ${freeze.evidence[0]!.timeSec}`);
    assert.ok(Number(freeze.evidence[0]!.value) >= 2);

    const black = r.findings.find((f) => f.id.startsWith("black:"));
    assert.ok(black, "black finding missing");
    assert.equal(black.shotId, "shot-3");
    assert.equal(black.severity, "fail");
    assert.equal(black.component, "rendering");
    assert.ok(Math.abs(black.evidence[0]!.timeSec! - 4.5) < 0.1, `black start ${black.evidence[0]!.timeSec}`);

    const rep = r.findings.find((f) => f.id === "repeat:shot-2:shot-4");
    assert.ok(rep, `repeat finding missing: ${r.findings.map((f) => f.id)}`);
    assert.equal(rep.component, "asset");
    assert.ok(Number(rep.evidence[0]!.value) <= 6);

    const motion = Object.fromEntries(r.metrics.motionPerShot.map((m) => [m.shotId, m.ydif]));
    assert.ok(motion["shot-1"]! > motion["shot-2"]!, `motion ${JSON.stringify(motion)}`);
    assert.ok(motion["shot-2"]! < 0.05);

    assert.ok(r.findings.some((f) => f.id === "technical:resolution" && f.severity === "fail"));
    assert.ok(!r.findings.some((f) => f.id === "technical:audio" || f.id === "technical:duration"));
    assert.equal(r.technical.hasAudio, true);
    assert.equal(r.technical.fps, 30);
    assert.equal(r.metrics.blackSegments, 1);
    assert.equal(r.metrics.frozenSegments, 1);
    assert.deepEqual(r.methods, ["ffprobe", "signalstats", "blackdetect", "freezedetect", "scdet", "dhash"]);
    assert.ok(r.limitations.some((l) => /no local vision model/.test(l)));
    assert.equal(r.passed, false);
    for (const f of r.findings) assert.ok(f.evidence.length > 0, `${f.id} has evidence`);

    const json = JSON.parse(fs.readFileSync(path.join(work, "cinematic_qa.json"), "utf8"));
    assert.equal(json.findings.length, r.findings.length);
    assert.deepEqual(fs.readdirSync(work), ["cinematic_qa.json"], "frame metadata file is cleaned up");
  });

  it("does not flag a repeat declared via continuityReferences", { skip: !hasFfmpeg }, async () => {
    const tech = await probeTechnical(video);
    const pass = await runSignalPass(video, { durationSec: tech.durationSec });
    assert.ok(pass.frames.length >= 200);
    const s = shots();
    s[3]!.continuityReferences = ["shot-2"];
    const r = await buildCinematicReport(video, sequence(s), tech, pass);
    assert.ok(!r.findings.some((f) => f.id.startsWith("repeat:")));
  });
});
