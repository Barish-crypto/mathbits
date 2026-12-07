/**
 * Module J — Map Virtual Studio onto the existing 12 agents (NO 13th agent).
 */
import { AGENT_CATALOG, expectedAgentCount } from "../agents/agentRegistry.js";
import type { VideoClip } from "../agents/types.js";
import type { CameraPlan, VirtualStudioJobResult } from "./types.js";

/** Stable mapping: VP concerns → existing agent class names. */
export const VIRTUAL_PRODUCTION_AGENT_MAP = {
  shotIntent: "StoryboardAgent",
  layerAssets: "VisualGeneratorAgent",
  composeMp4: "VideoGeneratorAgent",
  qa: "QAInspectorAgent",
  orchestrate: "ManagerAgent",
  voice: "VoiceEditorAgent",
} as const;

/**
 * M20 Production QA concerns → existing agents (libraries under QAInspectorAgent).
 * Must NOT introduce a 13th BaseAgent.
 */
export const PRODUCTION_QA_VP_AGENT_MAP = {
  virtualSceneInspect: "QAInspectorAgent",
  productionQaCore: "QAInspectorAgent",
  safeCorrectionApprove: "ManagerAgent",
} as const;

/**
 * M21 creative concerns that touch VP (cinematography / compose) —
 * full map lives in creative/agentMapping.ts; mirror VP-relevant rows here.
 * Must NOT introduce a 13th BaseAgent.
 */
export const CREATIVE_VP_AGENT_MAP = {
  cinematographyPlan: "StoryboardAgent",
  adaptiveVpProduce: "ManagerAgent",
  vpCompose: "VideoGeneratorAgent",
  creativeQaFeedback: "QAInspectorAgent",
} as const;

export function assertNoThirteenthAgent(): void {
  const n = expectedAgentCount();
  if (n !== 12) {
    throw new Error(`Expected exactly 12 agents, found ${n}`);
  }
  if (AGENT_CATALOG.some((a) => /virtual|studio|camera_plan/i.test(a.className))) {
    throw new Error("Virtual Studio must not register a 13th BaseAgent");
  }
  const names = new Set(AGENT_CATALOG.map((a) => a.className));
  for (const cls of Object.values(VIRTUAL_PRODUCTION_AGENT_MAP)) {
    if (!names.has(cls)) {
      throw new Error(`VP mapping references missing agent ${cls}`);
    }
  }
}

/** Attach CameraPlan summary onto storyboard-shaped payload (helper, not a new agent). */
export function storyboardCameraPlanHints(plan: CameraPlan): {
  cameraPlanVersion: string;
  mode: string;
  shotCount: number;
  moves: string[];
  worldId: string;
} {
  return {
    cameraPlanVersion: plan.version,
    mode: plan.mode,
    shotCount: plan.shots.length,
    moves: plan.shots.map((s) => s.camera.move),
    worldId: plan.worldId,
  };
}

/** Adapt VP result into VideoGeneratorAgent composedOutput / liveClips. */
export function toVideoGeneratorInput(result: VirtualStudioJobResult): {
  assets: { sceneNumber: number; url: string }[];
  composedOutput: { path: string; provider: string; jobId: string };
  liveClips: VideoClip[];
} {
  return {
    assets: result.plan.shots.map((s, i) => ({
      sceneNumber: i + 1,
      url: `vp://shot/${s.id}`,
    })),
    composedOutput: {
      path: result.outputPath,
      provider: "virtual_studio_ffmpeg",
      jobId: result.jobId,
    },
    liveClips: [
      {
        sceneNumber: 1,
        clipUrl: result.outputPath.startsWith("file://")
          ? result.outputPath
          : `file://${result.outputPath}`,
        provider: "virtual_studio_ffmpeg",
        jobId: result.jobId,
      },
    ],
  };
}

export function virtualStudioProviderHints(result: VirtualStudioJobResult): string[] {
  return [...result.providerHints, "mapped:VideoGeneratorAgent"];
}
