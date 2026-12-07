/**
 * Optional free-live pipeline hook for virtual studio compose.
 * Does not add a 13th agent — feeds VideoGeneratorAgent like classic FFmpeg.
 */
import type { AgentContext } from "../agents/types.js";
import { VideoGeneratorAgent } from "../agents/videoGenerator.js";
import { finiteOr } from "../utils/finiteNumber.js";
import {
  assertNoThirteenthAgent,
  storyboardCameraPlanHints,
  toVideoGeneratorInput,
  virtualStudioProviderHints,
} from "./agentMapping.js";
import { clampDuration, clampFps } from "./cameraPlan.js";
import { runVirtualStudioJob } from "./studio.js";
import type { RenderMode, VirtualStudioJobResult } from "./types.js";
import { VirtualStudioComposeError } from "./types.js";

export interface VirtualStudioPipelineOpts {
  topic: string;
  durationSec?: number;
  mode?: RenderMode;
  script?: string;
  useFreeLlm?: boolean;
  jobId?: string;
  width?: number;
  height?: number;
  fps?: number;
  /** M17.1 Prompt Intelligence VS camera craft — passed to FreeLLM planner. */
  promptCraftHint?: string;
}

/** Pure geometry/fps normalize — NaN opts never reach ffmpeg/studio. */
export function normalizeVirtualStudioPipelineGeometry(opts: {
  durationSec?: number;
  width?: number;
  height?: number;
  fps?: number;
}): { durationSec: number; width: number; height: number; fps: number } {
  return {
    durationSec: clampDuration(finiteOr(opts.durationSec, 6)),
    fps: clampFps(finiteOr(opts.fps, 24)),
    width: Math.min(1080, Math.max(320, Math.round(finiteOr(opts.width, 540)))),
    height: Math.min(1920, Math.max(480, Math.round(finiteOr(opts.height, 960)))),
  };
}

/**
 * Run VP compose and return VideoGenerator-compatible payload + meta.
 */
export async function produceViaVirtualStudio(
  opts: VirtualStudioPipelineOpts,
  ctx?: AgentContext
): Promise<{
  result: VirtualStudioJobResult;
  videoGeneratorInput: ReturnType<typeof toVideoGeneratorInput>;
  videoGeneratorOutput: Awaited<ReturnType<VideoGeneratorAgent["execute"]>>;
  storyboardHints: ReturnType<typeof storyboardCameraPlanHints>;
}> {
  assertNoThirteenthAgent();
  const { durationSec, width, height, fps } = normalizeVirtualStudioPipelineGeometry(opts);
  const result = await runVirtualStudioJob({
    topic: opts.topic,
    durationSec,
    mode: opts.mode ?? "2.5d",
    script: opts.script,
    useFreeLlm: opts.useFreeLlm !== false,
    jobId: opts.jobId,
    width,
    height,
    fps,
    promptCraftHint: opts.promptCraftHint,
  });

  if (result.gatePassed === false) {
    throw new VirtualStudioComposeError(
      `vp_ffprobe_gate_failed:${(result.gateFailReasons || []).join(",")}`,
      {
        jobId: result.jobId,
        outputPath: result.outputPath,
        failReasons: result.gateFailReasons || ["gate_failed"],
      }
    );
  }

  const videoGeneratorInput = toVideoGeneratorInput(result);
  const agent = new VideoGeneratorAgent();
  const agentCtx: AgentContext = ctx || {
    workflowId: result.jobId,
    jobId: result.jobId,
    userId: "virtual-studio",
    budgetCents: 0,
    spentCents: 0,
    logger: (level, msg, meta) => {
      if (level === "error") console.error(msg, meta);
    },
  };

  const videoGeneratorOutput = await agent.execute(videoGeneratorInput, agentCtx);
  if (!videoGeneratorOutput.success) {
    throw new VirtualStudioComposeError(
      `video_generator_failed:${videoGeneratorOutput.error || "unknown"}`,
      {
        jobId: result.jobId,
        outputPath: result.outputPath,
        failReasons: [`video_generator_failed:${videoGeneratorOutput.error || "unknown"}`],
      }
    );
  }
  ctx?.logger?.("info", "produceViaVirtualStudio mapped to VideoGeneratorAgent", {
    jobId: result.jobId,
    providers: virtualStudioProviderHints(result),
  });

  return {
    result,
    videoGeneratorInput,
    videoGeneratorOutput,
    storyboardHints: storyboardCameraPlanHints(result.plan),
  };
}
