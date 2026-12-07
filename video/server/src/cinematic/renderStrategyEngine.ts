/**
 * RenderStrategyEngine — picks preset/method/camera/lighting/effects from intent + hardware.
 */
import { probeVpHardware } from "../virtualProduction/hardwareCaps.js";
import { AdaptiveCinematicScheduler } from "./adaptiveScheduler.js";
import { CinematicCameraEngine } from "./cinematicCamera.js";
import { CinematicColorEngine } from "./cinematicColor.js";
import { CinematicEffectsEngine, effectHonestyCatalog } from "./cinematicEffects.js";
import { CinematicLightingEngine } from "./cinematicLighting.js";
import { clampGeometryToHostCaps, getCinematicPreset } from "./presets.js";
import type {
  CinematicComposeInput,
  CinematicPresetId,
  CinematicRenderMethod,
  RenderStrategyPlan,
  UnimplementedEffectId,
} from "./types.js";

function pickMethod(
  input: CinematicComposeInput,
  topic: string
): CinematicRenderMethod {
  if (input.method) return input.method;
  if (input.platePath) return "hybrid";
  if (/3d|product|orbit|unbox/i.test(topic)) return "vp_true3d";
  if (/parallax|depth|layer/i.test(topic)) return "vp_25d";
  if (/stock|photo|ken.?burns/i.test(topic)) return "classic_2d_ffmpeg";
  return "vp_true3d";
}

export class RenderStrategyEngine {
  private camera = new CinematicCameraEngine();
  private lighting = new CinematicLightingEngine();
  private color = new CinematicColorEngine();
  private effects = new CinematicEffectsEngine();
  private scheduler = new AdaptiveCinematicScheduler();

  plan(input: CinematicComposeInput): RenderStrategyPlan {
    const topic = (input.topic || "").trim() || "untitled";
    const presetId = (input.preset || "STANDARD") as CinematicPresetId;
    const caps = probeVpHardware({
      gpuName: process.env.VP_GPU_NAME || undefined,
      gpuVramMiB: process.env.VP_GPU_VRAM_MIB
        ? Number(process.env.VP_GPU_VRAM_MIB)
        : undefined,
    }).caps;
    let preset = clampGeometryToHostCaps(getCinematicPreset(presetId), caps);
    if (
      typeof input.durationSec === "number" &&
      Number.isFinite(input.durationSec) &&
      input.durationSec > 0
    ) {
      preset = {
        ...preset,
        durationSec: Math.min(preset.durationSec, input.durationSec, caps.maxOfflineDurationSec),
      };
    }

    const method = pickMethod(input, topic);
    const cam = this.camera.resolve(input.cameraMove, 45);
    const lighting = this.lighting.plan(input.lightingLook || "neutral");
    const color = this.color.plan(preset, lighting.look === "warm_key" ? 0.15 : 0);
    const requestedUnimplemented: UnimplementedEffectId[] = [];
    const effects = this.effects.plan(preset, requestedUnimplemented);
    const preferNvencEnv = (process.env.RENDER_VIDEO_ENCODER || "").trim() === "h264_nvenc";
    const scheduler = this.scheduler.plan(preset, preferNvencEnv);

    const rationale = [
      `preset=${preset.id} ${preset.width}x${preset.height}@${preset.fps} crf=${preset.crf}`,
      `method=${method}`,
      `camera=${cam.move}${cam.supported ? "" : ` (fallback: ${cam.fallbackReason})`}`,
      `lighting=${lighting.look}`,
      scheduler.reason,
      "offlineRaster=cpu_software; gpuOffline=unimplemented",
    ];

    return {
      preset,
      method,
      camera: cam,
      lighting,
      color,
      effects,
      scheduler,
      rationale,
      honesty: effectHonestyCatalog(),
    };
  }
}
