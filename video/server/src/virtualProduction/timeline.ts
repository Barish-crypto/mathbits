/**
 * Module G — Virtual timeline / shot → frame map.
 */
import { evaluateCamera } from "./cinemaCamera.js";
import type { CameraPlan, TimelineFrame } from "./types.js";

export function frameCountFor(plan: CameraPlan): number {
  const dur =
    typeof plan.durationSec === "number" && Number.isFinite(plan.durationSec) && plan.durationSec > 0
      ? plan.durationSec
      : 8;
  const fps =
    typeof plan.fps === "number" && Number.isFinite(plan.fps) && plan.fps > 0 ? plan.fps : 24;
  const n = Math.round(dur * fps);
  return Number.isFinite(n) && n >= 1 ? n : 1;
}

export function buildTimeline(plan: CameraPlan): TimelineFrame[] {
  const n = frameCountFor(plan);
  const fps =
    typeof plan.fps === "number" && Number.isFinite(plan.fps) && plan.fps > 0 ? plan.fps : 24;
  const frames: TimelineFrame[] = [];
  for (let i = 0; i < n; i++) {
    const timeSec = i / fps;
    const shot =
      plan.shots.find((s) => timeSec >= s.startSec && timeSec < s.endSec) ||
      plan.shots[plan.shots.length - 1];
    const end =
      typeof shot.endSec === "number" && Number.isFinite(shot.endSec) ? shot.endSec : timeSec + 0.001;
    const start =
      typeof shot.startSec === "number" && Number.isFinite(shot.startSec) ? shot.startSec : 0;
    const span = Math.max(0.001, end - start);
    const shotLocalT = Math.min(1, Math.max(0, (timeSec - start) / span));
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
  const t = typeof timeSec === "number" && Number.isFinite(timeSec) ? timeSec : 0;
  return (
    plan.shots.find((s) => {
      const start = typeof s.startSec === "number" && Number.isFinite(s.startSec) ? s.startSec : 0;
      const end = typeof s.endSec === "number" && Number.isFinite(s.endSec) ? s.endSec : start;
      return t >= start && t < end;
    }) || plan.shots[plan.shots.length - 1]
  );
}
