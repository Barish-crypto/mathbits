/**
 * M4.4 Phase L — Comprehensive Unit, Integration, Determinism & Rendering Test Suite.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { mathematicsPlugin } from "../domains/plugins/mathematics.js";
import { physicsPlugin } from "../domains/plugins/physics.js";
import { biologyPlugin } from "../domains/plugins/biology.js";
import { chemistryPlugin } from "../domains/plugins/chemistry.js";
import { M43TopicToVideoOrchestrator } from "../m43/orchestrator.js";
import { M44AssetManager, sha256Buffer, stableAssetId } from "./assetManager.js";
import { buildCamera2DTracks, buildSevenBeatSegments, selectVisualComposition } from "./cameraDirector.js";
import {
  checkSafeZoneContainment,
  computeSafeZones,
  contrastRatioHex,
  detectLabelCollisions,
  dimensionsForAspectRatio,
  getDomainTheme,
} from "./designSystem.js";
import { CanvasBuffer, render2DNodesToBuffer, renderSceneToSvg, sampleCubicBezier } from "./engine2d.js";
import {
  createCubeMesh,
  createCylinderMesh,
  createMechanicalGearMesh,
  createPlaneMesh,
  createPlanetaryBodyMesh,
  createSphereMesh,
  createVectorArrow3D,
  createWaterMoleculeMesh,
  renderScene3DToBuffer,
  validateScene3D,
  vec3,
} from "./engine3d.js";
import { runM44VisualAndScientificQc } from "./qualityIntegration.js";
import { rasterizeEvaluatedFrame, renderM44SceneToMp4 } from "./renderer.js";
import { applyEasing, evaluateSceneAt, samplePolylineAt, sampleTrack, validateSceneGraph } from "./sceneGraph.js";
import { buildScientificMotionScene, verifyScientificMotionSync } from "./scientificMotion.js";
import type { M44Scene3D, M44SceneGraph } from "./types.js";

function makeMinimalScene(): M44SceneGraph {
  return {
    version: "m4.4",
    sceneId: "test-scene",
    seed: 1,
    durationSec: 10,
    fps: 30,
    width: 1080,
    height: 1920,
    aspectRatio: "vertical_9x16",
    coordinateSystem: "screen_top_left_y_down",
    backgroundTop: "#061124",
    backgroundBottom: "#0c1e3a",
    camera2D: { x: 0, y: 0, zoom: 1, rotationDeg: 0, shotType: "wide", move: "static" },
    materials: {
      m1: { id: "m1", fill: "#38bdf8", stroke: "#ffffff", strokeWidth: 3 },
    },
    lights: [],
    nodes: [
      {
        id: "parent",
        name: "Parent Group",
        parentId: null,
        kind: "group",
        layer: 1,
        depth: 0,
        visible: true,
        opacity: 0.8,
        transform: { x: 100, y: 200, rotationDeg: 90, scaleX: 2, scaleY: 2 },
      },
      {
        id: "child",
        name: "Child Circle",
        parentId: "parent",
        kind: "primitive2d",
        layer: 2,
        depth: 0,
        visible: true,
        opacity: 0.5,
        transform: { x: 10, y: 0, rotationDeg: 15, scaleX: 1, scaleY: 1 },
        materialId: "m1",
        primitive: { kind: "circle", radius: 20 },
      },
    ],
    tracks: [
      {
        id: "tr-x",
        targetId: "parent",
        property: "x",
        keyframes: [
          { tSec: 0, value: 100, easing: "linear" },
          { tSec: 10, value: 300, easing: "easeInOutQuad" },
        ],
      },
    ],
    effects: [],
    segments: [
      {
        segmentId: "s1",
        beat: "introduce_question",
        startSec: 0,
        endSec: 10,
        shotType: "wide",
        cameraMove: "static",
        title: "Test",
        subtitle: "Sub",
        transitionIn: { kind: "fade", durationSec: 1 },
        transitionOut: { kind: "fade", durationSec: 1 },
      },
    ],
    audioRefs: [],
    scientificBinding: {
      domainId: "mathematics",
      conceptId: "quadratic_function",
      modelTitle: "Test",
      assumptions: ["a"],
      simplificationDisclaimer: "note",
      isConceptualIllustration: false,
      units: {},
      stateIds: ["s0"],
    },
  };
}

describe("M4.4 Phase B — Scene Graph, Hierarchy, Keyframes, Easing & Transitions", () => {
  it("validates well-formed scene graphs and rejects cycles, duplicates, and bad keyframes", () => {
    const okScene = makeMinimalScene();
    assert.equal(validateSceneGraph(okScene).ok, true);

    const cycleScene = makeMinimalScene();
    cycleScene.nodes[0]!.parentId = "child";
    const cycleRes = validateSceneGraph(cycleScene);
    assert.equal(cycleRes.ok, false);
    assert.ok(cycleRes.issues.some((i) => i.code === "SG_CYCLE"));

    const dupScene = makeMinimalScene();
    dupScene.nodes.push({ ...dupScene.nodes[1]! });
    assert.ok(validateSceneGraph(dupScene).issues.some((i) => i.code === "SG_DUP_ID"));

    const badKf = makeMinimalScene();
    badKf.tracks[0]!.keyframes = [
      { tSec: 5, value: 1 },
      { tSec: 2, value: 2 },
    ];
    assert.ok(validateSceneGraph(badKf).issues.some((i) => i.code === "SG_KF_ORDER"));
  });

  it("computes hierarchical world transforms, opacity inheritance, and fade transitions accurately", () => {
    const scene = makeMinimalScene();
    // At t=0: parent at (100,200) rot=90deg scale=2, child local (10,0) -> rotated 90deg = (0, 20) -> world (100, 220)
    const ev0 = evaluateSceneAt(scene, 0);
    const child0 = ev0.nodes.find((n) => n.node.id === "child")!;
    assert.ok(Math.abs(child0.worldX - 100) < 1e-6);
    assert.ok(Math.abs(child0.worldY - 220) < 1e-6);
    assert.equal(child0.worldRotationDeg, 105);
    assert.ok(Math.abs(child0.effectiveOpacity - 0.4) < 1e-6);
    assert.equal(ev0.transitionAlpha, 0);

    // At t=0.5s: fade-in halfway -> transitionAlpha=0.5; at t=5s -> midpoint x=200 & alpha=1
    assert.ok(Math.abs(evaluateSceneAt(scene, 0.5).transitionAlpha - 0.5) < 1e-6);
    const evMid = evaluateSceneAt(scene, 5);
    const parentMid = evMid.nodes.find((n) => n.node.id === "parent")!;
    assert.ok(Math.abs(parentMid.worldX - 200) < 1e-6);
    assert.equal(evMid.transitionAlpha, 1);
  });

  it("supports easing curves, keyframe sampling, and path-following interpolation", () => {
    for (const name of [
      "linear",
      "easeInQuad",
      "easeOutQuad",
      "easeInOutQuad",
      "easeInCubic",
      "easeOutCubic",
      "easeInOutCubic",
      "easeOutBack",
      "springSmooth",
    ] as const) {
      assert.ok(Math.abs(applyEasing(name, 0)) < 1e-3);
      assert.ok(Math.abs(applyEasing(name, 1) - 1) < 1e-3);
    }
    const sampled = sampleTrack(
      [
        { tSec: 0, value: 10 },
        { tSec: 4, value: 50, easing: "linear" },
      ],
      2
    );
    assert.equal(sampled, 30);

    const pt = samplePolylineAt(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      0.5
    );
    assert.ok(Math.abs(pt.x - 100) < 1e-6 && Math.abs(pt.y - 0) < 1e-6);
  });
});

describe("M4.4 Phase C & G — 2D Motion Graphics, SVG Export & Visual Design System", () => {
  it("supports 9:16, 16:9, 1:1 safe zones, domain themes, WCAG contrast, and collision checks", () => {
    assert.deepEqual(dimensionsForAspectRatio("vertical_9x16"), { width: 1080, height: 1920 });
    assert.deepEqual(dimensionsForAspectRatio("landscape_16x9"), { width: 1920, height: 1080 });
    assert.deepEqual(dimensionsForAspectRatio("square_1x1"), { width: 1080, height: 1080 });

    const z = computeSafeZones(1080, 1920);
    assert.equal(checkSafeZoneContainment(z.visualStage, z).ok, true);
    assert.equal(checkSafeZoneContainment(z.subtitleZone, z, false).ok, false);

    const hits = detectLabelCollisions([
      { id: "a", text: "A", rect: { x: 10, y: 10, w: 100, h: 40 } },
      { id: "b", text: "B", rect: { x: 80, y: 20, w: 100, h: 40 } },
    ]);
    assert.equal(hits.length, 1);

    // Every domain theme must meet >= 7:1 primary text contrast on panel fill
    for (const dom of ["mathematics", "physics", "biology", "chemistry", "astronomy", "computer_science"] as const) {
      const th = getDomainTheme(dom);
      assert.ok(contrastRatioHex(th.textPrimary, th.panelFill) >= 7.0, `${dom} contrast too low`);
    }
  });

  it("renders deterministic RGBA 2D primitives and valid SVG 1.1 documents", () => {
    const bez = sampleCubicBezier({ x: 0, y: 0 }, { x: 30, y: 80 }, { x: 70, y: 80 }, { x: 100, y: 0 }, 16);
    assert.equal(bez.length, 17);

    const scene = makeMinimalScene();
    const ev = evaluateSceneAt(scene, 5);
    const svgA = renderSceneToSvg(ev);
    const svgB = renderSceneToSvg(ev);
    assert.equal(svgA, svgB);
    assert.match(svgA, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svgA, /id="child"/);

    const bufA = new CanvasBuffer(270, 480);
    bufA.fillVerticalGradient(ev.backgroundTop, ev.backgroundBottom);
    render2DNodesToBuffer(bufA, ev, 0.25);

    const bufB = new CanvasBuffer(270, 480);
    bufB.fillVerticalGradient(ev.backgroundTop, ev.backgroundBottom);
    render2DNodesToBuffer(bufB, ev, 0.25);
    assert.equal(sha256Buffer(Buffer.from(bufA.data)), sha256Buffer(Buffer.from(bufB.data)));
  });
});

describe("M4.4 Phase D — Headless 3D Software Engine", () => {
  it("builds all demonstration 3D meshes, validates scene3D, and rasterizes perspective & ortho with shadows", () => {
    const meshes = [
      createSphereMesh("s", 1),
      createCubeMesh("c", 1),
      createCylinderMesh("cy", 0.3, 0.3, 1),
      createPlaneMesh("p", 8, 8),
      createVectorArrow3D("arr", vec3(0, 0, 0), vec3(2, 2, 0)),
      createWaterMoleculeMesh("h2o"),
      createPlanetaryBodyMesh("saturn", 1, true),
      createMechanicalGearMesh("gear", 8, 1),
    ];
    for (const m of meshes) {
      assert.ok(m.triangles.length > 0, `mesh ${m.id} empty`);
    }

    const scene3D: M44Scene3D = {
      id: "demo-3d",
      viewport: { x: 0, y: 0, w: 320, h: 320 },
      camera: {
        projection: "perspective",
        position: vec3(4, 3, 6),
        target: vec3(0, 0.5, 0),
        up: vec3(0, 1, 0),
        fovDeg: 45,
        near: 0.5,
        far: 50,
      },
      lights: [
        { id: "a", kind: "ambient", color: "#ffffff", intensity: 0.4 },
        { id: "d", kind: "directional", color: "#ffffff", intensity: 0.9, direction: vec3(-0.4, -1, -0.3) },
      ],
      objects: [
        {
          id: "ground",
          name: "Ground",
          parentId: null,
          mesh: meshes[3]!,
          transform: { position: vec3(0, 0, 0), rotationRad: vec3(0, 0, 0), scale: vec3(1, 1, 1) },
          material: { id: "g", fill: "#1e293b", doubleSided: true },
          visible: true,
        },
        {
          id: "parent-cube",
          name: "Cube",
          parentId: null,
          mesh: meshes[1]!,
          transform: { position: vec3(0, 1.2, 0), rotationRad: vec3(0.3, 0.5, 0), scale: vec3(1, 1, 1) },
          material: { id: "mc", fill: "#38bdf8" },
          visible: true,
          castShadow: true,
        },
        {
          id: "child-sphere",
          name: "Orbiting Sphere",
          parentId: "parent-cube",
          mesh: meshes[0]!,
          transform: { position: vec3(1.8, 0.3, 0), rotationRad: vec3(0, 0, 0), scale: vec3(0.5, 0.5, 0.5) },
          material: { id: "ms", fill: "#f97316" },
          visible: true,
          castShadow: true,
        },
      ],
      groundPlaneY: 0,
      enableShadows: true,
    };

    assert.equal(validateScene3D(scene3D).ok, true);
    const buf = new CanvasBuffer(320, 320);
    buf.fillVerticalGradient("#020617", "#0f172a");
    const rPersp = renderScene3DToBuffer(buf, scene3D, { renderScale: 1 });
    assert.ok(rPersp.trianglesRasterized > 20);
    assert.equal(rPersp.timedOut, false);

    // Orthographic mode also works cleanly
    const orthoBuf = new CanvasBuffer(320, 320);
    const rOrtho = renderScene3DToBuffer(orthoBuf, {
      ...scene3D,
      camera: { ...scene3D.camera, projection: "orthographic", orthoScale: 4 },
    });
    assert.ok(rOrtho.trianglesRasterized > 20);
  });
});

describe("M4.4 Phase E, F & J — Scientific Motion, Camera Director & Visual QC", () => {
  it("builds 7-beat storytelling segments and camera tracks cleanly", () => {
    const c = selectVisualComposition("mathematics", "visualize_difficult_concept");
    assert.equal(c.shotType, "close_up");
    const copy = { title: "T", subtitle: "S" };
    const segs = buildSevenBeatSegments({
      domainId: "physics",
      durationSec: 50,
      titles: {
        introduce_question: copy,
        establish_context: copy,
        reveal_mechanism: copy,
        visualize_difficult_concept: copy,
        show_transformation: copy,
        explain_result: copy,
        summarize_insight: copy,
      },
    });
    assert.equal(segs.length, 7);
    assert.equal(segs[0]!.startSec, 0);
    assert.equal(segs[6]!.endSec, 50);
    const camTracks = buildCamera2DTracks("physics", segs);
    assert.equal(camTracks.length, 2);
  });

  it("integrates M4.2 Mathematics, Physics (3D), Biology (3D), and Chemistry with scientific state sync PASS", () => {
    const mathModel = mathematicsPlugin.buildModel({ topic: "Quadratic function y = x^2 - 2x - 3" });
    const mathStates = mathematicsPlugin.generateStates(mathModel, { stepCount: 16 });
    const mathSpec = buildScientificMotionScene({ sceneId: "m44-math", model: mathModel, states: mathStates, durationSec: 50 });
    const mathQc = runM44VisualAndScientificQc({ spec: mathSpec });
    assert.equal(mathQc.automatedVerdict, "PASS");
    assert.equal(mathQc.overallVerdict, "NOT_VERIFIED"); // human checks always NOT_VERIFIED

    const physModel = physicsPlugin.buildModel({ topic: "Projectile motion" });
    const physStates = physicsPlugin.generateStates(physModel, { stepCount: 16 });
    const physSpec = buildScientificMotionScene({ sceneId: "m44-phys", model: physModel, states: physStates, durationSec: 50 });
    assert.ok(physSpec.scene.scene3D);
    const physQc = runM44VisualAndScientificQc({ spec: physSpec });
    assert.equal(physQc.automatedVerdict, "PASS");

    const bioModel = biologyPlugin.buildModel({ topic: "DNA replication" });
    const bioStates = biologyPlugin.generateStates(bioModel, { stepCount: 16 });
    const bioSpec = buildScientificMotionScene({ sceneId: "m44-bio", model: bioModel, states: bioStates, durationSec: 50 });
    assert.ok(bioSpec.scene.scene3D);
    const bioQc = runM44VisualAndScientificQc({ spec: bioSpec });
    assert.equal(bioQc.automatedVerdict, "PASS");

    // Generic M4.2 adapter for Chemistry
    const chemModel = chemistryPlugin.buildModel({ topic: "H2O molecular geometry" });
    const chemStates = chemistryPlugin.generateStates(chemModel, { stepCount: 8 });
    const chemFrames = chemistryPlugin.buildVisualization(chemModel, chemStates);
    const chemSpec = buildScientificMotionScene({
      sceneId: "m44-chem",
      model: chemModel,
      states: chemStates,
      frames: chemFrames,
      durationSec: 45,
    });
    assert.equal(runM44VisualAndScientificQc({ spec: chemSpec }).automatedVerdict, "PASS");

    // Negative check: detect fabricated math values
    const badSample = evaluateSceneAt(mathSpec.scene, 10);
    badSample.scientificValues = { x: 2, y: 999, slope: 2 };
    const syncCheck = verifyScientificMotionSync(mathModel, [badSample]);
    assert.equal(syncCheck.ok, false);
  });
});

describe("M4.4 Phase H & I — Asset Manager, Determinism, Cancellation, Recovery & M4.3 Integration", () => {
  it("tracks asset versions without silent overwrite, reuses cache, invalidates dependents, and cleans temps", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m44-assets-"));
    try {
      const am = new M44AssetManager(tmp);
      const id = stableAssetId("parabola", "y=x^2-2x-3");
      const v1 = am.writeVersionedAsset({ assetId: id, kind: "svg", ext: ".svg", content: "<svg>v1</svg>" });
      assert.equal(v1.reused, false);
      assert.equal(v1.record.version, 1);

      // Identical content -> reused
      const reuse = am.writeVersionedAsset({ assetId: id, kind: "svg", ext: ".svg", content: "<svg>v1</svg>" });
      assert.equal(reuse.reused, true);
      assert.equal(reuse.record.version, 1);

      // Different content -> version 2, v1 preserved on disk!
      const v2 = am.writeVersionedAsset({ assetId: id, kind: "svg", ext: ".svg", content: "<svg>v2</svg>" });
      assert.equal(v2.reused, false);
      assert.equal(v2.record.version, 2);
      assert.equal(fs.existsSync(v1.record.filePath), true);

      // Dependent asset invalidation
      am.writeVersionedAsset({
        assetId: "clip_dep",
        kind: "scene_clip",
        ext: ".txt",
        content: "dep",
        dependencies: [id],
      });
      assert.equal(am.auditIntegrity().ok, true);
      const invalidated = am.invalidateWithDependents(id);
      assert.ok(invalidated.includes(id));
      assert.ok(invalidated.includes("clip_dep"));

      // Temp file cleanup
      const tf = path.join(tmp, "scratch.tmp");
      fs.writeFileSync(tf, "x");
      am.trackTempFile(tf);
      assert.equal(am.cleanupTempFiles(), 1);
      assert.equal(fs.existsSync(tf), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("supports render cancellation, deterministic frame output, and checkpoint resume on real FFmpeg render", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m44-render-"));
    try {
      const model = mathematicsPlugin.buildModel({ topic: "Quadratic function y = x^2 - 2x - 3" });
      const states = mathematicsPlugin.generateStates(model, { stepCount: 10 });
      const spec = buildScientificMotionScene({
        sceneId: "m44-short-test",
        model,
        states,
        durationSec: 15,
        fps: 30,
      });
      // Shorten scene duration strictly for fast unit test
      spec.scene.durationSec = 2.0;

      // Deterministic pixel check
      const ev = spec.evaluateDynamicAt(1.0, evaluateSceneAt(spec.scene, 1.0));
      const f1 = rasterizeEvaluatedFrame(ev, 0.25);
      const f2 = rasterizeEvaluatedFrame(ev, 0.25);
      assert.equal(sha256Buffer(Buffer.from(f1.data)), sha256Buffer(Buffer.from(f2.data)));

      // Cancellation test
      const ac = new AbortController();
      ac.abort();
      const cancelOut = path.join(tmp, "cancelled.mp4");
      const cancelledRes = await renderM44SceneToMp4(spec, {
        outMp4Path: cancelOut,
        workDir: path.join(tmp, "w_cancel"),
        renderScale: 0.25,
        motionFps: 5,
        signal: ac.signal,
      });
      assert.equal(cancelledRes.metrics.cancelled, true);

      // Real short render + checkpoint resume
      const outMp4 = path.join(tmp, "short.mp4");
      const am = new M44AssetManager(path.join(tmp, "assets"));
      const r1 = await renderM44SceneToMp4(spec, {
        outMp4Path: outMp4,
        workDir: path.join(tmp, "w1"),
        renderScale: 0.25,
        motionFps: 6,
        outFps: 30,
        assetManager: am,
      });
      assert.equal(fs.existsSync(outMp4), true);
      assert.equal(r1.metrics.droppedFrames, 0);
      assert.equal(r1.svgSamplePaths.length, 3);
      assert.equal(am.auditIntegrity().ok, true);

      // Resume skips re-rendering frames when valid MP4 already exists
      const r2 = await renderM44SceneToMp4(spec, {
        outMp4Path: outMp4,
        workDir: path.join(tmp, "w1"),
        renderScale: 0.25,
        motionFps: 6,
        outFps: 30,
        resumeIfValid: true,
      });
      assert.equal(r2.metrics.framesRendered, 0);
      assert.equal(r2.metrics.framesFromCache, r2.metrics.framesTotal);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("integrates cleanly into M4.3 16-stage orchestrator when renderEngine='m44_cinematic'", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "m44-m43-int-"));
    try {
      const orch = new M43TopicToVideoOrchestrator({
        dbPath: path.join(tmp, "test.db"),
        baseOutputDir: path.join(tmp, "out"),
      });
      const job = orch.createJob({
        topic: "Projectile motion",
        language: "vi",
        orientation: "vertical_9x16",
        targetDurationSec: 50,
        config: {
          runMediaRender: false,
          renderEngine: "m44_cinematic",
        },
      });
      const done = await orch.runJob(job.jobId);
      assert.equal(done.status, "COMPLETED");
      assert.ok(done.artifacts.some((a) => a.artifactId === "m44_scene_graph"));
      const qcArt = done.artifacts.find((a) => a.artifactId === "qc_report");
      assert.ok(qcArt);
      const qcJson = JSON.parse(fs.readFileSync(qcArt!.filePath, "utf-8")) as { checks: Array<{ id: string }> };
      assert.ok(qcJson.checks.some((c) => c.id === "m44_scene_graph_valid"));
      assert.ok(qcJson.checks.some((c) => c.id === "m44_scientific_state_sync"));
    } finally {
      try {
        fs.rmSync(tmp, { recursive: true, force: true });
      } catch {
        /* Windows SQLite handle release */
      }
    }
  });
});
