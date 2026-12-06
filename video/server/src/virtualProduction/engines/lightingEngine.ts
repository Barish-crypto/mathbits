/**
 * VirtualLightingEngine — lights that affect shading.
 */
import { normalize } from "../cinemaCamera.js";
import type { Vec3 } from "../types.js";
import { identityTransform, type SceneLight, type VirtualScene } from "../scene/types.js";

function nrm(v: Vec3): Vec3 {
  return normalize(v);
}

export class VirtualLightingEngine {
  static createDefaultLights(): SceneLight[] {
    return [
      {
        id: "light-key",
        name: "Key Directional",
        kind: "directional",
        transform: identityTransform({ x: 0.35, y: 0.85, z: 0.4 }),
        color: [255, 245, 230],
        intensity: 1,
        enabled: true,
      },
      {
        id: "light-fill",
        name: "Fill",
        kind: "directional",
        transform: identityTransform({ x: -0.4, y: 0.3, z: 0.2 }),
        color: [180, 200, 255],
        intensity: 0.35,
        enabled: true,
      },
      {
        id: "light-ambient",
        name: "Ambient",
        kind: "ambient",
        transform: identityTransform(),
        color: [28, 30, 38],
        intensity: 0.55,
        enabled: true,
      },
    ];
  }

  upsertLight(scene: VirtualScene, light: SceneLight): VirtualScene {
    const lights = [...scene.lights];
    const i = lights.findIndex((l) => l.id === light.id);
    if (i >= 0) lights[i] = light;
    else lights.push(light);
    return { ...scene, lights, updatedAt: new Date().toISOString() };
  }

  setIntensity(scene: VirtualScene, lightId: string, intensity: number): VirtualScene {
    const lights = scene.lights.map((l) =>
      l.id === lightId
        ? { ...l, intensity: Math.max(0, Math.min(4, Number.isFinite(intensity) ? intensity : l.intensity)) }
        : l
    );
    return { ...scene, lights, updatedAt: new Date().toISOString() };
  }

  /** Primary direction for legacy single-light raster path. */
  primaryDirectional(scene: VirtualScene): Vec3 {
    const key =
      scene.lights.find((l) => l.enabled && l.kind === "directional") ||
      VirtualLightingEngine.createDefaultLights()[0];
    return nrm(key.transform.position);
  }

  /**
   * Shade RGB by summing directional contributions (CPU software).
   * Changing intensity/color must change output — verified in tests.
   */
  shadeColor(
    scene: VirtualScene,
    baseColor: [number, number, number],
    normal: Vec3
  ): [number, number, number] {
    const n = nrm(normal);
    let r = 0;
    let g = 0;
    let b = 0;
    for (const L of scene.lights) {
      if (!L.enabled) continue;
      if (L.kind === "ambient") {
        const a = L.intensity * 0.35;
        r += L.color[0] * a;
        g += L.color[1] * a;
        b += L.color[2] * a;
        continue;
      }
      const dir =
        L.kind === "directional"
          ? nrm(L.transform.position)
          : nrm({
              x: L.transform.position.x,
              y: L.transform.position.y,
              z: L.transform.position.z,
            });
      const ndl = Math.max(0, Math.abs(n.x * dir.x + n.y * dir.y + n.z * dir.z));
      const w = L.intensity * ndl;
      r += baseColor[0] * (L.color[0] / 255) * w;
      g += baseColor[1] * (L.color[1] / 255) * w;
      b += baseColor[2] * (L.color[2] / 255) * w;
    }
    // Mix with scene ambient floor
    r = r * 0.75 + scene.ambient[0] * 0.25;
    g = g * 0.75 + scene.ambient[1] * 0.25;
    b = b * 0.75 + scene.ambient[2] * 0.25;
    return [
      Math.min(255, Math.max(0, Math.round(r))),
      Math.min(255, Math.max(0, Math.round(g))),
      Math.min(255, Math.max(0, Math.round(b))),
    ];
  }

  /** Mean luminance helper for tests. */
  meanLuminance(rgb: [number, number, number]): number {
    return (rgb[0] + rgb[1] + rgb[2]) / 3;
  }
}
