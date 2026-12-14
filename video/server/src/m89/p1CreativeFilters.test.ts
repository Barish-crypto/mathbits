import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { getSharedM87Composer } from "../m87/index.js";
import type { M87ComposedExperience, M87ComposedScene } from "../m87/types.js";
import { M810UniversalExperienceCreator } from "../m810/index.js";
import { M811AutonomousCreatorService } from "../m811/autonomousCreator.js";
import { renderExperienceToMp4 } from "../m89/videoExporter.js";
import { buildP1CreativeDirection, buildP1SemanticUnderstanding } from "../p1/index.js";
import type { P1SceneDirection, P1VisualMedium } from "../p1/types.js";
import { buildP1CreativeFilters } from "./p1CreativeFilters.js";
import { buildSceneMotionGraphics } from "./motionGraphics.js";

function makeDirection(
  sceneIndex: number,
  visualMedium: P1VisualMedium,
  camera: string,
  lightingColor: string
): P1SceneDirection {
  return {
    sceneIndex,
    objective: "Test the P1 creative execution pass.",
    visualMedium,
    visualMetaphor: "A controlled test metaphor that is not used as a scientific claim.",
    camera,
    lightingColor,
    transition: "Cut",
    pacing: "Controlled test pacing.",
    rationale: "Created only to prove that renderer instructions change pixels.",
  };
}

function sceneInput(scene: M87ComposedScene, durationSec: number) {
  return {
    experience: {
      topic: "Merge Sort Algorithm",
      title: "Merge Sort Algorithm",
      domain: "computer_science",
      scenes: [],
    } as unknown as M87ComposedExperience,
    scene,
    sceneIndex: 0,
    totalScenes: 3,
    sceneDurationSec: durationSec,
    sceneStartOffsetSec: 0,
    totalDurationSec: durationSec * 3,
    width: 540,
    height: 960,
    fps: 10,
    metrics: [
      ["LEVEL", "INTERMEDIATE"],
      ["SCENES", "3"],
    ] as Array<[string, string]>,
    locale: "vi" as const,
  };
}

function renderScene(scene: M87ComposedScene, outFile: string): void {
  // CI load: 1s @10fps (10 frames) instead of 2s @30fps (60 frames) — PSNR
  // pixel-difference assertions are per-frame and unaffected.
  const graph = buildSceneMotionGraphics(sceneInput(scene, 1));
  const result = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-f",
      "lavfi",
      "-i",
      graph.lavfiSource,
      "-vf",
      graph.vf,
      "-t",
      "1",
      "-r",
      "10",
      "-pix_fmt",
      "yuv420p",
      outFile,
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
}

function psnrAverage(a: string, b: string): number {
  const result = spawnSync(
    "ffmpeg",
    [
      "-v",
      "info",
      "-i",
      a,
      "-i",
      b,
      "-filter_complex",
      "[0:v][1:v]psnr=stats_file=-",
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const text = `${result.stdout}\n${result.stderr}`;
  const values = [...text.matchAll(/psnr_avg:([\d.inf]+)/g)]
    .map((m) => m[1]!)
    .filter((v) => v !== "inf")
    .map(Number);
  assert.ok(values.length > 0, `Expected PSNR stats, got: ${text.slice(-1000)}`);
  return values.reduce((a, b) => a + b, 0) / values.length;
}

describe("M8.9 P1 creative execution", () => {
  it("1. Emits camera, lighting/color, and medium-accent filters for a populated P1 scene direction", async () => {
    const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm")!;
    const creative = buildP1CreativeDirection(semantic)!;
    const exp = await getSharedM87Composer().composeFromTopic({
      topic: "Merge Sort Algorithm",
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    const scene = structuredClone(exp.scenes[0]!);
    scene.creativeDirection = makeDirection(
      0,
      "algorithm_animation",
      "Slow macro push-in across the header fields.",
      "Warm amber with cyan accents.",
    );

    const filters = buildP1CreativeFilters(scene, 540, 960, 2, 30);
    assert.ok(filters.some((f) => f.startsWith("zoompan=")), "Expected a camera zoompan filter");
    assert.ok(filters.some((f) => f.includes("colorbalance=")), "Expected a color-balance filter");
    assert.ok(filters.some((f) => f.includes("0xf6b73c")), "Expected the algorithm_animation accent line");
  });

  it("2. Keeps legacy output filter-free when the scene has no creative direction", async () => {
    const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm")!;
    const creative = buildP1CreativeDirection(semantic)!;
    const exp = await getSharedM87Composer().composeFromTopic({
      topic: "Merge Sort Algorithm",
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    const scene = structuredClone(exp.scenes[0]!);
    scene.creativeDirection = undefined;

    const filters = buildP1CreativeFilters(scene, 540, 960, 2, 30);
    assert.deepEqual(filters, []);
  });

  it("3. Static/neutral/abstract direction produces no camera or color filters, only the medium accent", () => {
    const scene = {
      creativeDirection: makeDirection(
        0,
        "abstract_conceptual",
        "Static locked-off camera.",
        "Neutral studio light.",
      ),
    } as M87ComposedScene;

    const filters = buildP1CreativeFilters(scene, 540, 960, 2, 30);
    assert.ok(!filters.some((f) => f.startsWith("zoompan=")), "Expected no camera motion for static");
    assert.ok(!filters.some((f) => f.includes("colorbalance=")), "Expected no color shift for neutral");
    assert.ok(filters.some((f) => f.includes("0x7ee0ff")), "Expected the abstract_conceptual accent line");
  });

  it("4. Renders two otherwise identical scenes to different pixels when P1 camera/lighting/medium differ", async () => {
    const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm")!;
    const creative = buildP1CreativeDirection(semantic)!;
    const exp = await getSharedM87Composer().composeFromTopic({
      topic: "Merge Sort Algorithm",
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    const base = structuredClone(exp.scenes[0]!);

    const pushWarm = structuredClone(base);
    pushWarm.creativeDirection = makeDirection(
      0,
      "algorithm_animation",
      "Slow macro push-in across the header fields.",
      "Warm amber with cyan accents.",
    );
    const staticNeutral = structuredClone(base);
    staticNeutral.creativeDirection = makeDirection(
      0,
      "abstract_conceptual",
      "Static locked-off camera.",
      "Neutral studio light.",
    );

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p11-render-"));
    const a = path.join(dir, "a.mp4");
    const b = path.join(dir, "b.mp4");
    try {
      renderScene(pushWarm, a);
      renderScene(staticNeutral, b);
      const avg = psnrAverage(a, b);
      assert.ok(
        avg < 35,
        `Expected P1 creative instructions to produce a clear pixel difference, got PSNR ${avg}`,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("5. Medium-only changes alter the rendered frame through the medium-specific accent line", async () => {
    const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm")!;
    const creative = buildP1CreativeDirection(semantic)!;
    const exp = await getSharedM87Composer().composeFromTopic({
      topic: "Merge Sort Algorithm",
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    const base = structuredClone(exp.scenes[0]!);

    const algorithm = structuredClone(base);
    algorithm.creativeDirection = makeDirection(
      0,
      "algorithm_animation",
      "Static locked-off camera.",
      "Neutral studio light.",
    );
    const abstract = structuredClone(base);
    abstract.creativeDirection = makeDirection(
      0,
      "abstract_conceptual",
      "Static locked-off camera.",
      "Neutral studio light.",
    );

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p11-medium-"));
    const a = path.join(dir, "algorithm.mp4");
    const b = path.join(dir, "abstract.mp4");
    try {
      renderScene(algorithm, a);
      renderScene(abstract, b);
      const avg = psnrAverage(a, b);
      assert.ok(
        avg < 60,
        `Expected the medium accent to change pixels, got PSNR ${avg}`,
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("6. Orbit camera renders with a valid sin-based expression", async () => {
    const semantic = buildP1SemanticUnderstanding("Merge Sort Algorithm")!;
    const creative = buildP1CreativeDirection(semantic)!;
    const exp = await getSharedM87Composer().composeFromTopic({
      topic: "Merge Sort Algorithm",
      audienceLevel: "intermediate",
      creativeDirection: creative,
    });
    const scene = structuredClone(exp.scenes[0]!);
    scene.creativeDirection = makeDirection(
      0,
      "algorithm_animation",
      "Slow orbit around the input layer; lateral tracking along synapses.",
      "Cool cyan edges with warm bias accent.",
    );

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "p11-orbit-"));
    const out = path.join(dir, "orbit.mp4");
    try {
      renderScene(scene, out);
      assert.ok(fs.existsSync(out), "Expected an orbit render");
      const graph = buildSceneMotionGraphics(sceneInput(scene, 1));
      assert.ok(
        graph.vf.includes("sin(3.14159265*on/"),
        "Expected a valid sin-based orbit expression",
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("7. M8.9 exporter applies P1 filters end to end (treatment vs neutral baseline)", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "p11-exporter-"));
    const m810 = new M810UniversalExperienceCreator({ storeDir: path.join(root, "m810") });
    const service = new M811AutonomousCreatorService({ storeDir: path.join(root, "m811"), m810Creator: m810 });
    const res = await service.triggerAutonomousCreate({
      tenantId: "tenant-p11-exporter",
      ownerId: "tenant-p11-exporter",
      topic: "Merge Sort Algorithm",
      async: false,
      produceVideo: false,
      durationTargetSec: 21,
      sceneCount: 3,
      audioMode: "music_only",
    });
    const m810Job = m810.getJob(res.job.m810JobId!, { id: "tenant-p11-exporter", role: "owner" });
    const exp = m810Job!.experience!;
    const creative = res.job.p1CreativeDirection!;
    const build = (mode: "base" | "treat") => {
      const experience = structuredClone(exp);
      experience.creativeDirection = creative;
      experience.scenes = exp.scenes.map((scene, index) => ({
        ...scene,
        creativeDirection: makeDirection(
          index,
          scene.creativeDirection!.visualMedium,
          mode === "treat"
            ? "Slow macro push-in across the header fields."
            : "Static locked-off camera.",
          mode === "treat"
            ? "Warm amber with cyan accents."
            : "Neutral studio light.",
        ),
      }));
      return experience;
    };
    // CI load: 360x640@15 instead of 540x960@30 (~4.5x fewer frame-pixels,
    // x2 renders); P1 sidecar/PSNR assertions below are size-independent.
    const options = {
      width: 360,
      height: 640,
      fps: 15,
      bitrateKbps: 1200,
      includeAudio: false,
      includeSubtitles: false,
      includeQualityReport: false,
      targetDurationSec: 6,
      acknowledgeWarnings: true,
      maxArtifactBytes: 100 * 1024 * 1024,
      timeoutMs: 120000,
    };
    try {
      const base = await renderExperienceToMp4({
        experience: build("base"),
        outputDir: path.join(root, "base"),
        options,
      });
      const treat = await renderExperienceToMp4({
        experience: build("treat"),
        outputDir: path.join(root, "treat"),
        options,
      });
      const reportPath = treat.p1ExecutionReportPath ?? path.join(root, "treat", "p1_execution_report.json");
      assert.ok(fs.existsSync(reportPath), "Expected P1 execution report sidecar");
      const report = JSON.parse(fs.readFileSync(reportPath, "utf8")) as {
        scenes: Array<{ fields: Array<{ field: string; status: string }> }>;
      };
      const accentRow = report.scenes
        .flatMap((scene: { fields: Array<{ field: string; status: string; outputEvidence?: string }> }) => scene.fields)
        .find((f) => f.field === "medium.accent");
      assert.ok(accentRow, "Expected medium.accent in the export sidecar");
      assert.equal(
        accentRow.status,
        "VERIFIED",
        `Expected medium.accent VERIFIED with frame evidence, got ${accentRow.status}`
      );
      assert.ok(accentRow.outputEvidence, "Expected medium.accent output evidence in the sidecar");
      const avg = psnrAverage(treat.mp4Path, base.mp4Path);
      assert.ok(
        avg < 35,
        `Expected the M8.9 exporter to apply P1 filters, got mean PSNR ${avg}`,
      );
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});