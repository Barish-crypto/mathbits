/**
 * Model routing — FreeLLM only ($0). No paid providers.
 */
import { agentLlmEnabled } from "./freeLlmAssist.js";
import { AGENT_CATALOG, type AgentCatalogEntry, type ModelRouteKind } from "./agentRegistry.js";

export interface ModelRouteDecision {
  agent: string;
  kind: ModelRouteKind;
  provider: "freellmapi" | "template" | "pipeline_live" | "none";
  modelHint: string;
  costUsd: 0;
  reason: string;
}

const DEFAULT_MODEL = process.env.FREELLM_MODEL || "auto";

export function resolveModelRoute(entry: AgentCatalogEntry): ModelRouteDecision {
  const llmOn = agentLlmEnabled();
  switch (entry.modelRoute) {
    case "freellm_json":
    case "freellm_optional":
      if (llmOn) {
        return {
          agent: entry.className,
          kind: entry.modelRoute,
          provider: "freellmapi",
          modelHint: DEFAULT_MODEL,
          costUsd: 0,
          reason: "FreeLLM configured and AGENT_LLM enabled",
        };
      }
      return {
        agent: entry.className,
        kind: entry.modelRoute,
        provider: "template",
        modelHint: "local_fallback",
        costUsd: 0,
        reason: llmOn === false ? "AGENT_LLM off or FreeLLM missing — template fallback" : "template",
      };
    case "pipeline_live":
      return {
        agent: entry.className,
        kind: "pipeline_live",
        provider: "pipeline_live",
        modelHint: "visual/audio/ffmpeg engines",
        costUsd: 0,
        reason: "Live assets from free pipeline engines (stock/TTS/ffmpeg)",
      };
    default:
      return {
        agent: entry.className,
        kind: "none",
        provider: "none",
        modelHint: "deterministic",
        costUsd: 0,
        reason: "No LLM — gates / dry-run only",
      };
  }
}

export function routeTableForAllAgents(): ModelRouteDecision[] {
  return AGENT_CATALOG.map(resolveModelRoute);
}

/** Hard invariant: every route costs $0. */
export function assertZeroCostRouting(routes: ModelRouteDecision[] = routeTableForAllAgents()): void {
  for (const r of routes) {
    if (r.costUsd !== 0) {
      throw new Error(`Paid route forbidden for ${r.agent}: costUsd=${r.costUsd}`);
    }
    if (r.provider !== "freellmapi" && r.provider !== "template" && r.provider !== "pipeline_live" && r.provider !== "none") {
      throw new Error(`Unknown/paid provider for ${r.agent}: ${r.provider}`);
    }
  }
}
