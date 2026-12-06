/**
 * M15.2 Prompt Intelligence types — prompts.chat MCP + local library.
 */

export type PromptRole =
  | "script"
  | "hook"
  | "storyboard"
  | "visual"
  | "research"
  | "general";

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

export interface PromptIntelReport {
  query: string;
  language: string;
  role: PromptRole;
  mcpConnected: boolean;
  keyFingerprint?: string;
  discovered: RankedPrompt[];
  selected?: RankedPrompt;
  agentHints: {
    scriptHint?: string;
    visualHint?: string;
    hookHint?: string;
  };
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
