/**
 * M19 — Canonical Virtual Scene document (shared interfaces).
 * Offline CPU raster + interactive viewport must both consume this schema.
 */
import type { CameraMove, CameraState, MeshPrim, RenderMode, Vec3, WorldLayer } from "../types.js";

export type Transform3 = {
  position: Vec3;
  rotationDeg: Vec3;
  scale: Vec3;
};

export type SceneObjectKind = "box" | "plane" | "empty";

export interface SceneObject {
  id: string;
  name: string;
  kind: SceneObjectKind;
  transform: Transform3;
  color: [number, number, number];
  /** For plane: which axis is thin — inferred from size like MeshPrim */
  size: Vec3;
  visible: boolean;
  assetId?: string;
}

export type LightKind = "directional" | "point" | "ambient";

export interface SceneLight {
  id: string;
  name: string;
  kind: LightKind;
  /** Directional: direction; Point: position */
  transform: Transform3;
  color: [number, number, number];
  intensity: number;
  enabled: boolean;
}

export interface SceneCamera {
  id: string;
  name: string;
  state: CameraState;
  active: boolean;
}

export type AnimTarget =
  | { type: "object"; objectId: string; channel: "position" | "rotationDeg" | "scale" }
  | { type: "camera"; cameraId: string; channel: "position" | "lookAt" | "fovDeg" }
  | { type: "light"; lightId: string; channel: "intensity" | "position" };

export interface AnimKeyframe {
  t: number;
  value: number | Vec3;
  easing?: "linear";
}

export interface AnimTrack {
  id: string;
  target: AnimTarget;
  keys: AnimKeyframe[];
}

export interface SceneAnimation {
  durationSec: number;
  tracks: AnimTrack[];
}

export interface VirtualSceneMeta {
  topic?: string;
  source?: "manual" | "prompt_to_world" | "storyboard" | "default" | "legacy_job";
  promptHints?: string[];
  honesty?: {
    renderMode: RenderMode;
    interactiveViewport: "real_projection" | "unimplemented";
    offlineRender: "cpu_software" | "gpu_unimplemented";
    notes: string[];
  };
}

/** Versioned scene document — save/reopen DoD. */
export interface VirtualScene {
  version: "m19.1";
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  mode: RenderMode;
  ambient: [number, number, number];
  objects: SceneObject[];
  lights: SceneLight[];
  cameras: SceneCamera[];
  /** Optional 2.5D layers when mode=2.5d */
  layers: WorldLayer[];
  animation: SceneAnimation;
  meta: VirtualSceneMeta;
}

export function identityTransform(position?: Partial<Vec3>): Transform3 {
  return {
    position: { x: position?.x ?? 0, y: position?.y ?? 0, z: position?.z ?? 0 },
    rotationDeg: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
  };
}

export function sceneObjectToMesh(o: SceneObject): MeshPrim {
  const sx = o.size.x * o.transform.scale.x;
  const sy = o.size.y * o.transform.scale.y;
  const sz = o.size.z * o.transform.scale.z;
  return {
    id: o.id,
    kind: o.kind === "plane" ? "plane" : "box",
    center: { ...o.transform.position },
    size: { x: sx, y: sy, z: sz },
    color: o.color,
  };
}

export function defaultCameraMove(): CameraMove {
  return "static";
}
