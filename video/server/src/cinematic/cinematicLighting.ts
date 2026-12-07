/**
 * CinematicLighting — wraps M19 VirtualLightingEngine looks.
 * CPU software shade only.
 */
import { VirtualLightingEngine } from "../virtualProduction/engines/lightingEngine.js";
import type { VirtualScene } from "../virtualProduction/scene/types.js";
import type { CinematicLightingPlan } from "./types.js";

const LOOKS: Record<
  CinematicLightingPlan["look"],
  Pick<CinematicLightingPlan, "keyIntensity" | "fillIntensity" | "ambientIntensity">
> = {
  neutral: { keyIntensity: 1, fillIntensity: 0.35, ambientIntensity: 0.55 },
  warm_key: { keyIntensity: 1.35, fillIntensity: 0.25, ambientIntensity: 0.45 },
  cool_fill: { keyIntensity: 0.85, fillIntensity: 0.7, ambientIntensity: 0.5 },
  high_contrast: { keyIntensity: 1.8, fillIntensity: 0.15, ambientIntensity: 0.3 },
  soft_ambient: { keyIntensity: 0.7, fillIntensity: 0.55, ambientIntensity: 0.85 },
};

export class CinematicLightingEngine {
  private lights = new VirtualLightingEngine();

  plan(look: CinematicLightingPlan["look"] = "neutral"): CinematicLightingPlan {
    const intensities = LOOKS[look] || LOOKS.neutral;
    return { look, ...intensities };
  }

  applyToScene(scene: VirtualScene, plan: CinematicLightingPlan): VirtualScene {
    let next = scene;
    next = this.lights.setIntensity(next, "light-key", plan.keyIntensity);
    next = this.lights.setIntensity(next, "light-fill", plan.fillIntensity);
    next = this.lights.setIntensity(next, "light-ambient", plan.ambientIntensity);

    // Warm/cool color tint on key/fill when look asks for it
    if (plan.look === "warm_key") {
      next = {
        ...next,
        lights: next.lights.map((l) =>
          l.id === "light-key" ? { ...l, color: [255, 220, 180] as [number, number, number] } : l
        ),
        updatedAt: new Date().toISOString(),
      };
    } else if (plan.look === "cool_fill") {
      next = {
        ...next,
        lights: next.lights.map((l) =>
          l.id === "light-fill" ? { ...l, color: [160, 190, 255] as [number, number, number] } : l
        ),
        updatedAt: new Date().toISOString(),
      };
    }
    return next;
  }
}
