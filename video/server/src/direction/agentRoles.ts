/**
 * M30.1 cinematic responsibilities mapped onto the EXISTING 12 registry agents
 * (src/agents/agentRegistry.ts). No new agent framework: each logical role
 * names the registry agent that owns it and the direction module that does the work.
 */
import type { AgentStageLog } from "../workflows/pipelineTypes.js";
import type { DirectedSequence } from "./types.js";

export type CinematicRole =
  | "creative_director"
  | "script_narrative"
  | "storyboard"
  | "shot_planning"
  | "visual_asset"
  | "virtual_production"
  | "camera"
  | "lighting_composition"
  | "continuity"
  | "audio_editing"
  | "rendering"
  | "cinematic_qa";

export type CinematicPhase = "plan" | "assets" | "render" | "qa";

export interface CinematicResponsibility {
  role: CinematicRole;
  label: string;
  /** className from AGENT_CATALOG. */
  agent: string;
  /** Registry stage of that agent. */
  registryStage: string;
  modules: string[];
  phases: CinematicPhase[];
  duty: string;
}

export const CINEMATIC_RESPONSIBILITIES: readonly CinematicResponsibility[] = [
  {
    role: "creative_director",
    label: "Creative Director",
    agent: "ManagerAgent",
    registryStage: "manager",
    modules: ["direction/director.ts", "direction/styleProfiles.ts"],
    phases: ["plan", "assets"],
    duty: "reads the brief, picks the visual approach and style, reviews the sequence and approves it after assets",
  },
  {
    role: "script_narrative",
    label: "Script / Narrative",
    agent: "ScriptwriterAgent",
    registryStage: "script",
    modules: ["direction/narrationSegments.ts", "direction/visualConcepts.ts"],
    phases: ["plan"],
    duty: "splits narration into timed beats with narrative purpose and visual concepts",
  },
  {
    role: "storyboard",
    label: "Storyboard",
    agent: "StoryboardAgent",
    registryStage: "storyboard",
    modules: ["direction/director.ts"],
    phases: ["plan"],
    duty: "turns beats into an ordered shot list; StoryboardAgent shot types are tie-breakers",
  },
  {
    role: "shot_planning",
    label: "Shot Planning",
    agent: "StoryboardAgent",
    registryStage: "storyboard",
    modules: ["direction/shotSpec.ts"],
    phases: ["plan"],
    duty: "shot type, lens, depth of field and composition per shot; validates the shot list",
  },
  {
    role: "visual_asset",
    label: "Visual Asset",
    agent: "VisualGeneratorAgent",
    registryStage: "visual_generation",
    modules: ["direction/shotAssets.ts", "direction/visualAlignment.ts"],
    phases: ["assets"],
    duty: "fetches stock per shot and scores lexical-metadata alignment (no vision model)",
  },
  {
    role: "virtual_production",
    label: "Virtual Production",
    agent: "VideoGeneratorAgent",
    registryStage: "video_generation",
    modules: ["direction/sceneComposer.ts", "direction/proceduralShot.ts"],
    phases: ["assets", "render"],
    duty: "chooses the production mode per shot and builds the composition graph",
  },
  {
    role: "camera",
    label: "Camera",
    agent: "VideoGeneratorAgent",
    registryStage: "video_generation",
    modules: ["direction/virtualCamera.ts", "direction/easing.ts"],
    phases: ["plan", "render"],
    duty: "keyframed camera paths on stills (2D transform, honestly labelled)",
  },
  {
    role: "lighting_composition",
    label: "Lighting / Composition",
    agent: "VideoGeneratorAgent",
    registryStage: "video_generation",
    modules: ["direction/styleProfiles.ts", "direction/shotSpec.ts"],
    phases: ["render"],
    duty: "applies one reel-wide grade with per-purpose intensity and the planned compositions",
  },
  {
    role: "continuity",
    label: "Continuity",
    agent: "CharacterDesignerAgent",
    registryStage: "character_design",
    modules: ["direction/visualDiversity.ts", "direction/dhash.ts"],
    phases: ["assets"],
    duty: "tracks deliberate reframes vs unintended asset repeats",
  },
  {
    role: "audio_editing",
    label: "Audio / Editing",
    agent: "VoiceEditorAgent",
    registryStage: "voice_generation",
    modules: ["direction/editingEngine.ts"],
    phases: ["plan", "render"],
    duty: "cut timing, word-gap snapping and transitions",
  },
  {
    role: "rendering",
    label: "Rendering",
    agent: "VideoGeneratorAgent",
    registryStage: "video_generation",
    modules: ["direction/virtualCamera.ts", "direction/sceneComposer.ts", "direction/editingEngine.ts"],
    phases: ["render"],
    duty: "compiles cameras, composition graphs and the xfade chain into the MP4",
  },
  {
    role: "cinematic_qa",
    label: "Cinematic QA",
    agent: "QAInspectorAgent",
    registryStage: "qa",
    modules: ["direction/cinematicQa.ts", "direction/revisionPlanner.ts", "direction/director.ts"],
    phases: ["qa"],
    duty: "measures the final MP4 and plans targeted per-shot revisions",
  },
];

export const CINEMATIC_STAGE_PREFIX = "cinematic_";

function countBy(values: string[]): string {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].map(([k, n]) => `${k}×${n}`).join(", ");
}

function evidenceFor(role: CinematicRole, phase: CinematicPhase, seq: DirectedSequence): string {
  const shots = seq.shots ?? [];
  switch (role) {
    case "creative_director":
      return phase === "plan"
        ? `style ${seq.style?.id}; ${seq.approach}`
        : `${seq.approved ? "approved" : "not approved"} with ${(seq.notes ?? []).length} notes`;
    case "script_narrative":
      return `${(seq.segments ?? []).length} beats: ${(seq.segments ?? []).map((s) => s.purpose).join("→")}`;
    case "storyboard":
      return `${shots.length} shots, ${shots.filter((s) => s.continuityReferences.length).length} deliberate reframes`;
    case "shot_planning":
      return `shot types ${countBy(shots.map((s) => s.shotType))}`;
    case "visual_asset": {
      const withAssets = shots.filter((s) => s.visualAssets.length).length;
      return `${withAssets}/${shots.length} shots have assets (alignment = lexical metadata)`;
    }
    case "virtual_production":
      return `modes ${countBy(shots.map((s) => s.productionMode))}`;
    case "camera":
      return `moves ${countBy(shots.map((s) => s.cameraMovement))}; motion ${countBy(shots.map((s) => s.camera?.motionClass ?? "none"))}`;
    case "lighting_composition":
      return `lighting ${seq.style?.id}; compositions ${countBy(shots.map((s) => s.composition))}`;
    case "continuity": {
      const reuse = shots.filter((s) => s.continuityReferences.length).map((s) => `${s.shotId}←${s.continuityReferences.join("+")}`);
      return reuse.length ? `intentional reuse ${reuse.join(", ")}` : "no intentional reuse";
    }
    case "audio_editing":
      return `transitions ${countBy(shots.slice(1).map((s) => s.transitionIn))}`;
    case "rendering":
      return `${shots.length} shots to render, ${seq.totalSec}s`;
    case "cinematic_qa":
      return `revision ${seq.revisions}`;
  }
}

/** Entries shaped like freeLivePipeline's logAgent input; one per registry agent active in `phase`. */
export function agentLogEntriesFor(seq: DirectedSequence, phase: CinematicPhase): AgentStageLog[] {
  const byAgent = new Map<string, CinematicResponsibility[]>();
  for (const r of CINEMATIC_RESPONSIBILITIES) {
    if (!r.phases.includes(phase)) continue;
    byAgent.set(r.agent, [...(byAgent.get(r.agent) ?? []), r]);
  }
  return [...byAgent].map(([agent, roles]) => ({
    stage: `${CINEMATIC_STAGE_PREFIX}${phase}`,
    agent,
    status: "ran" as const,
    reason: roles.map((r) => `${r.label}: ${evidenceFor(r.role, phase, seq)}`).join(" | "),
    providerHints: [...new Set(roles.flatMap((r) => r.modules))],
  }));
}
