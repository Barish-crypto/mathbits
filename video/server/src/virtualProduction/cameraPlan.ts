/**
 * Module C — CameraPlan schema validate + normalize + fallback builder.
 */
import type { CameraMove, CameraPlan, CameraShot, RenderMode } from "./types.js";

const MOVES: ReadonlySet<string> = new Set([
  "static",
  "dolly_in",
  "dolly_out",
  "pan_left",
  "pan_right",
  "orbit",
  "crane_up",
]);

export function clampDuration(sec: number): number {
  if (!Number.isFinite(sec)) return 8;
  return Math.min(60, Math.max(2, Math.round(sec * 10) / 10));
}

export function clampFps(fps: number): number {
  if (!Number.isFinite(fps)) return 24;
  if (fps === 25 || fps === 30) return fps;
  return 24;
}

function asMove(v: unknown): CameraMove {
  return MOVES.has(String(v)) ? (String(v) as CameraMove) : "dolly_in";
}

function asMode(v: unknown): RenderMode {
  return v === "true3d" ? "true3d" : "2.5d";
}

function num(v: unknown, fallback: number): number {
  const fb = typeof fallback === "number" && Number.isFinite(fallback) ? fallback : 0;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fb;
}

/** Validate / coerce unknown JSON into CameraPlan. Throws if irreparable. */
export function normalizeCameraPlan(
  raw: unknown,
  defaults?: Partial<CameraPlan>
): CameraPlan {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const durationSec = clampDuration(num(obj.durationSec, defaults?.durationSec ?? 8));
  const fps = clampFps(num(obj.fps, defaults?.fps ?? 24));
  const width = Math.min(1080, Math.max(320, Math.round(num(obj.width, defaults?.width ?? 540))));
  const height = Math.min(1920, Math.max(480, Math.round(num(obj.height, defaults?.height ?? 960))));
  const mode = asMode(obj.mode ?? defaults?.mode ?? "2.5d");
  const worldId = String(obj.worldId || defaults?.worldId || "studio-default");
  const topic = obj.topic != null ? String(obj.topic) : defaults?.topic;

  const shotsRaw = Array.isArray(obj.shots) ? obj.shots : [];
  let shots: CameraShot[] = [];
  for (let i = 0; i < shotsRaw.length; i++) {
    const s = shotsRaw[i];
    if (!s || typeof s !== "object") continue;
    const r = s as Record<string, unknown>;
    const cam = (r.camera && typeof r.camera === "object" ? r.camera : {}) as Record<
      string,
      unknown
    >;
    const pos = (cam.position && typeof cam.position === "object" ? cam.position : {}) as Record<
      string,
      unknown
    >;
    const look = (cam.lookAt && typeof cam.lookAt === "object" ? cam.lookAt : {}) as Record<
      string,
      unknown
    >;
    const shot: CameraShot = {
      id: String(r.id || `s${i + 1}`),
      startSec: num(r.startSec, 0),
      endSec: num(r.endSec, durationSec),
      camera: {
        position: {
          x: num(pos.x, 0),
          y: num(pos.y, 1.2),
          z: num(pos.z, 4),
        },
        lookAt: {
          x: num(look.x, 0),
          y: num(look.y, 1),
          z: num(look.z, 0),
        },
        fovDeg: Math.min(90, Math.max(25, num(cam.fovDeg, 45))),
        move: asMove(cam.move),
      },
    };
    if (r.subject != null) shot.subject = String(r.subject);
    if (r.mood != null) shot.mood = String(r.mood);
    shots.push(shot);
  }

  if (shots.length === 0) {
    shots = buildFallbackCameraPlan({
      topic: topic || "virtual studio",
      durationSec,
      mode,
      fps,
      width,
      height,
    }).shots;
  }

  shots = normalizeShotCoverage(shots, durationSec);

  return {
    version: "1.0",
    worldId,
    durationSec,
    fps,
    width,
    height,
    mode,
    shots,
    topic,
    source: (obj.source as CameraPlan["source"]) || defaults?.source || "manual",
  };
}

/** Ensure shots cover [0, duration] without overlaps. */
export function normalizeShotCoverage(shots: CameraShot[], durationSec: number): CameraShot[] {
  const dur =
    typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : 8;
  const sorted = [...shots].sort((a, b) => {
    const as = Number.isFinite(a.startSec) ? a.startSec : 0;
    const bs = Number.isFinite(b.startSec) ? b.startSec : 0;
    return as - bs;
  });
  const out: CameraShot[] = [];
  let cursor = 0;
  for (const s of sorted) {
    const rawStart = Number.isFinite(s.startSec) ? s.startSec : cursor;
    const rawEnd = Number.isFinite(s.endSec) ? s.endSec : rawStart + 0.2;
    const start = Math.max(0, Math.min(dur, rawStart));
    let end = Math.max(start + 0.2, Math.min(dur, rawEnd));
    if (start < cursor) {
      // clip overlap
      if (end <= cursor) continue;
      out.push({ ...s, startSec: cursor, endSec: end });
      cursor = end;
      continue;
    }
    if (start > cursor && out.length > 0) {
      // extend previous to fill gap
      out[out.length - 1] = { ...out[out.length - 1], endSec: start };
    } else if (start > cursor) {
      out.push({
        ...s,
        id: `${s.id}-pad`,
        startSec: cursor,
        endSec: start,
        camera: { ...s.camera, move: "static" },
      });
    }
    out.push({ ...s, startSec: start, endSec: end });
    cursor = end;
  }
  if (out.length === 0) {
    return [
      {
        id: "s1",
        startSec: 0,
        endSec: dur,
        camera: {
          position: { x: 0, y: 1.2, z: 4 },
          lookAt: { x: 0, y: 1, z: 0 },
          fovDeg: 45,
          move: "dolly_in",
        },
      },
    ];
  }
  if (cursor < dur) {
    out[out.length - 1] = { ...out[out.length - 1], endSec: dur };
  }
  return out;
}

export function buildFallbackCameraPlan(opts: {
  topic: string;
  durationSec?: number;
  mode?: RenderMode;
  fps?: number;
  width?: number;
  height?: number;
}): CameraPlan {
  const durationSec = clampDuration(opts.durationSec ?? 8);
  const mode = opts.mode === "true3d" ? "true3d" : "2.5d";
  const third = durationSec / 3;
  const moves: CameraMove[] =
    mode === "true3d"
      ? ["orbit", "dolly_in", "crane_up"]
      : ["dolly_in", "pan_right", "dolly_out"];

  const shots: CameraShot[] = [
    {
      id: "s1",
      startSec: 0,
      endSec: third,
      subject: `${opts.topic} hook`,
      mood: "energetic",
      camera: {
        position: { x: 0.2, y: 1.3, z: 4.2 },
        lookAt: { x: 0, y: 1, z: 0 },
        fovDeg: 48,
        move: moves[0],
      },
    },
    {
      id: "s2",
      startSec: third,
      endSec: third * 2,
      subject: `${opts.topic} body`,
      mood: "focused",
      camera: {
        position: { x: -0.4, y: 1.1, z: 3.4 },
        lookAt: { x: 0, y: 0.9, z: 0 },
        fovDeg: 42,
        move: moves[1],
      },
    },
    {
      id: "s3",
      startSec: third * 2,
      endSec: durationSec,
      subject: `${opts.topic} close`,
      mood: "resolve",
      camera: {
        position: { x: 0, y: 1.4, z: 3.0 },
        lookAt: { x: 0, y: 1.05, z: 0 },
        fovDeg: 40,
        move: moves[2],
      },
    },
  ];

  return {
    version: "1.0",
    worldId: "studio-default",
    durationSec,
    fps: clampFps(num(opts.fps, 24)),
    width: Math.min(1080, Math.max(320, Math.round(num(opts.width, 540)))),
    height: Math.min(1920, Math.max(480, Math.round(num(opts.height, 960)))),
    mode,
    shots,
    topic: opts.topic,
    source: "fallback",
  };
}

export function assertCameraPlanValid(plan: CameraPlan): void {
  if (plan.version !== "1.0") throw new Error("CameraPlan.version must be 1.0");
  if (plan.shots.length < 1) throw new Error("CameraPlan needs ≥1 shot");
  if (
    !Number.isFinite(plan.durationSec) ||
    plan.durationSec < 2 ||
    plan.durationSec > 60
  ) {
    throw new Error("durationSec out of range");
  }
}
