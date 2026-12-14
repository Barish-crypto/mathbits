import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { getSharedM87Composer } from "../m87/index.js";
import type { M87ComposedExperience } from "../m87/types.js";
import { buildP1CreativeDirection, buildP1SemanticUnderstanding } from "../p1/index.js";
import type { P1SceneDirection, P1VisualMedium } from "../p1/types.js";
import { renderExperienceToMp4, validateExportedMp4 } from "./videoExporter.js";

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "P1.3 failure-injection test",
    visualMedium,
    visualMetaphor: "A controlled test metaphor that is not a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Even.",
    rationale: "Used only to exercise failure and fallback reporting.",
  };
}

async function buildExperience(): Promise<M87ComposedExperience> {
  const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm");
  assert.ok(semantic, "expected P1 semantic understanding for Merge Sort");
  const creative = buildP1CreativeDirection(semantic)!;
  const experience = await getSharedM87Composer().composeFromTopic({
    topic: "Merge Sort Algorithm",
    audienceLevel: "intermediate",
    creativeDirection: creative,
  });
  experience.creativeDirection = creative;
  experience.scenes = experience.scenes.map((scene, index) => ({
    ...scene,
    creativeDirection: makeDirection(
      index,
      scene.creativeDirection!.visualMedium,
      index === 0 ? "Slow macro push-in across the header fields." : "Static locked-off camera.",
      index === 0 ? "Warm amber." : "Neutral studio light."
    ),
  }));
  return experience;
}

const OPTIONS = {
  width: 360,
  height: 640,
  fps: 24,
  bitrateKbps: 1200,
  includeAudio: false,
  includeSubtitles: false,
  includeQualityReport: false,
  targetDurationSec: 8,
  acknowledgeWarnings: true,
  maxArtifactBytes: 100 * 1024 * 1024,
  timeoutMs: 120_000,
} as const;

function tempRoot(label: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), `p13-fail-${label}-`));
}

function withFilter(args: string[], filter: string): string[] {
  const copy = [...args];
  // Layout: 0 -y, 1 -f, 2 lavfi, 3 -i, 4 lavfi source, 5 -vf, 6 filter, 7+ codec args.
  copy[6] = filter;
  return copy;
}

function withMissingInput(args: string[]): string[] {
  const copy = [...args];
  copy[3] = "/nonexistent-p13-input.mp4";
  return copy;
}

function tempDirsCleaned(outputDir: string): boolean {
  if (!fs.existsSync(outputDir)) return true;
  return fs.readdirSync(outputDir).every((entry) => !entry.startsWith("_tmp_video_"));
}

function readSidecar(outputDir: string): any {
  const reportPath = path.join(outputDir, "p1_execution_report.json");
  assert.ok(fs.existsSync(reportPath), "expected P1 execution sidecar");
  return JSON.parse(fs.readFileSync(reportPath, "utf8"));
}

describe("P1.3 failure injection and fallback integrity", () => {
  it("invalid FFmpeg filter in primary and fallback fails the export, writes no sidecar, and cleans temp files", async () => {
    const root = tempRoot("invalid-filter");
    const outputDir = path.join(root, "out");
    try {
      await assert.rejects(
        renderExperienceToMp4({
          experience: await buildExperience(),
          outputDir,
          options: OPTIONS,
          testHooks: {
            sceneSegmentArgs: (args, ctx) => (ctx.sceneIndex === 0 ? withFilter(args, "definitely_invalid_filter=1") : args),
            sceneFallbackArgs: (args, ctx) => (ctx.sceneIndex === 0 ? withFilter(args, "definitely_invalid_filter=1") : args),
          },
        }),
        /SCENE_RENDER_FAILED: scene 0/
      );
      assert.equal(fs.existsSync(path.join(outputDir, "p1_execution_report.json")), false);
      assert.equal(tempDirsCleaned(outputDir), true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("FFmpeg process failure in primary and fallback fails hard, writes no sidecar, and cleans temp files", async () => {
    const root = tempRoot("process-failure");
    const outputDir = path.join(root, "out");
    try {
      await assert.rejects(
        renderExperienceToMp4({
          experience: await buildExperience(),
          outputDir,
          options: OPTIONS,
          testHooks: {
            sceneSegmentArgs: (args, ctx) => (ctx.sceneIndex === 0 ? withMissingInput(args) : args),
            sceneFallbackArgs: (args, ctx) => (ctx.sceneIndex === 0 ? withMissingInput(args) : args),
          },
        }),
        /SCENE_RENDER_FAILED: scene 0/
      );
      assert.equal(fs.existsSync(path.join(outputDir, "p1_execution_report.json")), false);
      assert.equal(tempDirsCleaned(outputDir), true);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("partial scene failure with a successful fallback is reported explicitly and the export still succeeds", async () => {
    const root = tempRoot("fallback-success");
    const outputDir = path.join(root, "out");
    try {
      const out = await renderExperienceToMp4({
        experience: await buildExperience(),
        outputDir,
        options: OPTIONS,
        testHooks: {
          // Primary scene 0 gets an invalid filter; the P1-free fallback is allowed to succeed.
          sceneSegmentArgs: (args, ctx) => (ctx.sceneIndex === 0 ? withFilter(args, "definitely_invalid_filter=1") : args),
        },
      });
      assert.ok(fs.existsSync(out.mp4Path), "final MP4 should exist when fallback succeeds");
      assert.ok(out.p1ExecutionReportPath, "sidecar should be written");
      const report = readSidecar(outputDir);
      const scene0 = report.scenes[0];
      assert.equal(scene0.renderPath, "fallback");
      assert.match(scene0.primaryRenderFailed ?? "", /definitely_invalid_filter/);
      assert.equal(scene0.fallbackRenderSucceeded, true);
      assert.equal(scene0.finalExportSucceeded, true);
      for (const field of ["cameraMovement", "lighting", "medium.accent"]) {
        const row = scene0.fields.find((f: any) => f.field === field);
        assert.equal(row.status, "FAILED");
        assert.equal(row.failureStage, "primary_scene_render");
      }
      assert.equal(report.scenes[1].renderPath, "primary");
      assert.equal(report.verification.overallStatus, "PARTIAL");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("sidecar write failure is explicit and never reported as a successful report", async () => {
    const root = tempRoot("sidecar-failure");
    const outputDir = path.join(root, "out");
    try {
      const out = await renderExperienceToMp4({
        experience: await buildExperience(),
        outputDir,
        options: OPTIONS,
        testHooks: {
          writeExecutionReport: () => {
            throw new Error("injected sidecar write failure");
          },
        },
      });
      assert.ok(fs.existsSync(out.mp4Path), "MP4 should remain valid when only the sidecar write fails");
      assert.equal(out.p1ExecutionReportPath, undefined);
      assert.equal(out.p1VerificationSummary?.sidecarWriteFailed, true);
      assert.match(out.p1VerificationSummary?.sidecarWriteError ?? "", /injected sidecar write failure/);
      assert.equal(fs.existsSync(path.join(outputDir, "p1_execution_report.json")), false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("missing and empty MP4 outputs validate as invalid, never successful", async () => {
    const root = tempRoot("validate-output");
    try {
      const missing = path.join(root, "missing.mp4");
      const missingResult = await validateExportedMp4({
        mp4Path: missing,
        expectedWidth: 360,
        expectedHeight: 640,
        expectedDurationSec: 8,
        expectAudio: false,
      });
      assert.equal(missingResult.valid, false);
      assert.ok(missingResult.checksFailed.some((c) => /does not exist/i.test(c)));

      const empty = path.join(root, "empty.mp4");
      fs.writeFileSync(empty, "");
      let emptyValid = true;
      try {
        emptyValid = (await validateExportedMp4({
          mp4Path: empty,
          expectedWidth: 360,
          expectedHeight: 640,
          expectedDurationSec: 8,
          expectAudio: false,
        })).valid;
      } catch {
        emptyValid = false;
      }
      assert.equal(emptyValid, false);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it("unsupported creative instructions stay UNSUPPORTED and never receive VERIFIED", async () => {
    const root = tempRoot("unsupported");
    const outputDir = path.join(root, "out");
    try {
      const experience = await buildExperience();
      experience.scenes = experience.scenes.map((scene, index) => ({
        ...scene,
        creativeDirection: makeDirection(
          index,
          scene.creativeDirection!.visualMedium,
          "Handheld dolly through 3D space.",
          index === 0 ? "Warm amber." : "Neutral studio light."
        ),
      }));
      const out = await renderExperienceToMp4({
        experience,
        outputDir,
        options: OPTIONS,
        // Default light mode: one P1-free reference per scene, no leave-one-out renders.
      });
      assert.ok(out.p1ExecutionReportPath);
      const report = readSidecar(outputDir);
      const scene0 = report.scenes[0];
      const camera = scene0.fields.find((f: any) => f.field === "cameraMovement");
      assert.equal(camera.status, "UNSUPPORTED");
      assert.notEqual(camera.status, "VERIFIED");
      assert.match(camera.failureReason ?? "", /Unsupported camera/);
      assert.equal(scene0.fields.find((f: any) => f.field === "lighting").status, "VERIFIED");
      assert.equal(scene0.fields.find((f: any) => f.field === "medium.accent").status, "VERIFIED");
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});