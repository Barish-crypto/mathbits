/**
 * Module G — Virtual timeline / shot → frame map.
 */
import { evaluateCamera } from "./cinemaCamera.js";
import type { CameraPlan, TimelineFrame } from "./types.js";

export function frameCountFor(plan: CameraPlan): number {
  return Math.max(1, Math.round(plan.durationSec * plan.fps));
}

export function buildTimeline(plan: CameraPlan): TimelineFrame[] {
  const n = frameCountFor(plan);
  const frames: TimelineFrame[] = [];
  for (let i = 0; i < n; i++) {
    const timeSec = i / plan.fps;
    const shot =
      plan.shots.find((s) => timeSec >= s.startSec && timeSec < s.endSec) ||
      plan.shots[plan.shots.length - 1];
    const span = Math.max(0.001, shot.endSec - shot.startSec);
    const shotLocalT = Math.min(1, Math.max(0, (timeSec - shot.startSec) / span));
    frames.push({
      index: i,
      timeSec,
      shotId: shot.id,
      shotLocalT,
      camera: evaluateCamera(shot.camera, shotLocalT),
    });
  }
  return frames;
}

export function shotAtTime(plan: CameraPlan, timeSec: number) {
  return (
    plan.shots.find((s) => timeSec >= s.startSec && timeSec < s.endSec) ||
    plan.shots[plan.shots.length - 1]
  );
}
