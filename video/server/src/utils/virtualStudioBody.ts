/** Shared Virtual Studio plan/produce body coercion. */

import { finiteOr } from "./finiteNumber.js";

export type VirtualStudioBodyOpts = {
  defaultDurationSec: number;
};

export type VirtualStudioBody = {
  topic: string;
  durationSec: number;
  mode: "2.5d" | "true3d";
  fps: number;
  width: number;
  height: number;
  script?: string;
  useFreeLlm: boolean;
  jobId?: string;
};

export function virtualStudioNumericBody(
  body: Record<string, unknown> | null | undefined,
  opts: VirtualStudioBodyOpts
): VirtualStudioBody {
  const b = body || {};
  return {
    topic: String(b.topic || "virtual studio"),
    durationSec: finiteOr(b.durationSec, opts.defaultDurationSec),
    mode: b.mode === "true3d" ? "true3d" : "2.5d",
    fps: finiteOr(b.fps, 24),
    width: finiteOr(b.width, 540),
    height: finiteOr(b.height, 960),
    script: b.script ? String(b.script) : undefined,
    useFreeLlm: b.useFreeLlm !== false,
    jobId: b.jobId ? String(b.jobId) : undefined,
  };
}
