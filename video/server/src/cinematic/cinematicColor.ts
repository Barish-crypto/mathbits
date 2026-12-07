/**
 * CinematicColor — lift/gamma/gain style grade on RGB buffers.
 * ACES / full LUT stack remains unimplemented (honest).
 */
import type { CinematicColorPlan, CinematicPreset } from "./types.js";

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

export class CinematicColorEngine {
  plan(preset: CinematicPreset, warmth = 0): CinematicColorPlan {
    const s = preset.gradeStrength;
    return {
      lift: -0.02 * s,
      gamma: 1 + 0.08 * s,
      gain: 1 + 0.06 * s,
      warmth: Math.max(-0.3, Math.min(0.3, warmth)),
      acesEnabled: false,
    };
  }

  applyRgb(buf: Buffer, plan: CinematicColorPlan): Buffer {
    const out = Buffer.from(buf);
    const lift = plan.lift;
    const gamma = plan.gamma > 0 ? plan.gamma : 1;
    const gain = plan.gain;
    const warm = plan.warmth;
    for (let i = 0; i < out.length; i += 3) {
      let r = out[i] / 255;
      let g = out[i + 1] / 255;
      let b = out[i + 2] / 255;
      r = Math.pow(Math.max(0, r + lift), 1 / gamma) * gain;
      g = Math.pow(Math.max(0, g + lift), 1 / gamma) * gain;
      b = Math.pow(Math.max(0, b + lift), 1 / gamma) * gain;
      r += warm * 0.08;
      b -= warm * 0.06;
      out[i] = clampByte(r * 255);
      out[i + 1] = clampByte(g * 255);
      out[i + 2] = clampByte(b * 255);
    }
    return out;
  }
}
