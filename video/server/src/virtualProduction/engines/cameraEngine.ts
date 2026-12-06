/**
 * VirtualCameraEngine — real camera transforms + projection (NOT zoom filter).
 */
import {
  clampFovDeg,
  evaluateCamera,
  projectPoint,
  viewBasis,
} from "../cinemaCamera.js";
import type { CameraState, Vec3 } from "../types.js";
import type { SceneCamera, VirtualScene } from "../scene/types.js";

export class VirtualCameraEngine {
  static createDefaultCamera(id = "cam-main"): SceneCamera {
    return {
      id,
      name: "Main Camera",
      active: true,
      state: {
        position: { x: 0, y: 1.2, z: 4 },
        lookAt: { x: 0, y: 1, z: 0 },
        fovDeg: 45,
        move: "static",
      },
    };
  }

  getActive(scene: VirtualScene): SceneCamera {
    return scene.cameras.find((c) => c.active) || scene.cameras[0] || VirtualCameraEngine.createDefaultCamera();
  }

  setActiveState(scene: VirtualScene, patch: Partial<CameraState>): VirtualScene {
    const cameras = scene.cameras.map((c) => {
      if (!c.active) return c;
      return {
        ...c,
        state: {
          ...c.state,
          ...patch,
          position: patch.position ? { ...c.state.position, ...patch.position } : c.state.position,
          lookAt: patch.lookAt ? { ...c.state.lookAt, ...patch.lookAt } : c.state.lookAt,
          fovDeg: patch.fovDeg !== undefined ? clampFovDeg(patch.fovDeg) : c.state.fovDeg,
        },
      };
    });
    return { ...scene, cameras, updatedAt: new Date().toISOString() };
  }

  /** Evaluate camera at absolute time (uses move presets when animation idle). */
  evaluateAt(scene: VirtualScene, timeSec: number): CameraState {
    const cam = this.getActive(scene);
    const dur = Math.max(0.001, scene.durationSec);
    const t = Math.min(1, Math.max(0, timeSec / dur));
    return evaluateCamera(cam.state, t);
  }

  project(worldPoint: Vec3, cam: CameraState, aspect: number) {
    return projectPoint(worldPoint, cam, aspect);
  }

  basis(cam: CameraState) {
    return viewBasis(cam);
  }

  /**
   * Proof helper: same world point must shift in NDC when FOV changes.
   * Used by tests to reject "camera config that doesn't affect render".
   */
  fovAffectsProjection(worldPoint: Vec3, base: CameraState, aspect: number): boolean {
    const a = projectPoint(worldPoint, { ...base, fovDeg: 30 }, aspect);
    const b = projectPoint(worldPoint, { ...base, fovDeg: 70 }, aspect);
    return Math.abs(a.x - b.x) > 1e-4 || Math.abs(a.y - b.y) > 1e-4;
  }
}
