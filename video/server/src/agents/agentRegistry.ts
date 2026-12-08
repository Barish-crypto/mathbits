/**
 * Canonical catalog of free-produce pipeline agents (discovered from code — not assumed).
 * CharacterDesigner, VoiceEditor, and Publisher are legacy modules outside this spine;
 * audio is owned by AudioIntelligenceEngine; publish via /api/publish + publishing/.
 */
export type AgentRole =
  | "orchestrate"
  | "discover"
  | "research"
  | "write"
  | "plan_visual"
  | "visual"
  | "compose"
  | "qa"
  | "growth";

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
}

/** BaseAgent subclasses on the default free-produce / freeOnlyLive spine. */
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
    id: "visual_generator",
    className: "VisualGeneratorAgent",
    stage: "visual_generation",
    role: "visual",
    file: "visualGenerator.ts",
    modelRoute: "pipeline_live",
    dependsOn: ["storyboard"],
    produces: ["assets"],
  },
  {
    id: "video_generator",
    className: "VideoGeneratorAgent",
    stage: "video_generation",
    role: "compose",
    file: "videoGenerator.ts",
    modelRoute: "pipeline_live",
    dependsOn: ["visual_generator"],
    produces: ["clips", "voice", "subtitles"],
  },
  {
    id: "qa_inspector",
    className: "QAInspectorAgent",
    stage: "qa",
    role: "qa",
    file: "qaInspector.ts",
    modelRoute: "none",
    dependsOn: ["video_generator", "visual_generator"],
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