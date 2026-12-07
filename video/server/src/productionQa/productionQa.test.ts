/**
 * M20 Production QA — real media fixtures + correction + 12-agent assert.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { getFFmpegCommand } from "../utils/platform.js";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { assertNoThirteenthAgent } from "../virtualProduction/agentMapping.js";
import { ANALYZER_VERSION, RUBRIC_VERSION } from "../analysis/calibration.js";
import {
  PRESERVED_M15_ANALYZER_VERSION,
  PRESERVED_M15_RUBRIC_VERSION,
} from "./types.js";
import { fixturesDir, loadReport, listReports } from "./store.js";
import { ProductionQualityIntelligenceCore } from "./productionQualityIntelligenceCore.js";
import {
  clampSubtitleCuesToMedia,
  resetCorrectionDedupeForTests,
} from "./qualityCorrectionEngine.js";
import { analyzeSubtitlesCalibrated } from "../analysis/subtitleCalibrated.js";

const FIX = fixturesDir();
const VALID = path.join(FIX, "valid.mp4");
const BLACK = path.join(FIX, "black_freeze.mp4");
const NO_AUDIO = path.join(FIX, "no_audio.mp4");
const M19_SRC = "C:\\Project-wt-m19\\video\\server\\outputs\\virtual_studio\\m19-demo-true3d.mp4";
const M19_COPY = path.join(FIX, "m19-demo-true3d.mp4");
const SCENE_SRC = "C:\\Project-wt-m19\\video\\server\\data\\virtual_scenes\\scene-a66fd7a3.json";
const SCENE_COPY = path.join(FIX, "m19-scene.json");

function ffmpeg(args: string[]) {
  execFileSync(getFFmpegCommand(), args, { stdio: "ignore" });
}

function writeSrt(file: string, cues: Array<{ start: string; end: string; text: string }>) {
  const body = cues
    .map((c, i) => `${i + 1}\n${c.start} --> ${c.end}\n${c.text}\n`)
    .join("\n");
  fs.writeFileSync(file, body, "utf8");
}

before(() => {
  fs.mkdirSync(FIX, { recursive: true });
  if (!fs.existsSync(VALID)) {
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=blue:s=360x640:d=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:duration=2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      VALID,
    ]);
  }
  if (!fs.existsSync(BLACK)) {
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=black:s=360x640:d=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=200:duration=2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-shortest",
      BLACK,
    ]);
  }
  if (!fs.existsSync(NO_AUDIO)) {
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=green:s=360x640:d=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      NO_AUDIO,
    ]);
  }
  if (fs.existsSync(M19_SRC) && !fs.existsSync(M19_COPY)) {
    fs.copyFileSync(M19_SRC, M19_COPY);
  }
  if (fs.existsSync(SCENE_SRC) && !fs.existsSync(SCENE_COPY)) {
    fs.copyFileSync(SCENE_SRC, SCENE_COPY);
  }
  // Tip-consolidate removed Project-wt-m19 — synthesize a silent VP-like fixture locally.
  if (!fs.existsSync(M19_COPY)) {
    ffmpeg([
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x224466:s=360x640:d=1.5",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-an",
      M19_COPY,
    ]);
  }
  if (!fs.existsSync(SCENE_COPY)) {
    fs.writeFileSync(
      SCENE_COPY,
      JSON.stringify(
        {
          version: "1.0",
          id: "m21-synth-m19-scene",
          durationSec: 1.5,
          objects: [
            {
              id: "box-1",
              name: "Subject",
              kind: "box",
              transform: {
                position: { x: 0, y: 1, z: 0 },
                rotationDeg: { x: 0, y: 0, z: 0 },
                scale: { x: 1, y: 1, z: 1 },
              },
              color: [40, 120, 200],
              size: { x: 1, y: 1, z: 1 },
              visible: true,
            },
          ],
          cameras: [
            {
              id: "cam-main",
              name: "Main",
              active: true,
              state: {
                position: { x: 0, y: 1.2, z: 4 },
                lookAt: { x: 0, y: 1, z: 0 },
                fovDeg: 45,
                move: "orbit",
              },
            },
          ],
          lights: [
            {
              id: "key",
              name: "Key",
              kind: "directional",
              transform: {
                position: { x: 2, y: 4, z: 2 },
                rotationDeg: { x: 0, y: 0, z: 0 },
                scale: { x: 1, y: 1, z: 1 },
              },
              color: [255, 255, 255],
              intensity: 1,
              enabled: true,
            },
          ],
          meta: {
            honesty: {
              renderMode: "true3d",
              interactiveViewport: "real_projection",
              offlineRender: "cpu_software",
              notes: ["synthesized for tip-local M20 regression after worktree removal"],
            },
          },
        },
        null,
        2
      ),
      "utf8"
    );
  }
});

describe("M20 Production QA", () => {
  it("preserves exactly 12 agents (no 13th)", () => {
    assert.equal(expectedAgentCount(), 12);
    assertNoThirteenthAgent();
  });

  it("preserves M15 calibration version constants", () => {
    assert.equal(PRESERVED_M15_ANALYZER_VERSION, ANALYZER_VERSION);
    assert.equal(PRESERVED_M15_RUBRIC_VERSION, RUBRIC_VERSION);
  });

  it("valid video → PASSED or PASSED_WITH_WARNINGS with measured evidence", async () => {
    assert.ok(fs.existsSync(VALID), "valid fixture missing");
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: VALID,
      workDir: FIX,
      script: "This is a short narration script for narrative QA coverage in M20.",
      storyboardJson: { scenes: [{ id: 1 }, { id: 2 }, { id: 3 }] },
      expectedDurationSec: 2,
      applySafeFixes: false,
    });
    assert.ok(
      report.overallStatus === "PASSED" || report.overallStatus === "PASSED_WITH_WARNINGS",
      `unexpected status ${report.overallStatus}`
    );
    assert.equal(report.mocked, false);
    assert.equal(report.pathKind, "free_2d");
    assert.equal(report.preservedM15.analyzerVersion, ANALYZER_VERSION);
    const tech = report.inspectors.find((i) => i.inspectorId === "video_technical");
    assert.ok(tech);
    assert.ok(tech!.evidence.some((e) => e.kind === "measured"));
    assert.ok(loadReport(report.id), "report persisted");
    assert.ok(listReports(5).some((r) => r.id === report.id));
  });

  it("detects subtitles beyond media duration (measured)", async () => {
    const work = path.join(FIX, "subs_overrun");
    fs.mkdirSync(work, { recursive: true });
    const subs = path.join(work, "subs.srt");
    writeSrt(subs, [
      { start: "00:00:00,000", end: "00:00:01,000", text: "Hello" },
      { start: "00:00:01,000", end: "00:00:09,500", text: "This cue overruns a 2s video" },
    ]);
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: VALID,
      workDir: work,
      subsPath: subs,
      applySafeFixes: false,
    });
    const sub = report.inspectors.find((i) => i.inspectorId === "subtitle_quality");
    assert.ok(sub);
    assert.equal(sub!.status, "FAILED");
    assert.ok(
      sub!.findings.some((f) =>
        /cue_past_media|subtitle_timeline_failed|past_media/i.test(f.code + f.message)
      ),
      JSON.stringify(sub!.findings.map((f) => f.code))
    );
  });

  it("AUTO_FIX_SAFE clamps overrun subtitles (one defect + one correction)", async () => {
    resetCorrectionDedupeForTests();
    const work = path.join(FIX, "subs_fix");
    fs.mkdirSync(work, { recursive: true });
    const subs = path.join(work, "subs.srt");
    writeSrt(subs, [
      { start: "00:00:00,000", end: "00:00:01,000", text: "One" },
      { start: "00:00:01,000", end: "00:00:08,000", text: "Overrun cue to clamp" },
    ]);
    const before = analyzeSubtitlesCalibrated({
      subsPath: subs,
      workDir: work,
      mediaDurationSec: 2,
    });
    assert.equal(before.status, "FAILED");

    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: VALID,
      workDir: work,
      subsPath: subs,
      applySafeFixes: true,
      videoJobId: "m20-test-fix-1",
    });
    const fix = report.corrections.find(
      (c) =>
        c.mode === "AUTO_FIX_SAFE" &&
        c.executed &&
        (c.code === "cue_past_media_duration" || c.code === "subtitle_timeline_failed")
    );
    assert.ok(fix, `expected executed safe fix, got ${JSON.stringify(report.corrections)}`);
    assert.equal(fix!.success, true);
    assert.ok(fs.existsSync(subs + ".bak"), "backup written");

    const after = analyzeSubtitlesCalibrated({
      subsPath: subs,
      workDir: work,
      mediaDurationSec: 2,
    });
    assert.notEqual(after.status, "FAILED");
  });

  it("clampSubtitleCuesToMedia is idempotent on already-clamped file", () => {
    const work = path.join(FIX, "subs_idem");
    fs.mkdirSync(work, { recursive: true });
    const subs = path.join(work, "subs.srt");
    writeSrt(subs, [{ start: "00:00:00,000", end: "00:00:01,500", text: "ok" }]);
    const r1 = clampSubtitleCuesToMedia({ subsPath: subs, mediaDurationSec: 2 });
    assert.equal(r1.changed, false);
  });

  it("missing audio stream → audio FAILED (measured)", async () => {
    assert.ok(fs.existsSync(NO_AUDIO));
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: NO_AUDIO,
      applySafeFixes: false,
    });
    const audio = report.inspectors.find((i) => i.inspectorId === "audio_quality");
    assert.ok(audio);
    assert.equal(audio!.status, "FAILED");
    assert.ok(audio!.findings.some((f) => f.code === "missing_audio_stream"));
    assert.ok(audio!.evidence.some((e) => e.kind === "measured"));
  });

  it("black video produces visual heuristic/measured findings", async () => {
    assert.ok(fs.existsSync(BLACK));
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: BLACK,
      applySafeFixes: false,
    });
    const visual = report.inspectors.find((i) => i.inspectorId === "visual_quality");
    assert.ok(visual);
    assert.ok(
      visual!.status === "FAILED" || visual!.status === "PASSED_WITH_WARNINGS",
      visual!.status
    );
    assert.ok(
      visual!.findings.some((f) => /black|freeze|visual/i.test(f.code)),
      JSON.stringify(visual!.findings.map((f) => f.code))
    );
  });

  it("real M19 3D output exercises VirtualSceneInspector", async () => {
    assert.ok(fs.existsSync(M19_COPY), `missing ${M19_COPY} — copy from M19 demo`);
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: M19_COPY,
      sceneJsonPath: fs.existsSync(SCENE_COPY) ? SCENE_COPY : undefined,
      virtualStudio: true,
      applySafeFixes: false,
    });
    assert.equal(report.pathKind, "virtual_studio_3d");
    const vp = report.inspectors.find((i) => i.inspectorId === "virtual_scene");
    assert.ok(vp);
    assert.notEqual(vp!.status, "SKIPPED");
    const audio = report.inspectors.find((i) => i.inspectorId === "audio_quality");
    assert.ok(audio);
    // Silent VP demos skip audio
    assert.ok(audio!.status === "SKIPPED" || audio!.status === "PASSED" || audio!.status === "PASSED_WITH_WARNINGS");
  });

  it("cinematic inspector never claims measured cinema IQ", async () => {
    const core = new ProductionQualityIntelligenceCore();
    const report = await core.run({
      videoPath: VALID,
      storyboardJson: { shots: [{}, {}, {}, {}] },
      expectedDurationSec: 2,
    });
    const cin = report.inspectors.find((i) => i.inspectorId === "cinematic_quality");
    assert.ok(cin);
    assert.ok(cin!.limitations.some((l) => /SUBJECTIVE|heuristic/i.test(l)));
    assert.ok(
      cin!.findings.some((f) => f.evidence.some((e) => e.kind === "subjective" || e.kind === "heuristic"))
    );
  });
});
