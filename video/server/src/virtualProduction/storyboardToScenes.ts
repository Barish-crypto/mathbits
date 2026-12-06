/**
 * Storyboard beats → VirtualScene list (StoryboardAgent mapping — no 13th agent).
 */
import { applyHardwareCapsToGeometry } from "./hardwareCaps.js";
import {
  VirtualAnimationEngine,
  VirtualCameraEngine,
  VirtualWorldEngine,
} from "./engines/index.js";
import type { CameraMove, RenderMode } from "./types.js";
import type { VirtualScene } from "./scene/types.js";
import { saveVirtualScene } from "./scene/store.js";

export type StoryboardBeat = {
  id?: string;
  sceneNumber?: number;
  title?: string;
  description?: string;
  durationSec?: number;
  cameraMove?: string;
  mood?: string;
};

export type StoryboardToScenesResult = {
  scenes: VirtualScene[];
  scenePaths: string[];
  beatCount: number;
  mappedAgent: "StoryboardAgent";
};

function moveFromBeat(beat: StoryboardBeat, index: number): CameraMove {
  const raw = String(beat.cameraMove || beat.mood || beat.description || "").toLowerCase();
  if (/dolly.?in|push/.test(raw)) return "dolly_in";
  if (/dolly.?out|pull/.test(raw)) return "dolly_out";
  if (/orbit|circle/.test(raw)) return "orbit";
  if (/crane|rise|up/.test(raw)) return "crane_up";
  if (/pan.?left|left/.test(raw)) return "pan_left";
  if (/pan.?right|right/.test(raw)) return "pan_right";
  const cycle: CameraMove[] = ["dolly_in", "orbit", "pan_right", "crane_up"];
  return cycle[index % cycle.length];
}

export function normalizeBeats(input: unknown): StoryboardBeat[] {
  if (Array.isArray(input) && input.length) {
    return input.map((b, i) => {
      if (typeof b === "string") return { id: `beat-${i + 1}`, title: b, description: b };
      const o = (b || {}) as StoryboardBeat;
      return {
        id: o.id || `beat-${i + 1}`,
        sceneNumber: o.sceneNumber ?? i + 1,
        title: o.title || o.description || `Beat ${i + 1}`,
        description: o.description || o.title || "",
        durationSec: o.durationSec,
        cameraMove: o.cameraMove,
        mood: o.mood,
      };
    });
  }
  return [
    { id: "beat-1", title: "Hook", description: "opening hook dolly in", durationSec: 2 },
    { id: "beat-2", title: "Value", description: "orbit product value", durationSec: 2 },
    { id: "beat-3", title: "CTA", description: "crane up call to action", durationSec: 2 },
  ];
}

export function storyboardToScenes(opts: {
  topic: string;
  beats?: unknown;
  mode?: RenderMode;
  persist?: boolean;
}): StoryboardToScenesResult {
  const beats = normalizeBeats(opts.beats);
  const world = new VirtualWorldEngine();
  const cam = new VirtualCameraEngine();
  const anim = new VirtualAnimationEngine();
  const scenes: VirtualScene[] = [];
  const scenePaths: string[] = [];

  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i];
    const geom = applyHardwareCapsToGeometry({
      durationSec: beat.durationSec ?? Math.max(2, 6 / beats.length),
      width: 540,
      height: 960,
      fps: 24,
    });
    let scene = world.createDefaultScene({
      topic: `${opts.topic} — ${beat.title}`,
      mode: opts.mode ?? "true3d",
      width: geom.width,
      height: geom.height,
      fps: geom.fps,
      durationSec: geom.durationSec,
      source: "storyboard",
      name: `SB ${beat.sceneNumber ?? i + 1}: ${beat.title}`.slice(0, 80),
    });
    scene = cam.setActiveState(scene, {
      move: moveFromBeat(beat, i),
      fovDeg: 40 + (i % 3) * 5,
    });
    scene = anim.withSubjectDemoAnimation(scene);
    scene = {
      ...scene,
      meta: {
        ...scene.meta,
        source: "storyboard",
        promptHints: [beat.description || beat.title || ""].filter(Boolean),
        honesty: {
          renderMode: scene.mode,
          interactiveViewport: "real_projection",
          offlineRender: "cpu_software",
          notes: ["Materialized from storyboard beats → StoryboardAgent mapping (no 13th agent)"],
        },
      },
    };
    scenes.push(scene);
    if (opts.persist !== false) scenePaths.push(saveVirtualScene(scene));
  }

  return {
    scenes,
    scenePaths,
    beatCount: beats.length,
    mappedAgent: "StoryboardAgent",
  };
}
