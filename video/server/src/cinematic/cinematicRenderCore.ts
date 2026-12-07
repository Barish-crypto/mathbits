/**
 * CinematicRenderCore — orchestrates M24 cinematic engines into one package.
 * Functionally owned by ManagerAgent — NOT a 13th BaseAgent.
 * Offline raster: cpu_software only. Never claim GPU frame raster.
 */
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { probeHardware } from "../perf/hardwareProbe.js";
import {
  evaluateSharedFfprobeGate,
  virtualStudioFfprobeGateOpts,
} from "../rendering/sharedFfprobeGate.js";
import { VirtualCameraEngine } from "../virtualProduction/engines/cameraEngine.js";
import { VirtualRenderEngine } from "../virtualProduction/engines/renderEngine.js";
import { VirtualWorldEngine } from "../virtualProduction/engines/worldEngine.js";
import { encodeFramesToMp4, ffprobeDurationSec } from "../virtualProduction/framesToMp4.js";
import { writePpmFile } from "../virtualProduction/ppm.js";
import {
  assertCinematicNoThirteenthAgent,
  cinematicAgentMappingRecord,
} from "./agentMapping.js";
import { summarizeFrameDiff } from "./cinematicCamera.js";
import { CinematicColorEngine } from "./cinematicColor.js";
import { CinematicCompositingEngine } from "./cinematicCompositing.js";
import { CinematicEffectsEngine } from "./cinematicEffects.js";
import { CinematicLightingEngine } from "./cinematicLighting.js";
import { RenderOptimizationEngine } from "./renderOptimization.js";
import { RenderQualityEngine } from "./renderQuality.js";
import { RenderStrategyEngine } from "./renderStrategyEngine.js";
import { savePackage } from "./store.js";
import {
  CINEMATIC_ENGINE_VERSION,
  CINEMATIC_PACKAGE_VERSION,
  type CinematicComposeInput,
  type CinematicPackage,
  type CinematicRenderResult,
  type HardwareRenderClaim,
} from "./types.js";

function buildHardwareClaim(encodeClaim: HardwareRenderClaim["encodeClaim"]): HardwareRenderClaim {
  const hw = probeHardware();
  return {
    offlineRaster: "cpu_software",
    gpuOffline: "unimplemented",
    encodeClaim,
    probedCpuModel: hw.cpuModel,
    probedLogicalCpus: hw.logicalCpus,
    probedTotalMemGb: Math.round(hw.totalMemGb * 100) / 100,
    probedGpuName: hw.gpu.name,
    probedGpuVramMiB: hw.gpu.memoryTotalMiB,
    dualXeon120GbNarrative: false,
  };
}

export class CinematicRenderCore {
  private strategyEngine = new RenderStrategyEngine();
  private lighting = new CinematicLightingEngine();
  private color = new CinematicColorEngine();
  private effects = new CinematicEffectsEngine();
  private compositing = new CinematicCompositingEngine();
  private optimization = new RenderOptimizationEngine();
  private quality = new RenderQualityEngine();

  async compose(input: CinematicComposeInput): Promise<CinematicPackage> {
    assertCinematicNoThirteenthAgent();
    const topic = (input.topic || "").trim() || "untitled cinematic";
    const strategy = this.strategyEngine.plan(input);
    const encodeProfile = this.optimization.buildEncodeArgs(
      strategy.preset,
      strategy.scheduler.preferNvenc
    );
    const hardware = buildHardwareClaim(encodeProfile.claim);

    const limitations = [
      "Offline frame raster is CPU software (gpuOffline=unimplemented)",
      "DoF/bloom/motion-blur/path-tracing/ACES not implemented",
      "NVENC encode only when env+probe opt-in — default libx264",
      "M20 cinematic score is SUBJECTIVE/HEURISTIC",
      "No TikTok auto-publish; spendCents=0",
    ];

    let render: CinematicRenderResult | undefined;
    let quality;
    const execute =
      input.executeRender !== false &&
      (Boolean(input.workDir) || input.executeRender === true);

    if (execute) {
      const workDir =
        input.workDir ||
        path.join(process.cwd(), "data", "cinematic", "renders", randomUUID());
      fs.mkdirSync(workDir, { recursive: true });
      render = await this.executeRender({
        topic,
        workDir,
        strategy,
        encodeArgs: encodeProfile.args,
        encodeClaim: encodeProfile.claim,
        platePath: input.platePath,
      });
      if (input.runM20Quality !== false) {
        quality = await this.quality.assess({
          topic,
          strategy,
          storyboardShots: 1,
          outputPath: render.outputPath,
        });
      }
    }

    const pkg: CinematicPackage = {
      id: randomUUID(),
      engineVersion: CINEMATIC_ENGINE_VERSION,
      packageVersion: CINEMATIC_PACKAGE_VERSION,
      createdAt: new Date().toISOString(),
      seedTopic: topic,
      strategy,
      hardware,
      render,
      quality,
      limitations,
      spendCents: 0,
      agentMapping: cinematicAgentMappingRecord(),
    };

    if (input.persist !== false) {
      savePackage(pkg);
    }
    return pkg;
  }

  private async executeRender(opts: {
    topic: string;
    workDir: string;
    strategy: ReturnType<RenderStrategyEngine["plan"]>;
    encodeArgs: string[];
    encodeClaim: HardwareRenderClaim["encodeClaim"];
    platePath?: string;
  }): Promise<CinematicRenderResult> {
    const { strategy, workDir } = opts;
    const preset = strategy.preset;
    const framesDir = path.join(workDir, "frames");
    fs.mkdirSync(framesDir, { recursive: true });

    const world = new VirtualWorldEngine();
    const camEng = new VirtualCameraEngine();
    const renderEng = new VirtualRenderEngine();

    const mode =
      strategy.method === "vp_25d"
        ? "2.5d"
        : strategy.method === "classic_2d_ffmpeg"
          ? "2.5d"
          : "true3d";

    let scene = world.createDefaultScene({
      topic: opts.topic,
      mode,
      durationSec: preset.durationSec,
      width: preset.width,
      height: preset.height,
      fps: preset.fps,
    });
    scene = camEng.setActiveState(scene, {
      move: strategy.camera.move,
      fovDeg: strategy.camera.fovDeg,
    });
    scene = this.lighting.applyToScene(scene, strategy.lighting);

    let plate: Buffer | null = null;
    if (strategy.method === "hybrid" && opts.platePath) {
      plate = await this.compositing.loadPlateRgb(
        opts.platePath,
        preset.width,
        preset.height
      );
    }

    const frameCount = Math.max(
      2,
      Math.round(preset.durationSec * preset.fps)
    );
    const rgbFrames: Buffer[] = [];

    for (let i = 0; i < frameCount; i++) {
      const t = (i / Math.max(1, frameCount - 1)) * preset.durationSec;
      let rgb = renderEng.renderFrameRgb(scene, t, preset.width, preset.height);
      if (plate && strategy.method === "hybrid") {
        rgb = this.compositing.blendRgb(
          rgb,
          plate,
          preset.width,
          preset.height,
          "underlay",
          0.4
        );
      }
      rgb = this.color.applyRgb(rgb, strategy.color);
      rgb = this.effects.applyRgb(rgb, preset.width, preset.height, {
        vignetteStrength: strategy.effects.vignette ? preset.vignetteStrength : 0,
        grainStrength: strategy.effects.filmGrain ? preset.grainStrength : 0,
        seed: i + 1,
      });
      rgbFrames.push(rgb);
      const fp = path.join(framesDir, `frame_${String(i + 1).padStart(6, "0")}.ppm`);
      writePpmFile(fp, preset.width, preset.height, rgb);
    }

    const frameDiff = summarizeFrameDiff(strategy.camera.move, rgbFrames);
    const outputPath = path.join(workDir, "cinematic.mp4");
    await encodeFramesToMp4({
      framesDir,
      outputPath,
      fps: preset.fps,
      videoEncodeArgs: opts.encodeArgs,
    });

    const durationSec = await ffprobeDurationSec(outputPath);
    const gate = await evaluateSharedFfprobeGate(
      virtualStudioFfprobeGateOpts(outputPath, preset.durationSec)
    );

    return {
      outputPath,
      frameCount,
      width: preset.width,
      height: preset.height,
      fps: preset.fps,
      durationSec: durationSec ?? null,
      encodeClaim: opts.encodeClaim,
      offlineRaster: "cpu_software",
      method: strategy.method,
      presetId: preset.id,
      gatePassed: gate.passed,
      gateFailReasons: gate.failReasons || [],
      frameDiff,
      ffprobeOk: durationSec != null && Number.isFinite(durationSec),
    };
  }
}
