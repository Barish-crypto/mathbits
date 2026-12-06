/**
 * M15.2 / M17.1 Prompt Intelligence types — prompts.chat MCP + local library.
 */

export type PromptRole =
  | "script"
  | "hook"
  | "storyboard"
  | "visual"
  | "research"
  | "audio"
  | "growth"
  | "vs_camera"
  | "general";

/** Transparent fallback evidence — recorded on free-produce + Core packs. */
export type PromptSourceUsed =
  | "verified_cache"
  | "mcp_live"
  | "mcp_mock"
  | "local_library"
  | "safe_default";

export const PROMPT_INTEL_CORE_VERSION = "prompt-intel-core-v1.0";

export interface PromptSummary {
  id: string;
  slug?: string;
  title: string;
  description?: string;
  contentPreview?: string;
  type?: string;
  author?: string;
  category?: string;
  tags?: string[];
  votes?: number;
  link?: string;
  source: "prompts.chat" | "local";
}

export interface PromptDetail extends PromptSummary {
  content: string;
  variables?: string[];
  missingVariables?: string[];
  originalContent?: string;
}

export interface RankedPrompt extends PromptSummary {
  role: PromptRole;
  relevanceScore: number;
  shortFormFit: number;
  safetyScore: number;
  rationale: string;
  sanitizedHint?: string;
}

export interface PromptAgentHints {
  scriptHint?: string;
  visualHint?: string;
  hookHint?: string;
  researchHint?: string;
  audioHint?: string;
  growthHint?: string;
  /** Future-compatible Virtual Studio camera/scene craft. */
  vsCameraHint?: string;
  storyboardHint?: string;
}

export interface PromptProvenance {
  sourceUsed: PromptSourceUsed;
  /** Per-role source when composed from mixed tiers. */
  roleSources?: Partial<Record<PromptRole, PromptSourceUsed>>;
  promptIds: string[];
  coreVersion: string;
  mcpMock: boolean;
  mcpAttempted: boolean;
  mcpConnected: boolean;
  keyFingerprint?: string;
  cacheHit: boolean;
  circuitOpen: boolean;
  evaluatedAt: string;
  warnings: string[];
  spendCents: 0;
}

export interface ComposedPromptPack {
  topic: string;
  language: string;
  hints: PromptAgentHints;
  selectedByRole: Partial<Record<PromptRole, RankedPrompt>>;
  provenance: PromptProvenance;
  evaluation: {
    overallFit: number;
    shortFormFit: number;
    safetyScore: number;
    passed: boolean;
    notes: string[];
  };
}

export interface PromptIntelReport {
  query: string;
  language: string;
  role: PromptRole;
  mcpConnected: boolean;
  keyFingerprint?: string;
  discovered: RankedPrompt[];
  selected?: RankedPrompt;
  agentHints: PromptAgentHints;
  /** M17.1: which fallback tier supplied the selected/composed result. */
  sourceUsed?: PromptSourceUsed;
  librarySize: number;
  spendCents: number;
  warnings: string[];
}

export interface McpToolDescriptor {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpSurvey {
  endpoint: string;
  transport: "http-jsonrpc-stateless";
  protocolVersion: string;
  serverName?: string;
  serverVersion?: string;
  toolCount: number;
  tools: Array<{ name: string; description?: string }>;
  capabilities?: Record<string, unknown>;
  liveOk: boolean;
  keyPresent: boolean;
  keyFingerprint?: string;
  surveyedAt: string;
}

export const PROMPTS_MCP_ENDPOINT =
  process.env.PROMPTS_MCP_URL?.trim() || "https://prompts.chat/api/mcp";

export const PROMPTS_MCP_PROTOCOL = "2025-11-25";
