/**
 * Canonical catalog of the 12 pipeline agents (discovered from code — not assumed).
 * Used by orchestration, docs, dashboard, and tests.
 */
export type AgentRole =
  | "orchestrate"
  | "discover"
  | "research"
  | "write"
  | "plan_visual"
  | "character"
  | "visual"
  | "compose"
  | "voice"
  | "qa"
  | "growth"
  | "publish";

export type ModelRouteKind = "none" | "freellm_json" | "freellm_optional" | "pipeline_live";

export interface AgentCatalogEntry {
  id: string;
  className: string;
  stage: string;
  role: AgentRole;
  file: string;
  /** FreeLLM chat used for creative output when configured. */
  modelRoute: ModelRouteKind;
  dependsOn: string[];
  produces: string[];
  /** Faceless free path may skip this agent with an explicit reason. */
  skippableOnFaceless?: boolean;
  /** Free path never auto-publishes. */
  skippableOnFreePath?: boolean;
}

/** Exactly the 12 BaseAgent subclasses under server/src/agents/. */
export const AGENT_CATALOG: readonly AgentCatalogEntry[] = [
  {
    id: "manager",
    className: "ManagerAgent",
    stage: "manager",
    role: "orchestrate",
    file: "manager.ts",
    modelRoute: "freellm_optional",
    dependsOn: [],
    produces: ["plan", "workflowId"],
  },
  {
    id: "trend_hunter",
    className: "TrendHunterAgent",
    stage: "trend_hunt",
    role: "discover",
    file: "trendHunter.ts",
    modelRoute: "freellm_json",
    dependsOn: ["manager"],
    produces: ["trends", "angledTopic"],
  },
  {
    id: "research",
    className: "ResearchAgent",
    stage: "research",
    role: "research",
    file: "research.ts",
    modelRoute: "freellm_json",
    dependsOn: ["trend_hunter"],
    produces: ["claims", "summary"],
  },
  {
    id: "scriptwriter",
    className: "ScriptwriterAgent",
    stage: "script",
    role: "write",
    file: "scriptwriter.ts",
    modelRoute: "freellm_json",
    dependsOn: ["research"],
    produces: ["script"],
  },
  {
    id: "storyboard",
    className: "StoryboardAgent",
    stage: "storyboard",
    role: "plan_visual",
    file: "storyboard.ts",
    modelRoute: "freellm_json",
    dependsOn: ["scriptwriter"],
    produces: ["storyboard", "scenes"],
  },
  {
    id: "character_designer",
    className: "CharacterDesignerAgent",
    stage: "character_design",
    role: "character",
    file: "characterDesigner.ts",
    modelRoute: "freellm_optional",
    dependsOn: ["storyboard"],
    produces: ["characters"],
    skippableOnFaceless: true,
  },
  {
    id: "visual_generator",
    className: "VisualGeneratorAgent",
    stage: "visual_generation",
    role: "visual",
    file: "visualGenerator.ts",
    modelRoute: "pipeline_live",
    dependsOn: ["storyboard", "character_designer"],
    produces: ["assets"],
  },
  {
    id: "video_generator",
    className: "VideoGeneratorAgent",
    stage: "video_generation",
    role: "compose",
    file: "videoGenerator.ts",
    modelRoute: "pipeline_live",
    dependsOn: ["visual_generator", "voice_editor"],
    produces: ["clips"],
  },
  {
    id: "voice_editor",
    className: "VoiceEditorAgent",
    stage: "voice_generation",
    role: "voice",
    file: "voiceEditor.ts",
    modelRoute: "pipeline_live",
    dependsOn: ["scriptwriter"],
    produces: ["voice", "subtitles"],
  },
  {
    id: "qa_inspector",
    className: "QAInspectorAgent",
    stage: "qa",
    role: "qa",
    file: "qaInspector.ts",
    modelRoute: "none",
    dependsOn: ["video_generator", "voice_editor", "visual_generator"],
    produces: ["qaResults", "passed"],
  },
  {
    id: "growth_optimizer",
    className: "GrowthOptimizerAgent",
    stage: "metadata",
    role: "growth",
    file: "growthOptimizer.ts",
    modelRoute: "freellm_json",
    dependsOn: ["scriptwriter", "qa_inspector"],
    produces: ["metadata"],
  },
  {
    id: "publisher",
    className: "PublisherAgent",
    stage: "publishing",
    role: "publish",
    file: "publisher.ts",
    modelRoute: "none",
    dependsOn: ["growth_optimizer", "qa_inspector"],
    produces: ["publishResult"],
    skippableOnFreePath: true,
  },
] as const;

export function listAgentClassNames(): string[] {
  return AGENT_CATALOG.map((a) => a.className);
}

export function getAgentByClassName(className: string): AgentCatalogEntry | undefined {
  return AGENT_CATALOG.find((a) => a.className === className);
}

export function getAgentByStage(stage: string): AgentCatalogEntry | undefined {
  return AGENT_CATALOG.find((a) => a.stage === stage);
}

export function expectedAgentCount(): number {
  return AGENT_CATALOG.length;
}
