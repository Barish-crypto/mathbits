/**
 * M15.6V Virtual Production — shared types (CameraPlan, world, render).
 */

export type Vec3 = { x: number; y: number; z: number };

export type CameraMove =
  | "static"
  | "dolly_in"
  | "dolly_out"
  | "pan_left"
  | "pan_right"
  | "orbit"
  | "crane_up";

export type RenderMode = "2.5d" | "true3d";

export interface CameraState {
  position: Vec3;
  lookAt: Vec3;
  fovDeg: number;
  move: CameraMove;
}

export interface CameraShot {
  id: string;
  startSec: number;
  endSec: number;
  subject?: string;
  mood?: string;
  camera: CameraState;
}

export interface CameraPlan {
  version: "1.0";
  worldId: string;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  mode: RenderMode;
  shots: CameraShot[];
  topic?: string;
  source?: "freellm" | "fallback" | "manual";
}

export type LayerRole = "bg" | "mid" | "fg" | "subject";

export interface WorldLayer {
  id: string;
  role: LayerRole;
  /** Depth — larger z = farther */
  z: number;
  /** Procedural RGB fill 0–255 */
  color: [number, number, number];
  /** Optional image path (PNG/JPG) — when missing, procedural fill */
  imagePath?: string;
  label?: string;
}

export interface MeshPrim {
  id: string;
  kind: "box" | "plane";
  center: Vec3;
  size: Vec3;
  color: [number, number, number];
}

export interface VirtualWorld {
  id: string;
  layers: WorldLayer[];
  meshes: MeshPrim[];
  ambient: [number, number, number];
  lightDir: Vec3;
}

export interface TimelineFrame {
  index: number;
  timeSec: number;
  shotId: string;
  shotLocalT: number;
  camera: CameraState;
}

export interface VirtualStudioJobRequest {
  topic: string;
  durationSec?: number;
  mode?: RenderMode;
  fps?: number;
  width?: number;
  height?: number;
  script?: string;
  /** Prefer FreeLLM when configured */
  useFreeLlm?: boolean;
  /** Optional output directory override */
  outDir?: string;
  jobId?: string;
  /** M17.1 Prompt Intelligence Virtual Studio camera/scene craft. */
  promptCraftHint?: string;
}

export interface VirtualStudioJobResult {
  jobId: string;
  plan: CameraPlan;
  outputPath: string;
  frameCount: number;
  mode: RenderMode;
  durationSec: number;
  ffprobeDurationSec?: number;
  providerHints: string[];
  workDir: string;
  /** Structural ffprobe gate — produce must not claim success when false. */
  gatePassed?: boolean;
  gateFailReasons?: string[];
}

/** Thrown when FFmpeg/compose or shared ffprobe gate fails — maps to non-success API. */
export class VirtualStudioComposeError extends Error {
  readonly status = "failed" as const;
  readonly jobId?: string;
  readonly outputPath?: string;
  readonly failReasons: string[];

  constructor(
    message: string,
    opts?: { jobId?: string; outputPath?: string; failReasons?: string[] }
  ) {
    super(message);
    this.name = "VirtualStudioComposeError";
    this.jobId = opts?.jobId;
    this.outputPath = opts?.outputPath;
    this.failReasons = opts?.failReasons ?? [message];
  }
}
