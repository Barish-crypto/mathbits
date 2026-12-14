import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import {
  analyzeFrame,
  compareFrames,
  extractMp4FrameRaw,
  renderReferenceRaw,
  verifyP1Frames,
} from "./p1FrameVerification.js";
import type { P1CreativeFilterAnalysis } from "./p1CreativeFilters.js";
import type { P1ReferenceFrame } from "./p1FrameVerification.js";

const W = 120;
const H = 160;
const FPS = 10;
const DUR = 2;
const SRC = `smptebars=size=${W}x${H}:rate=${FPS}:duration=${DUR}`;
const CAM = `zoompan=z='1+0.05*min(1,on/20)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${FPS}`;
const WARM = `colorbalance=rs=0.06:gs=0.01:bs=-0.05:rm=0.06:gm=0.01:bm=-0.05:rh=0.06:gh=0.01:bh=-0.05,eq=contrast=1.02:saturation=1.04`;
const COOL = `colorbalance=rs=-0.03:gs=0.01:bs=0.05:rm=-0.03:gm=0.01:bm=0.05:rh=-0.03:gh=0.01:bh=0.05,eq=contrast=1.02:saturation=1.04`;
const ACCENT = `drawbox=x=0:y=0:w=${W}:h=4:color=0xf6b73c@0.95:t=fill`;

const WARM_SHIFT = { rs: 0.06, gs: 0.01, bs: -0.05 };

function runMp4(root: string, name: string, vf: string): string {
  const out = path.join(root, name);
  const args = ["-y", "-v", "error", "-f", "lavfi", "-i", SRC];
  if (vf) args.push("-vf", vf);
  args.push("-r", String(FPS), "-t", String(DUR), "-c:v", "libx264", "-pix_fmt", "yuv420p", out);
  const result = spawnSync("ffmpeg", args, { encoding: "utf8" });
  assert.equal(result.status, 0, `${name}: ${result.stderr}`);
  return out;
}

function runRaw(root: string, name: string, vf: string): string {
  const out = path.join(root, name);
  fs.writeFileSync(out, renderReferenceRaw({ lavfiSource: SRC, vf, localTimeSec: 1, width: W, height: H }));
  return out;
}

interface ScenarioOptions {
  final: string[];
  cameraFilter: string;
  lightingInFinal: string;
  lightingDeclared: string;
  colorShift: { rs: number; gs: number; bs: number };
  mediumFilter: string;
}

function buildScenario(root: string, opts: ScenarioOptions): {
  mp4Path: string;
  analyses: P1CreativeFilterAnalysis[];
  references: P1ReferenceFrame[];
} {
  const mp4Path = runMp4(root, "final.mp4", opts.final.join(","));
  // When a channel is absent from the final render, its leave-one-out reference
  // is the final frame itself, so a missing channel produces exactly zero diff.
  const writeRef = (fileName: string, vf: string, missing: boolean): string => {
    const out = path.join(root, fileName);
    fs.writeFileSync(
      out,
      missing
        ? extractMp4FrameRaw(mp4Path, 1, W, H)
        : renderReferenceRaw({ lavfiSource: SRC, vf, localTimeSec: 1, width: W, height: H })
    );
    return out;
  };
  const noCamera = writeRef("noCamera.rgb", opts.final.filter((f) => f !== opts.cameraFilter).join(","), !opts.final.includes(opts.cameraFilter));
  const noLighting = writeRef("noLighting.rgb", opts.final.filter((f) => f !== opts.lightingInFinal).join(","), !opts.final.includes(opts.lightingInFinal));
  const noMedium = writeRef("noMedium.rgb", opts.final.filter((f) => f !== opts.mediumFilter).join(","), !opts.final.includes(opts.mediumFilter));
  const base = writeRef("base.rgb", "", false);
  const references: P1ReferenceFrame[] = [
    { sceneIndex: 0, variant: "base", localTimeSec: 1, width: W, height: H, filePath: base },
    { sceneIndex: 0, variant: "noCamera", localTimeSec: 1, width: W, height: H, filePath: noCamera },
    { sceneIndex: 0, variant: "noLighting", localTimeSec: 1, width: W, height: H, filePath: noLighting },
    { sceneIndex: 0, variant: "noMedium", localTimeSec: 1, width: W, height: H, filePath: noMedium },
  ];
  const analyses: P1CreativeFilterAnalysis[] = [
    {
      camera: { supported: true, operation: "push-in", filter: opts.cameraFilter },
      lighting: {
        supported: true,
        operation: "warm",
        filter: opts.lightingDeclared,
        colorShift: opts.colorShift,
      },
      medium: { supported: true, operation: "4px accent", filter: opts.mediumFilter },
      filters: opts.final,
    },
  ];
  return { mp4Path, analyses, references };
}

function verify(root: string, opts: ScenarioOptions, mode: "light" | "deep" = "deep") {
  const { mp4Path, analyses, references } = buildScenario(root, opts);
  return verifyP1Frames({
    mp4Path,
    sceneDurations: [DUR],
    sceneStartOffsets: [0],
    fps: FPS,
    width: W,
    height: H,
    analyses,
    sceneHasDirection: [true],
    references,
    mode,
  });
}

function field(summary: ReturnType<typeof verify>, name: string) {
  const found = summary.scenes[0]!.fields.find((f) => f.field === name);
  assert.ok(found, `missing field ${name}`);
  return found!;
}

describe("P1.3 export-level frame verification", () => {
  it("deep mode PASSes camera, lighting, and a 4px accent with real pixel evidence", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-pass-"));
    try {
      const summary = verify(root, {
        final: [CAM, WARM, ACCENT],
        cameraFilter: CAM,
        lightingInFinal: WARM,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      assert.equal(summary.overallStatus, "PASS");
      assert.equal(field(summary, "cameraMovement").status, "PASS");
      assert.equal(field(summary, "lighting").status, "PASS");
      assert.equal(field(summary, "medium.accent").status, "PASS");
      const cameraEvidence = field(summary, "cameraMovement").evidence as Record<string, number>;
      assert.ok(cameraEvidence.meanAbsDiff >= 0.35, `camera motion too small: ${cameraEvidence.meanAbsDiff}`);
      const accentEvidence = field(summary, "medium.accent").evidence as Record<string, number>;
      assert.ok(accentEvidence.topStripMeanDiff >= 20);
      assert.ok(accentEvidence.restMeanDiff <= 6, `accent leaked into unrelated regions: ${accentEvidence.restMeanDiff}`);
      assert.match(String(field(summary, "medium.accent").method), /deep_leave_one_out/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("deep mode FAILs a static camera when movement was declared (never VERIFIED)", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-static-cam-"));
    try {
      // Final has no zoompan, but the analysis declares a push-in.
      const summary = verify(root, {
        final: [WARM, ACCENT],
        cameraFilter: CAM,
        lightingInFinal: WARM,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      assert.equal(summary.overallStatus, "FAIL");
      assert.equal(field(summary, "cameraMovement").status, "FAIL");
      assert.equal(field(summary, "cameraMovement").failureStage, "output_verification");
      assert.match(field(summary, "cameraMovement").failureReason ?? "", /Static output detected|no measurable movement|static across sampled timestamps/);
      assert.notEqual(field(summary, "cameraMovement").status, "PASS");
      // The other channels are genuinely applied in this fixture.
      assert.equal(field(summary, "lighting").status, "PASS");
      assert.equal(field(summary, "medium.accent").status, "PASS");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("deep mode FAILs a declared accent that was not rendered", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-no-accent-"));
    try {
      const summary = verify(root, {
        final: [CAM, WARM],
        cameraFilter: CAM,
        lightingInFinal: WARM,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      assert.equal(summary.overallStatus, "FAIL");
      assert.equal(field(summary, "medium.accent").status, "FAIL");
      assert.match(field(summary, "medium.accent").failureReason ?? "", /Accent line not detected|top 4px strip does not differ/);
      assert.notEqual(field(summary, "medium.accent").status, "PASS");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("deep mode FAILs an opposite lighting direction instead of promoting it", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-warm-actual-cool-"));
    try {
      const summary = verify(root, {
        final: [CAM, COOL, ACCENT],
        cameraFilter: CAM,
        lightingInFinal: COOL,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      assert.equal(summary.overallStatus, "FAIL");
      assert.equal(field(summary, "lighting").status, "FAIL");
      assert.match(field(summary, "lighting").failureReason ?? "", /do not match the expected direction/);
      assert.notEqual(field(summary, "lighting").status, "PASS");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("light mode PASSes using the MP4 plus one P1-free reference frame per scene", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-light-"));
    try {
      const summary = verify(
        root,
        {
          final: [CAM, WARM, ACCENT],
          cameraFilter: CAM,
          lightingInFinal: WARM,
          lightingDeclared: WARM,
          colorShift: WARM_SHIFT,
          mediumFilter: ACCENT,
        },
        "light"
      );
      assert.equal(summary.overallStatus, "PASS");
      assert.equal(field(summary, "cameraMovement").status, "PASS");
      assert.equal(field(summary, "lighting").status, "PASS");
      assert.equal(field(summary, "medium.accent").status, "PASS");
      assert.match(field(summary, "cameraMovement").method, /light_multitimestamp/);
      assert.match(field(summary, "medium.accent").method, /light_accent/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("light mode FAILs a static camera measured from the MP4 itself", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-light-static-"));
    try {
      const summary = verify(
        root,
        {
          final: [WARM, ACCENT],
          cameraFilter: CAM,
          lightingInFinal: WARM,
          lightingDeclared: WARM,
          colorShift: WARM_SHIFT,
          mediumFilter: ACCENT,
        },
        "light"
      );
      assert.equal(summary.overallStatus, "FAIL");
      assert.equal(field(summary, "cameraMovement").status, "FAIL");
      assert.match(field(summary, "cameraMovement").failureReason ?? "", /Static output detected|no measurable movement|static across sampled timestamps/);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports UNAVAILABLE (never PASS) when deep references are missing", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-unavailable-"));
    try {
      const { mp4Path, analyses } = buildScenario(root, {
        final: [CAM, WARM, ACCENT],
        cameraFilter: CAM,
        lightingInFinal: WARM,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      const summary = verifyP1Frames({
        mp4Path,
        sceneDurations: [DUR],
        sceneStartOffsets: [0],
        fps: FPS,
        width: W,
        height: H,
        analyses,
        sceneHasDirection: [true],
        references: [],
        mode: "deep",
      });
      assert.equal(summary.overallStatus, "PARTIAL");
      for (const f of summary.scenes[0]!.fields) {
        assert.equal(f.status, "UNAVAILABLE");
        assert.equal(f.failureStage, "reference_generation");
        assert.notEqual(f.status, "PASS");
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("reports UNAVAILABLE (never VERIFIED) when frame extraction fails", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-missing-mp4-"));
    try {
      const { analyses, references } = buildScenario(root, {
        final: [CAM, WARM, ACCENT],
        cameraFilter: CAM,
        lightingInFinal: WARM,
        lightingDeclared: WARM,
        colorShift: WARM_SHIFT,
        mediumFilter: ACCENT,
      });
      const summary = verifyP1Frames({
        mp4Path: path.join(root, "does-not-exist.mp4"),
        sceneDurations: [DUR],
        sceneStartOffsets: [0],
        fps: FPS,
        width: W,
        height: H,
        analyses,
        sceneHasDirection: [true],
        references,
        mode: "deep",
      });
      assert.equal(summary.overallStatus, "PARTIAL");
      for (const f of summary.scenes[0]!.fields) {
        assert.equal(f.status, "UNAVAILABLE");
        assert.equal(f.failureStage, "frame_extraction");
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("marks unsupported/no-op channels NOT_APPLICABLE instead of PASS or FAILED", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p13-verify-na-"));
    try {
      const summary = verifyP1Frames({
        mp4Path: path.join(root, "unused.mp4"),
        sceneDurations: [DUR],
        sceneStartOffsets: [0],
        fps: FPS,
        width: W,
        height: H,
        analyses: [
          {
            camera: { supported: false, operation: "none", filter: null, reason: "Unsupported camera instruction." },
            lighting: { supported: true, operation: "none (neutral lighting)", filter: null },
            medium: { supported: true, operation: "none (static)", filter: null },
            filters: [],
          },
        ],
        sceneHasDirection: [true],
        references: [],
        mode: "deep",
      });
      assert.equal(summary.overallStatus, "NOT_APPLICABLE");
      assert.equal(field(summary, "cameraMovement").status, "NOT_APPLICABLE");
      assert.equal(field(summary, "lighting").status, "NOT_APPLICABLE");
      assert.equal(field(summary, "medium.accent").status, "NOT_APPLICABLE");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("compareFrames and analyzeFrame detect real differences and hashes", () => {
    const width = 16;
    const height = 16;
    const a = Buffer.alloc(width * height * 3, 10);
    const b = Buffer.alloc(width * height * 3, 250);
    const statsA = analyzeFrame(a, width, height);
    const statsB = analyzeFrame(b, width, height);
    assert.notEqual(statsA.sha256, statsB.sha256);
    const diff = compareFrames(a, b, width, height);
    assert.ok(diff.meanAbsDiff > 100, `expected a large mean diff, got ${diff.meanAbsDiff}`);
    assert.ok(diff.maxAbsDiff > 200);
    assert.ok(diff.rowMeanDiff[0]! > 100);
    const same = compareFrames(a, a, width, height);
    assert.equal(same.meanAbsDiff, 0);
    assert.equal(same.maxAbsDiff, 0);
  });
});