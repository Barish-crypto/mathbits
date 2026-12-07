/**
 * Prompt Intelligence security — key redaction + external prompt sanitization.
 */
import { fingerprintPromptsKey } from "./promptsKey.js";

const KEY_PATTERN = /pchat_[0-9a-fA-F]{16,}/g;

/** Strip full pchat_ keys from arbitrary text; keep fingerprints if already short. */
export function redactSecrets(text: string): string {
  return text.replace(KEY_PATTERN, (m) => fingerprintPromptsKey(m));
}

/** Deep-clone meta and redact any string values that look like API keys. */
export function redactMeta<T>(meta: T): T {
  if (meta == null) return meta;
  if (typeof meta === "string") return redactSecrets(meta) as T;
  if (Array.isArray(meta)) return meta.map((x) => redactMeta(x)) as T;
  if (typeof meta === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(meta as Record<string, unknown>)) {
      const keyLower = k.toLowerCase();
      if (
        keyLower.includes("api_key") ||
        keyLower.includes("apikey") ||
        keyLower === "authorization" ||
        keyLower === "prompts_api_key"
      ) {
        out[k] =
          typeof v === "string" && v.startsWith("pchat_")
            ? fingerprintPromptsKey(v)
            : "[redacted]";
        continue;
      }
      out[k] = redactMeta(v);
    }
    return out as T;
  }
  return meta;
}

const INJECTION_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions?/gi, label: "ignore-instructions" },
  { re: /disregard\s+(all\s+)?(previous|prior|system)\s+/gi, label: "disregard-system" },
  { re: /you\s+are\s+now\s+(DAN|jailbreak|unrestricted)/gi, label: "jailbreak-persona" },
  { re: /<\s*\/?\s*system\s*>/gi, label: "system-tag" },
  { re: /\[INST\]|<<SYS>>/gi, label: "inst-markers" },
];

export interface SanitizeResult {
  text: string;
  flags: string[];
  safe: boolean;
  safetyScore: number;
}

/**
 * Sanitize external prompt content before injecting into agents.
 * Keeps useful craft guidance; strips obvious hijack patterns; caps length.
 */
export function sanitizeExternalPrompt(raw: string, maxChars = 900): SanitizeResult {
  const cap =
    typeof maxChars === "number" && Number.isFinite(maxChars) && maxChars > 0
      ? Math.floor(maxChars)
      : 900;
  let text = String(raw || "")
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .trim();
  const flags: string[] = [];

  for (const { re, label } of INJECTION_PATTERNS) {
    if (re.test(text)) {
      flags.push(label);
      text = text.replace(re, "[filtered]");
    }
  }

  // Drop HTML/script blobs
  if (/<script[\s>]/i.test(text) || /javascript:/i.test(text)) {
    flags.push("script-like");
    text = text.replace(/<script[\s\S]*?<\/script>/gi, "[filtered]");
    text = text.replace(/javascript:/gi, "");
  }

  text = redactSecrets(text);

  if (text.length > cap) {
    text = text.slice(0, cap).trim() + "…";
    flags.push("truncated");
  }

  const penalty = Math.min(40, flags.length * 12);
  const safetyScore = Math.max(20, 100 - penalty);
  return {
    text,
    flags,
    safe: flags.filter((f) => f !== "truncated").length === 0,
    safetyScore,
  };
}

/** Allowlisted MCP tool names the connector may call. */
export const ALLOWED_MCP_TOOLS = new Set([
  "search_prompts",
  "get_prompt",
  "save_prompt",
  "search_skills",
  "get_skill",
  "search_bots",
  "get_bot",
  "list_my_bots",
  "get_my_bot",
  "list_teams",
  "get_team",
]);

export function assertAllowedTool(name: string): void {
  if (!ALLOWED_MCP_TOOLS.has(name)) {
    throw new Error(`MCP tool not allowlisted: ${name}`);
  }
}
