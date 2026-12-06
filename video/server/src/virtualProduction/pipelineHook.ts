/**
 * Optional free-live pipeline hook for virtual studio compose.
 * Does not add a 13th agent — feeds VideoGeneratorAgent like classic FFmpeg.
 */
import type { AgentContext } from "../agents/types.js";
import { VideoGeneratorAgent } from "../agents/videoGenerator.js";
import {
  assertNoThirteenthAgent,
  storyboardCameraPlanHints,
  toVideoGeneratorInput,
  virtualStudioProviderHints,
} from "./agentMapping.js";
import { runVirtualStudioJob } from "./studio.js";
import type { RenderMode, VirtualStudioJobResult } from "./types.js";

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
  const result = await runVirtualStudioJob({
    topic: opts.topic,
    durationSec: opts.durationSec ?? 6,
    mode: opts.mode ?? "2.5d",
    script: opts.script,
    useFreeLlm: opts.useFreeLlm !== false,
    jobId: opts.jobId,
    width: opts.width ?? 540,
    height: opts.height ?? 960,
    fps: opts.fps ?? 24,
  });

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
