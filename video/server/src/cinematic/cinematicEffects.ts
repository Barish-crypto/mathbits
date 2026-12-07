/**
 * CinematicEffects — implemented CPU effects + honest unimplemented labels.
 */
import type {
  CinematicEffectsPlan,
  CinematicPreset,
  EffectHonestyEntry,
  ImplementedEffectId,
  UnimplementedEffectId,
} from "./types.js";

const IMPLEMENTED: ImplementedEffectId[] = [
  "vignette",
  "film_grain",
  "fade_transition",
  "color_grade_lift_gamma_gain",
  "safe_zone_overlay",
];

const UNIMPLEMENTED: UnimplementedEffectId[] = [
  "depth_of_field",
  "bloom",
  "motion_blur",
  "path_tracing",
  "aces_pipeline",
  "gpu_offline_raster",
  "volumetric_fog",
  "screen_space_reflections",
];

export function effectHonestyCatalog(): EffectHonestyEntry[] {
  return [
    ...IMPLEMENTED.map(
      (id): EffectHonestyEntry => ({
        id,
        implemented: true,
        status: "VERIFIED",
        note: "CPU software / FFmpeg filter path",
      })
    ),
    ...UNIMPLEMENTED.map(
      (id): EffectHonestyEntry => ({
        id,
        implemented: false,
        status: "UNAVAILABLE",
        note: "Not implemented — do not claim in product output",
      })
    ),
  ];
}

export class CinematicEffectsEngine {
  plan(preset: CinematicPreset, requestedUnimplemented: UnimplementedEffectId[] = []): CinematicEffectsPlan {
    return {
      vignette: preset.vignetteStrength > 0,
      filmGrain: preset.grainStrength > 0 && preset.effectsBudget >= 2,
      fadeTransition: preset.effectsBudget >= 1,
      unimplementedRequested: requestedUnimplemented.filter((id) =>
        (UNIMPLEMENTED as string[]).includes(id)
      ),
    };
  }

  /** Apply vignette + optional grain in-place on RGB buffer. */
  applyRgb(
    buf: Buffer,
    width: number,
    height: number,
    opts: { vignetteStrength: number; grainStrength: number; seed?: number }
  ): Buffer {
    const out = Buffer.from(buf);
    const cx = (width - 1) / 2;
    const cy = (height - 1) / 2;
    const maxR = Math.sqrt(cx * cx + cy * cy) || 1;
    const vig = Math.max(0, Math.min(1, opts.vignetteStrength || 0));
    const grain = Math.max(0, Math.min(0.5, opts.grainStrength || 0));
    let seed = (opts.seed ?? 1) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0xffffffff;
    };
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 3;
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.sqrt(dx * dx + dy * dy) / maxR;
        const factor = 1 - vig * r * r;
        let gOff = 0;
        if (grain > 0) gOff = (rand() - 0.5) * 255 * grain;
        out[i] = Math.max(0, Math.min(255, Math.round(out[i] * factor + gOff)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round(out[i + 1] * factor + gOff)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round(out[i + 2] * factor + gOff)));
      }
    }
    return out;
  }

  honesty(): EffectHonestyEntry[] {
    return effectHonestyCatalog();
  }
}
