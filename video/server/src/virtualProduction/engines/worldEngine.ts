/**
 * VirtualWorldEngine — scene graph CRUD + serialize helpers.
 */
import { randomUUID } from "node:crypto";
import type { MeshPrim, RenderMode, VirtualWorld } from "../types.js";
import {
  identityTransform,
  sceneObjectToMesh,
  type SceneObject,
  type VirtualScene,
} from "../scene/types.js";
import { VirtualCameraEngine } from "./cameraEngine.js";
import { VirtualLightingEngine } from "./lightingEngine.js";
import { VirtualAnimationEngine } from "./animationEngine.js";
import { VirtualAssetSystem } from "./assetSystem.js";

export class VirtualWorldEngine {
  createDefaultScene(opts?: {
    id?: string;
    name?: string;
    topic?: string;
    mode?: RenderMode;
    width?: number;
    height?: number;
    fps?: number;
    durationSec?: number;
    source?: VirtualScene["meta"]["source"];
  }): VirtualScene {
    const now = new Date().toISOString();
    const mode = opts?.mode ?? "true3d";
    const topic = opts?.topic || "studio";
    const assets = new VirtualAssetSystem();
    const pack = assets.defaultStudioPack(topic);

    const cameras = [VirtualCameraEngine.createDefaultCamera()];
    const lights = VirtualLightingEngine.createDefaultLights();
    const objects = pack.objects;
    const layers = pack.layers;

    const scene: VirtualScene = {
      version: "m19.1",
      id: opts?.id || `scene-${randomUUID().slice(0, 8)}`,
      name: opts?.name || `VP ${topic}`.slice(0, 80),
      createdAt: now,
      updatedAt: now,
      width: opts?.width ?? 540,
      height: opts?.height ?? 960,
      fps: opts?.fps ?? 24,
      durationSec: opts?.durationSec ?? 4,
      mode,
      ambient: [28, 30, 38],
      objects,
      lights,
      cameras,
      layers,
      animation: VirtualAnimationEngine.createIdleAnimation(opts?.durationSec ?? 4),
      meta: {
        topic,
        source: opts?.source ?? "default",
        promptHints: [],
        honesty: {
          renderMode: mode,
          interactiveViewport: "real_projection",
          offlineRender: "cpu_software",
          notes: [
            mode === "2.5d"
              ? "2.5d = layered parallax, not mesh perspective"
              : "true3d = CPU software raster with real camera projection",
            "GPU offline render: unimplemented on this milestone unless proven",
          ],
        },
      },
    };
    return scene;
  }

  upsertObject(scene: VirtualScene, obj: SceneObject): VirtualScene {
    const objects = [...scene.objects];
    const i = objects.findIndex((o) => o.id === obj.id);
    if (i >= 0) objects[i] = obj;
    else objects.push(obj);
    return { ...scene, objects, updatedAt: new Date().toISOString() };
  }

  removeObject(scene: VirtualScene, objectId: string): VirtualScene {
    return {
      ...scene,
      objects: scene.objects.filter((o) => o.id !== objectId),
      updatedAt: new Date().toISOString(),
    };
  }

  setObjectTransform(
    scene: VirtualScene,
    objectId: string,
    patch: Partial<SceneObject["transform"]>
  ): VirtualScene {
    const objects = scene.objects.map((o) => {
      if (o.id !== objectId) return o;
      return {
        ...o,
        transform: {
          position: { ...o.transform.position, ...patch.position },
          rotationDeg: { ...o.transform.rotationDeg, ...patch.rotationDeg },
          scale: { ...o.transform.scale, ...patch.scale },
        },
      };
    });
    return { ...scene, objects, updatedAt: new Date().toISOString() };
  }

  /** Flatten scene → legacy VirtualWorld for existing raster path. */
  toVirtualWorld(scene: VirtualScene, atTimeSec = 0): VirtualWorld {
    const anim = new VirtualAnimationEngine();
    const posed = anim.evaluateScene(scene, atTimeSec);
    const lightEng = new VirtualLightingEngine();
    const primary = lightEng.primaryDirectional(posed);
    const meshes: MeshPrim[] = posed.objects
      .filter((o) => o.visible && o.kind !== "empty")
      .map(sceneObjectToMesh);
    return {
      id: posed.id,
      layers: posed.layers,
      meshes,
      ambient: posed.ambient,
      lightDir: primary,
    };
  }

  cloneWithId(scene: VirtualScene, id?: string): VirtualScene {
    const now = new Date().toISOString();
    return {
      ...structuredClone(scene),
      id: id || `scene-${randomUUID().slice(0, 8)}`,
      createdAt: now,
      updatedAt: now,
    };
  }

  validate(scene: VirtualScene): { ok: boolean; errors: string[] } {
    const errors: string[] = [];
    if (scene.version !== "m19.1") errors.push("bad_version");
    if (!scene.id) errors.push("missing_id");
    if (!scene.cameras.some((c) => c.active)) errors.push("no_active_camera");
    if (scene.mode === "true3d" && scene.objects.filter((o) => o.visible).length < 1) {
      errors.push("no_visible_objects");
    }
    return { ok: errors.length === 0, errors };
  }
}

export function makeBoxObject(
  id: string,
  name: string,
  position: { x: number; y: number; z: number },
  size: { x: number; y: number; z: number },
  color: [number, number, number]
): SceneObject {
  return {
    id,
    name,
    kind: "box",
    transform: identityTransform(position),
    size,
    color,
    visible: true,
  };
}
