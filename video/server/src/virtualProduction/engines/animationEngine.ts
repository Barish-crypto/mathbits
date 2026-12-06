/**
 * VirtualAnimationEngine — keyframe evaluation for objects/cameras/lights.
 */
import { lerp, lerpVec } from "../cinemaCamera.js";
import type { Vec3 } from "../types.js";
import type {
  AnimKeyframe,
  AnimTrack,
  SceneAnimation,
  VirtualScene,
} from "../scene/types.js";

function lerpKey(a: AnimKeyframe["value"], b: AnimKeyframe["value"], t: number): number | Vec3 {
  if (typeof a === "number" && typeof b === "number") return lerp(a, b, t);
  if (typeof a === "object" && typeof b === "object") return lerpVec(a, b, t);
  return a;
}

function sampleTrack(track: AnimTrack, timeSec: number): number | Vec3 | undefined {
  const keys = [...track.keys].sort((x, y) => x.t - y.t);
  if (keys.length === 0) return undefined;
  if (timeSec <= keys[0].t) return keys[0].value;
  if (timeSec >= keys[keys.length - 1].t) return keys[keys.length - 1].value;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (timeSec >= a.t && timeSec <= b.t) {
      const span = Math.max(1e-6, b.t - a.t);
      const u = (timeSec - a.t) / span;
      return lerpKey(a.value, b.value, u);
    }
  }
  return keys[keys.length - 1].value;
}

export class VirtualAnimationEngine {
  static createIdleAnimation(durationSec: number): SceneAnimation {
    return { durationSec, tracks: [] };
  }

  /** Default subject orbit-ish Y move for demos — proves objects animate. */
  static createSubjectBobTrack(objectId: string, durationSec: number): AnimTrack {
    return {
      id: `trk-${objectId}-y`,
      target: { type: "object", objectId, channel: "position" },
      keys: [
        { t: 0, value: { x: 0, y: 0.7, z: 0 } },
        { t: durationSec / 2, value: { x: 0.15, y: 0.95, z: 0.05 } },
        { t: durationSec, value: { x: 0, y: 0.7, z: 0 } },
      ],
    };
  }

  withSubjectDemoAnimation(scene: VirtualScene): VirtualScene {
    const subject = scene.objects.find((o) => o.id === "obj-subject") || scene.objects.find((o) => o.kind === "box");
    if (!subject) return scene;
    const track = VirtualAnimationEngine.createSubjectBobTrack(subject.id, scene.durationSec);
    return {
      ...scene,
      animation: {
        durationSec: scene.durationSec,
        tracks: [...scene.animation.tracks.filter((t) => t.id !== track.id), track],
      },
      updatedAt: new Date().toISOString(),
    };
  }

  evaluateScene(scene: VirtualScene, timeSec: number): VirtualScene {
    const t = Number.isFinite(timeSec) ? Math.max(0, timeSec) : 0;
    let objects = scene.objects.map((o) => ({
      ...o,
      transform: {
        position: { ...o.transform.position },
        rotationDeg: { ...o.transform.rotationDeg },
        scale: { ...o.transform.scale },
      },
    }));
    let cameras = scene.cameras.map((c) => ({
      ...c,
      state: {
        ...c.state,
        position: { ...c.state.position },
        lookAt: { ...c.state.lookAt },
      },
    }));
    let lights = scene.lights.map((l) => ({
      ...l,
      transform: {
        ...l.transform,
        position: { ...l.transform.position },
      },
    }));

    for (const track of scene.animation.tracks) {
      const v = sampleTrack(track, t);
      if (v === undefined) continue;
      const tgt = track.target;
      if (tgt.type === "object") {
        objects = objects.map((o) => {
          if (o.id !== tgt.objectId) return o;
          if (tgt.channel === "position" && typeof v === "object") {
            return { ...o, transform: { ...o.transform, position: v } };
          }
          if (tgt.channel === "rotationDeg" && typeof v === "object") {
            return { ...o, transform: { ...o.transform, rotationDeg: v } };
          }
          if (tgt.channel === "scale" && typeof v === "object") {
            return { ...o, transform: { ...o.transform, scale: v } };
          }
          return o;
        });
      } else if (tgt.type === "camera") {
        cameras = cameras.map((c) => {
          if (c.id !== tgt.cameraId) return c;
          if (tgt.channel === "position" && typeof v === "object") {
            return { ...c, state: { ...c.state, position: v } };
          }
          if (tgt.channel === "lookAt" && typeof v === "object") {
            return { ...c, state: { ...c.state, lookAt: v } };
          }
          if (tgt.channel === "fovDeg" && typeof v === "number") {
            return { ...c, state: { ...c.state, fovDeg: v } };
          }
          return c;
        });
      } else if (tgt.type === "light") {
        lights = lights.map((l) => {
          if (l.id !== tgt.lightId) return l;
          if (tgt.channel === "intensity" && typeof v === "number") {
            return { ...l, intensity: v };
          }
          if (tgt.channel === "position" && typeof v === "object") {
            return { ...l, transform: { ...l.transform, position: v } };
          }
          return l;
        });
      }
    }

    return { ...scene, objects, cameras, lights };
  }
}
