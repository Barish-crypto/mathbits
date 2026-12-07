/**
 * M24 cinematic rendering tests — camera/lighting/effects/color/FFmpeg/3D/hybrid/hardware/perf.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { expectedAgentCount } from "../agents/agentRegistry.js";
import { probeHardware } from "../perf/hardwareProbe.js";
import { getFFmpegCommand } from "../utils/platform.js";
import {
  assertCinematicNoThirteenthAgent,
  CINEMATIC_AGENT_MAP,
  cinematicAgentMappingRecord,
} from "./agentMapping.js";
import {
  cameraPathMoves,
  CinematicCameraEngine,
  meanByteDelta,
  sampleCameraPath,
  summarizeFrameDiff,
} from "./cinematicCamera.js";
import { CinematicColorEngine } from "./cinematicColor.js";
import { CinematicCompositingEngine } from "./cinematicCompositing.js";
import { CinematicEffectsEngine, effectHonestyCatalog } from "./cinematicEffects.js";
import { CinematicLightingEngine } from "./cinematicLighting.js";
import { CinematicMotionEngine } from "./cinematicMotion.js";
import { CinematicRenderCore } from "./cinematicRenderCore.js";
import { getCinematicPreset, listCinematicPresets } from "./presets.js";
import { AdaptiveCinematicScheduler } from "./adaptiveScheduler.js";
import { RenderOptimizationEngine } from "./renderOptimization.js";
import { RenderStrategyEngine } from "./renderStrategyEngine.js";
import { listPackages, savePackage, loadPackage } from "./store.js";
import {
  CINEMATIC_ENGINE_VERSION,
  type CinematicPackage,
  type SupportedCameraMove,
} from "./types.js";
import { VirtualRenderEngine } from "../virtualProduction/engines/renderEngine.js";
import { VirtualWorldEngine } from "../virtualProduction/engines/worldEngine.js";
import { VirtualCameraEngine } from "../virtualProduction/engines/cameraEngine.js";

describe("M24 agents invariant", () => {
  it("maps onto exactly 12 agents — no 13th", () => {
    assert.equal(expectedAgentCount(), 12);
    assertCinematicNoThirteenthAgent();
    const map = cinematicAgentMappingRecord();
    assert.equal(map.encode, "VideoGeneratorAgent");
    assert.equal(map.camera, "StoryboardAgent");
    assert.equal(map.quality, "QAInspectorAgent");
    assert.ok(Object.keys(CINEMATIC_AGENT_MAP).length >= 10);
  });
});

describe("M24 presets", () => {
  it("exposes PREVIEW/STANDARD/CINEMATIC/MAXIMUM with distinct measurable params", () => {
    const list = listCinematicPresets();
    assert.equal(list.length, 4);
    const ids = list.map((p) => p.id).sort();
    assert.deepEqual(ids, ["CINEMATIC", "MAXIMUM", "PREVIEW", "STANDARD"]);
    const preview = getCinematicPreset("PREVIEW");
    const cinematic = getCinematicPreset("CINEMATIC");
    assert.ok(preview.width < cinematic.width || preview.crf > cinematic.crf);
    assert.ok(preview.fps <= cinematic.fps);
    assert.notEqual(preview.crf, cinematic.crf);
  });
});

describe("M24 camera", () => {
  it("non-static moves change camera path", () => {
    for (const move of ["dolly_in", "orbit", "pan_left", "crane_up"] as SupportedCameraMove[]) {
      assert.equal(cameraPathMoves(move), true, move);
      const pathSamples = sampleCameraPath(move, 5);
      assert.equal(pathSamples.length, 5);
    }
    assert.equal(cameraPathMoves("static"), false);
  });

  it("frame-diff evidence for dolly_in via real CPU raster", () => {
    const world = new VirtualWorldEngine();
    const cam = new VirtualCameraEngine();
    const render = new VirtualRenderEngine();
    let scene = world.createDefaultScene({
      topic: "m24-dolly",
      mode: "true3d",
      durationSec: 1,
      width: 120,
      height: 200,
      fps: 8,
    });
    scene = cam.setActiveState(scene, { move: "dolly_in", fovDeg: 45 });
    const frames: Buffer[] = [];
    for (let i = 0; i < 4; i++) {
      frames.push(render.renderFrameRgb(scene, i / 3, 120, 200));
    }
    const diff = summarizeFrameDiff("dolly_in", frames);
    assert.ok(diff.frameCount === 4);
    assert.ok(diff.meanByteDelta > 0.15, `meanByteDelta=${diff.meanByteDelta}`);
    assert.ok(diff.changedFramePairs >= 1);
    assert.ok(diff.status === "VERIFIED" || diff.status === "PARTIALLY_VERIFIED");
  });
});

describe("M24 lighting", () => {
  it("lighting look changes luminance", () => {
    const world = new VirtualWorldEngine();
    const lights = new CinematicLightingEngine();
    const render = new VirtualRenderEngine();
    let scene = world.createDefaultScene({ topic: "m24-light", mode: "true3d" });
    scene = lights.applyToScene(scene, lights.plan("soft_ambient"));
    const soft = render.renderFrameRgb(scene, 0, 120, 200);
    scene = lights.applyToScene(scene, lights.plan("high_contrast"));
    const hard = render.renderFrameRgb(scene, 0, 120, 200);
    assert.notDeepEqual(Buffer.from(soft), Buffer.from(hard));
    assert.ok(Math.abs(render.meanLuminance(soft) - render.meanLuminance(hard)) > 0.5);
  });
});

describe("M24 effects + color", () => {
  it("vignette/grain and grade change bytes; unimplemented labeled", () => {
    const buf = Buffer.alloc(60 * 80 * 3, 180);
    const fx = new CinematicEffectsEngine();
    const graded = new CinematicColorEngine().applyRgb(buf, {
      lift: -0.05,
      gamma: 1.1,
      gain: 1.05,
      warmth: 0.1,
      acesEnabled: false,
    });
    assert.notDeepEqual(Buffer.from(buf), Buffer.from(graded));
    const vig = fx.applyRgb(buf, 60, 80, { vignetteStrength: 0.5, grainStrength: 0.1, seed: 7 });
    assert.ok(meanByteDelta(buf, vig) > 0.5);
    const honesty = effectHonestyCatalog();
    assert.ok(honesty.some((e) => e.id === "vignette" && e.implemented));
    assert.ok(honesty.some((e) => e.id === "depth_of_field" && !e.implemented));
    assert.ok(honesty.some((e) => e.id === "gpu_offline_raster" && !e.implemented));
  });
});

describe("M24 hybrid compositing", () => {
  it("blends plate under VP RGB", () => {
    const vp = Buffer.alloc(10 * 10 * 3, 10);
    const plate = Buffer.alloc(10 * 10 * 3, 200);
    const out = new CinematicCompositingEngine().blendRgb(vp, plate, 10, 10, "underlay", 1);
    assert.ok(out[0] > 100);
  });
});

describe("M24 hardware + scheduler + optimization", () => {
  it("probes host without dual/120GB narrative", () => {
    const hw = probeHardware();
    assert.ok(hw.logicalCpus >= 1 && hw.logicalCpus < 512);
    assert.ok(hw.totalMemGb > 1 && hw.totalMemGb < 512);
    assert.notEqual(hw.totalMemGb, 120);
    const sched = new AdaptiveCinematicScheduler().plan(getCinematicPreset("STANDARD"));
    assert.equal(sched.basedOnProbe, true);
    assert.ok(sched.maxParallelFrames >= 1);
    const enc = new RenderOptimizationEngine().buildEncodeArgs(
      getCinematicPreset("CINEMATIC"),
      false
    );
    assert.equal(enc.claim, "cpu-libx264");
    assert.ok(enc.args.includes("libx264"));
    assert.ok(enc.args.includes(String(getCinematicPreset("CINEMATIC").crf)));
  });
});

describe("M24 strategy", () => {
  it("plans hybrid when platePath set; motion maps Ken Burns", () => {
    const plan = new RenderStrategyEngine().plan({
      topic: "product orbit unboxing",
      platePath: "C:\\fake\\plate.jpg",
      preset: "PREVIEW",
    });
    assert.equal(plan.method, "hybrid");
    assert.equal(plan.preset.id, "PREVIEW");
    assert.ok(plan.honesty.some((h) => !h.implemented));
    const motion = new CinematicMotionEngine().resolveRequested("orbit");
    assert.equal(motion.vpMove, "orbit");
    assert.equal(motion.kenBurns, "pan_left");
  });
});

describe("M24 E2E real media encode", () => {
  it("PREVIEW true3d compose produces ffprobeable mp4 with cpu_software claim", async () => {
    const ffmpeg = getFFmpegCommand();
    try {
      execFileSync(ffmpeg, ["-version"], { stdio: "ignore", windowsHide: true });
    } catch {
      // Soft skip only if binary truly missing — discovery should find WinGet build.
      assert.fail(`ffmpeg not runnable: ${ffmpeg}`);
    }

    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "m24-cine-"));
    const core = new CinematicRenderCore();
    const pkg = await core.compose({
      topic: "m24 cinematic preview orbit",
      preset: "PREVIEW",
      method: "vp_true3d",
      cameraMove: "orbit",
      lightingLook: "warm_key",
      workDir,
      executeRender: true,
      persist: true,
      runM20Quality: true,
    });

    assert.equal(pkg.engineVersion, CINEMATIC_ENGINE_VERSION);
    assert.equal(pkg.spendCents, 0);
    assert.equal(pkg.hardware.offlineRaster, "cpu_software");
    assert.equal(pkg.hardware.gpuOffline, "unimplemented");
    assert.equal(pkg.hardware.dualXeon120GbNarrative, false);
    assert.equal(pkg.hardware.encodeClaim, "cpu-libx264");
    assert.ok(pkg.render);
    assert.ok(fs.existsSync(pkg.render!.outputPath));
    assert.ok(pkg.render!.ffprobeOk);
    assert.ok((pkg.render!.durationSec || 0) >= 0.8);
    assert.ok(pkg.render!.frameDiff);
    assert.ok((pkg.render!.frameDiff!.meanByteDelta || 0) > 0);
    assert.ok(pkg.quality?.m20Integrated);
    const loaded = loadPackage(pkg.id);
    assert.ok(loaded);
    assert.equal(loaded!.id, pkg.id);
  });
});

describe("M24 store listing", () => {
  it("save/list roundtrip", () => {
    const pkg: CinematicPackage = {
      id: `test-${Date.now()}`,
      engineVersion: CINEMATIC_ENGINE_VERSION,
      packageVersion: "1.0",
      createdAt: new Date().toISOString(),
      seedTopic: "store-test",
      strategy: new RenderStrategyEngine().plan({ topic: "store-test", preset: "PREVIEW" }),
      hardware: {
        offlineRaster: "cpu_software",
        gpuOffline: "unimplemented",
        encodeClaim: "cpu-libx264",
        probedCpuModel: "test",
        probedLogicalCpus: 2,
        probedTotalMemGb: 8,
        probedGpuName: null,
        probedGpuVramMiB: null,
        dualXeon120GbNarrative: false,
      },
      limitations: [],
      spendCents: 0,
      agentMapping: cinematicAgentMappingRecord(),
    };
    savePackage(pkg);
    assert.ok(listPackages(5).some((p) => p.id === pkg.id));
  });
});

describe("M24 camera engine resolve", () => {
  it("falls back unsupported moves honestly", () => {
    const cam = new CinematicCameraEngine();
    const r = cam.resolve("handheld_shake");
    assert.equal(r.supported, false);
    assert.equal(r.move, "dolly_in");
  });
});
