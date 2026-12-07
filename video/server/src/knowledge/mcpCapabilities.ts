/**
 * MCP capability registry — design + runtime status.
 * Retrieved MCP output is untrusted. Basic learning must work without MCP.
 */
import type { McpCapability } from "./types.js";

/** Designed capability surface — status verified at runtime where possible. */
export const DESIGNED_MCP_CAPABILITIES: readonly Omit<McpCapability, "status" | "schemaValidated" | "permission">[] =
  [
    {
      id: "mcp-prompt-search",
      toolName: "search_prompts",
      purpose: "Prompt discovery for teaching phrasing",
      requiresKey: false,
      notes: "prompts.chat public search; local library fallback exists",
    },
    {
      id: "mcp-prompt-get",
      toolName: "get_prompt",
      purpose: "Fetch prompt detail",
      requiresKey: false,
      notes: "Allowlisted tool in promptSecurity",
    },
    {
      id: "mcp-research",
      toolName: "research",
      purpose: "Source discovery",
      requiresKey: true,
      notes: "Not verified as available on prompts.chat — designed_unverified until surveyed",
    },
    {
      id: "mcp-code-exec",
      toolName: "code_execution",
      purpose: "Sandboxed code execution",
      requiresKey: true,
      notes: "Must remain forbidden in-process; not assumed present",
    },
    {
      id: "mcp-math",
      toolName: "math_compute",
      purpose: "Mathematical computation",
      requiresKey: false,
      notes: "Designed only — use local deterministic engines instead",
    },
  ];

export async function surveyPromptsChatCapabilities(opts?: {
  mock?: boolean;
}): Promise<{
  requiredForBasicFlow: false;
  mode: "mock" | "live_or_fallback" | "error";
  capabilities: McpCapability[];
  surveyError?: string;
  keyFingerprintOnly?: string;
}> {
  const modeEnv = (process.env.PROMPTS_MCP_MODE || "").toLowerCase();
  const forceMock = opts?.mock === true || modeEnv === "mock" || modeEnv === "offline";

  try {
    const { PromptsChatMcpClient, resolvePromptsMcpMock } = await import(
      "../prompts/promptsChatMcp.js"
    );
    const { promptsKeyStatus, fingerprintPromptsKey, getPromptsApiKey } = await import(
      "../prompts/promptsKey.js"
    );
    const { ALLOWED_MCP_TOOLS } = await import("../prompts/promptSecurity.js");

    const mock = resolvePromptsMcpMock({ bodyMock: forceMock ? true : undefined });
    const client = new PromptsChatMcpClient({ mock });
    const survey = await client.survey();
    const allowed = ALLOWED_MCP_TOOLS;
    const toolNames = new Set((survey.tools || []).map((t) => t.name));

    const capabilities: McpCapability[] = DESIGNED_MCP_CAPABILITIES.map((d) => {
      const present = toolNames.has(d.toolName);
      const allow = allowed.has(d.toolName)
        ? "allowlisted"
        : d.toolName === "code_execution"
          ? "denied"
          : "unknown";
      let status: McpCapability["status"] = "designed_unverified";
      if (d.toolName === "code_execution") status = "forbidden";
      else if (!present) status = "designed_unverified";
      else if (mock) status = "verified_mock";
      else status = "verified_live";

      return {
        ...d,
        status,
        schemaValidated: present,
        permission: allow,
      };
    });

    const key = getPromptsApiKey();
    return {
      requiredForBasicFlow: false,
      mode: mock ? "mock" : "live_or_fallback",
      capabilities,
      keyFingerprintOnly: key ? fingerprintPromptsKey(key) : promptsKeyStatus().fingerprint,
    };
  } catch (e) {
    const capabilities: McpCapability[] = DESIGNED_MCP_CAPABILITIES.map((d) => ({
      ...d,
      status: d.toolName === "code_execution" ? "forbidden" : "unavailable",
      schemaValidated: false,
      permission: d.toolName === "code_execution" ? "denied" : "unknown",
    }));
    return {
      requiredForBasicFlow: false,
      mode: "error",
      capabilities,
      surveyError: e instanceof Error ? e.message : String(e),
    };
  }
}
