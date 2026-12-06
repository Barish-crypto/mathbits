/**
 * prompts.chat MCP connector — stateless HTTP JSON-RPC (Streamable HTTP).
 * Endpoint: POST https://prompts.chat/api/mcp
 * Auth: PROMPTS_API_KEY header (or Bearer / x-api-key).
 * $0 — public search works; save_* needs key. Never log full key.
 */
import {
  PROMPTS_MCP_ENDPOINT,
  PROMPTS_MCP_PROTOCOL,
  type McpSurvey,
  type McpToolDescriptor,
  type PromptDetail,
  type PromptSummary,
} from "./types.js";
import {
  fingerprintPromptsKey,
  getPromptsApiKey,
  promptsKeyStatus,
} from "./promptsKey.js";
import { assertAllowedTool, redactMeta } from "./promptSecurity.js";
import { logger } from "../utils/logger.js";

export interface JsonRpcResponse<T = unknown> {
  jsonrpc: "2.0";
  id: number | string;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

export interface PromptsChatMcpOptions {
  endpoint?: string;
  /** Force mock — no network. */
  mock?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

let rpcId = 1;

function nextId(): number {
  return rpcId++;
}

/** Search hit count — Infinity/`raw.count ?? length` must not survive into API JSON. */
export function coercePromptSearchCount(rawCount: unknown, promptsLength: unknown): number {
  if (typeof rawCount === "number" && Number.isFinite(rawCount) && rawCount >= 0) {
    return Math.floor(rawCount);
  }
  const len =
    typeof promptsLength === "number" && Number.isFinite(promptsLength) && promptsLength >= 0
      ? Math.floor(promptsLength)
      : 0;
  return len;
}

function isMockMode(opts?: PromptsChatMcpOptions): boolean {
  if (opts?.mock) return true;
  const mode = (process.env.PROMPTS_MCP_MODE || "").toLowerCase();
  if (mode === "mock" || mode === "offline") return true;
  return false;
}

/** Shared mock flag for /api/prompts/* routes (query/body + env). */
export function resolvePromptsMcpMock(opts?: {
  queryMock?: string | null;
  bodyMock?: unknown;
}): boolean {
  if (opts?.bodyMock === true || opts?.bodyMock === 1 || opts?.bodyMock === "1") return true;
  if (String(opts?.queryMock || "").toLowerCase() === "1") return true;
  return isMockMode();
}

/** MCP HTTP abort budget — NaN/≤0 → 20s (never setTimeout(NaN)). */
export function resolveMcpTimeoutMs(raw: unknown, fallback = 20_000): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0
      ? Math.floor(fallback)
      : 20_000;
  return typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fb;
}

export class PromptsChatMcpClient {
  readonly endpoint: string;
  private readonly mock: boolean;
  private readonly fetchImpl: typeof fetch;
  readonly timeoutMs: number;
  private initialized = false;
  private lastSurvey: McpSurvey | null = null;

  constructor(opts: PromptsChatMcpOptions = {}) {
    this.endpoint = opts.endpoint || PROMPTS_MCP_ENDPOINT;
    this.mock = isMockMode(opts);
    this.fetchImpl = opts.fetchImpl || fetch;
    this.timeoutMs = resolveMcpTimeoutMs(opts.timeoutMs ?? 20_000);
  }

  private authHeaders(): Record<string, string> {
    const key = getPromptsApiKey();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (key) {
      headers.PROMPTS_API_KEY = key;
      headers.Authorization = `Bearer ${key}`;
    }
    return headers;
  }

  async rpc<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
    if (this.mock) {
      return this.mockRpc<T>(method, params);
    }

    const body = {
      jsonrpc: "2.0",
      id: nextId(),
      method,
      ...(params !== undefined ? { params } : {}),
    };

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers: this.authHeaders(),
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`MCP HTTP ${res.status}: ${text.slice(0, 200)}`);
      }
      const parsed = JSON.parse(text) as JsonRpcResponse<T>;
      if (parsed.error) {
        throw new Error(`MCP ${method}: ${parsed.error.message}`);
      }
      return parsed.result as T;
    } finally {
      clearTimeout(timer);
    }
  }

  private mockRpc<T>(method: string, params?: Record<string, unknown>): T {
    if (method === "initialize") {
      return {
        protocolVersion: PROMPTS_MCP_PROTOCOL,
        capabilities: { tools: {}, prompts: {}, resources: {} },
        serverInfo: { name: "prompts-chat-mock", version: "0.0.0" },
      } as T;
    }
    if (method === "tools/list") {
      return {
        tools: [
          { name: "search_prompts", description: "Search prompts (mock)" },
          { name: "get_prompt", description: "Get prompt (mock)" },
          { name: "save_prompt", description: "Save prompt (mock)" },
        ],
      } as T;
    }
    if (method === "tools/call") {
      const name = String(params?.name || "");
      const args = (params?.arguments || {}) as Record<string, unknown>;
      if (name === "search_prompts") {
        const query = String(args.query || "demo");
        const structuredContent = {
          query,
          count: 2,
          prompts: [
            {
              id: "mock-hook-1",
              slug: "short-form-hook-craft",
              title: "Short-form Hook Craft",
              description: "Write a 3-second scroll-stopping hook for vertical video",
              contentPreview: "Open with a concrete problem the viewer feels today…",
              type: "TEXT",
              author: "mock",
              category: "Marketing",
              tags: ["tiktok", "hook", "short-form"],
              votes: 10,
              link: "https://prompts.chat/prompts/mock-hook-1",
            },
            {
              id: "mock-visual-1",
              slug: "vertical-visual-prompt",
              title: "Vertical Visual Prompt Builder",
              description: "Describe bright vertical stills with a clear subject",
              contentPreview: "Bright vertical frame, single subject, daylight…",
              type: "IMAGE",
              author: "mock",
              category: "Image",
              tags: ["visual", "vertical", "storyboard"],
              votes: 5,
              link: "https://prompts.chat/prompts/mock-visual-1",
            },
          ],
        };
        return {
          content: [{ type: "text", text: JSON.stringify(structuredContent) }],
          structuredContent,
        } as T;
      }
      if (name === "get_prompt") {
        const id = String(args.id || "mock-hook-1");
        const structuredContent = {
          id,
          title: "Short-form Hook Craft",
          description: "Write a 3-second scroll-stopping hook",
          content:
            "Write one spoken hook (≤18 words) that names a concrete pain, then one micro-promise. No clickbait stats.",
          type: "TEXT",
          tags: ["hook", "short-form"],
        };
        return {
          content: [{ type: "text", text: JSON.stringify(structuredContent) }],
          structuredContent,
        } as T;
      }
      if (name === "save_prompt") {
        return {
          content: [{ type: "text", text: JSON.stringify({ success: true, id: "mock-saved" }) }],
          structuredContent: { success: true, id: "mock-saved" },
        } as T;
      }
      throw new Error(`mock: unknown tool ${name}`);
    }
    if (method === "prompts/list") {
      return {
        prompts: [
          { name: "short-form-hook-craft", title: "Short-form Hook Craft" },
          { name: "vertical-visual-prompt", title: "Vertical Visual Prompt Builder" },
        ],
      } as T;
    }
    throw new Error(`mock: unsupported method ${method}`);
  }

  async initialize(): Promise<{
    protocolVersion: string;
    serverInfo?: { name?: string; version?: string };
    capabilities?: Record<string, unknown>;
  }> {
    const result = await this.rpc<{
      protocolVersion: string;
      serverInfo?: { name?: string; version?: string };
      capabilities?: Record<string, unknown>;
    }>("initialize", {
      protocolVersion: PROMPTS_MCP_PROTOCOL,
      capabilities: {},
      clientInfo: { name: "ai-reel-factory", version: "0.1.0" },
    });
    this.initialized = true;
    const ks = promptsKeyStatus();
    logger.info("prompts.chat MCP initialized", {
      mock: this.mock,
      protocolVersion: result.protocolVersion,
      server: result.serverInfo?.name,
      version: result.serverInfo?.version,
      keyFingerprint: ks.fingerprint,
      keyPresent: ks.present,
    });
    return result;
  }

  async listTools(): Promise<McpToolDescriptor[]> {
    if (!this.initialized) await this.initialize();
    const result = await this.rpc<{ tools?: McpToolDescriptor[] }>("tools/list");
    return result.tools || [];
  }

  async callTool<T = unknown>(name: string, args: Record<string, unknown> = {}): Promise<T> {
    assertAllowedTool(name);
    if (!this.initialized) await this.initialize();
    const result = await this.rpc<{
      structuredContent?: T;
      content?: Array<{ type: string; text?: string }>;
      isError?: boolean;
    }>("tools/call", { name, arguments: args });

    if (result.isError) {
      const msg =
        result.content?.find((c) => c.type === "text")?.text || `tool ${name} error`;
      throw new Error(msg);
    }
    if (result.structuredContent !== undefined) return result.structuredContent;
    const text = result.content?.find((c) => c.type === "text")?.text;
    if (text) {
      try {
        return JSON.parse(text) as T;
      } catch {
        return text as T;
      }
    }
    return result as unknown as T;
  }

  async searchPrompts(opts: {
    query: string;
    limit?: number;
    type?: string;
    category?: string;
    tag?: string;
    cursor?: string;
  }): Promise<{ query: string; count: number; prompts: PromptSummary[]; nextCursor?: string }> {
    const raw = await this.callTool<{
      query: string;
      count: number;
      prompts: Array<Record<string, unknown>>;
      nextCursor?: string;
    }>("search_prompts", {
      query: opts.query,
      limit: opts.limit ?? 10,
      ...(opts.type ? { type: opts.type } : {}),
      ...(opts.category ? { category: opts.category } : {}),
      ...(opts.tag ? { tag: opts.tag } : {}),
      ...(opts.cursor ? { cursor: opts.cursor } : {}),
    });

    return {
      query: raw.query || opts.query,
      count: coercePromptSearchCount(raw.count, raw.prompts?.length),
      nextCursor: raw.nextCursor,
      prompts: (raw.prompts || []).map((p) => ({
        id: String(p.id || ""),
        slug: p.slug ? String(p.slug) : undefined,
        title: String(p.title || "untitled"),
        description: p.description ? String(p.description) : undefined,
        contentPreview: p.contentPreview ? String(p.contentPreview) : undefined,
        type: p.type ? String(p.type) : undefined,
        author: p.author ? String(p.author) : undefined,
        category: p.category ? String(p.category) : undefined,
        tags: Array.isArray(p.tags) ? p.tags.map(String) : undefined,
        votes: typeof p.votes === "number" && Number.isFinite(p.votes) ? p.votes : undefined,
        link: p.link ? String(p.link) : undefined,
        source: "prompts.chat" as const,
      })),
    };
  }

  async getPrompt(id: string, variables?: Record<string, string>): Promise<PromptDetail> {
    const raw = await this.callTool<Record<string, unknown>>("get_prompt", {
      id,
      ...(variables ? { variables } : {}),
    });
    return {
      id: String(raw.id || id),
      slug: raw.slug ? String(raw.slug) : undefined,
      title: String(raw.title || "untitled"),
      description: raw.description ? String(raw.description) : undefined,
      content: String(raw.content || raw.originalContent || ""),
      originalContent: raw.originalContent ? String(raw.originalContent) : undefined,
      type: raw.type ? String(raw.type) : undefined,
      author: raw.author ? String(raw.author) : undefined,
      category: raw.category ? String(raw.category) : undefined,
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : undefined,
      link: raw.link ? String(raw.link) : undefined,
      variables: Array.isArray(raw.variables) ? raw.variables.map(String) : undefined,
      missingVariables: Array.isArray(raw.missingVariables)
        ? raw.missingVariables.map(String)
        : undefined,
      source: "prompts.chat",
    };
  }

  async savePrompt(input: {
    title: string;
    content: string;
    description?: string;
    tags?: string[];
    category?: string;
    isPrivate?: boolean;
    type?: string;
  }): Promise<{ success: boolean; id?: string }> {
    const key = getPromptsApiKey();
    if (!key && !this.mock) {
      throw new Error("save_prompt requires PROMPTS_API_KEY");
    }
    const raw = await this.callTool<Record<string, unknown>>("save_prompt", {
      title: input.title.slice(0, 200),
      content: input.content,
      ...(input.description ? { description: input.description.slice(0, 500) } : {}),
      ...(input.tags ? { tags: input.tags.slice(0, 10) } : {}),
      ...(input.category ? { category: input.category } : {}),
      isPrivate: input.isPrivate !== false,
      ...(input.type ? { type: input.type } : {}),
    });
    return {
      success: Boolean(raw.success ?? raw.id ?? true),
      id: raw.id ? String(raw.id) : undefined,
    };
  }

  async survey(): Promise<McpSurvey> {
    const ks = promptsKeyStatus();
    try {
      const init = await this.initialize();
      const tools = await this.listTools();
      this.lastSurvey = {
        endpoint: this.endpoint,
        transport: "http-jsonrpc-stateless",
        protocolVersion: init.protocolVersion || PROMPTS_MCP_PROTOCOL,
        serverName: init.serverInfo?.name,
        serverVersion: init.serverInfo?.version,
        toolCount: tools.length,
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description?.slice(0, 160),
        })),
        capabilities: redactMeta(init.capabilities || {}),
        liveOk: true,
        keyPresent: ks.present,
        keyFingerprint: ks.fingerprint,
        surveyedAt: new Date().toISOString(),
      };
      return this.lastSurvey;
    } catch (e) {
      this.lastSurvey = {
        endpoint: this.endpoint,
        transport: "http-jsonrpc-stateless",
        protocolVersion: PROMPTS_MCP_PROTOCOL,
        toolCount: 0,
        tools: [],
        liveOk: false,
        keyPresent: ks.present,
        keyFingerprint: ks.fingerprint,
        surveyedAt: new Date().toISOString(),
      };
      logger.warn("prompts.chat MCP survey failed", {
        error: e instanceof Error ? e.message : String(e),
        keyFingerprint: ks.fingerprint,
      });
      return this.lastSurvey;
    }
  }

  getLastSurvey(): McpSurvey | null {
    return this.lastSurvey;
  }

  isMock(): boolean {
    return this.mock;
  }
}

let singleton: PromptsChatMcpClient | null = null;

export function getPromptsChatMcp(opts?: PromptsChatMcpOptions): PromptsChatMcpClient {
  if (opts) return new PromptsChatMcpClient(opts);
  if (!singleton) singleton = new PromptsChatMcpClient();
  return singleton;
}

export function resetPromptsChatMcpForTests(): void {
  singleton = null;
}

/** Convenience: fingerprint of currently loaded key without exposing value. */
export function currentKeyFingerprint(): string | undefined {
  const key = getPromptsApiKey();
  return key ? fingerprintPromptsKey(key) : undefined;
}
