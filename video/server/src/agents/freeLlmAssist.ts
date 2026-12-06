/**
 * Shared free-only LLM helper for creative agents.
 * Live when FreeLLM is configured and AGENT_LLM is not "off".
 * Always falls back to caller-provided templates — never paid.
 */
import { isFreeLlmConfigured, freeLlmChat } from "../providers/adapters/freeLlmApiAdapter.js";
import { logger } from "../utils/logger.js";

export function agentLlmEnabled(): boolean {
  if ((process.env.AGENT_LLM || "").trim().toLowerCase() === "off") return false;
  if ((process.env.COST_MODE || "free_only").trim().toLowerCase() === "allow_paid") {
    // still prefer free path helper — do not open paid here
  }
  return isFreeLlmConfigured();
}

/** Extract first JSON object/array from model text (tolerates markdown fences). */
export function extractJson<T = unknown>(text: string): T | null {
  const raw = (text || "").trim();
  if (!raw) return null;
  const unfenced = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const start = unfenced.search(/[{[]/);
    if (start < 0) return null;
    const slice = unfenced.slice(start);
    // try object then array by balancing
    for (const open of ["{", "["] as const) {
      if (slice[0] !== open) continue;
      const close = open === "{" ? "}" : "]";
      let depth = 0;
      for (let i = 0; i < slice.length; i++) {
        if (slice[i] === open) depth++;
        else if (slice[i] === close) {
          depth--;
          if (depth === 0) {
            try {
              return JSON.parse(slice.slice(0, i + 1)) as T;
            } catch {
              break;
            }
          }
        }
      }
    }
    return null;
  }
}

/** Split voiceover into hook / body / cta heuristically. */
export function splitHookBodyCta(script: string): { hook: string; body: string; cta: string } {
  const parts = (script || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?…])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return { hook: script, body: script, cta: "" };
  if (parts.length === 1) return { hook: parts[0], body: parts[0], cta: "" };
  if (parts.length === 2) return { hook: parts[0], body: parts[1], cta: parts[1] };
  const hook = parts[0];
  const cta = parts[parts.length - 1];
  const body = parts.slice(1, -1).join(" ");
  return { hook, body, cta };
}

export async function freeAgentChat(
  prompt: string,
  opts?: { label?: string; /** When true, one repair turn if JSON extract fails. */ requireJson?: boolean }
): Promise<{ content: string; provider: string; model?: string } | null> {
  if (!agentLlmEnabled()) return null;
  try {
    const r = await freeLlmChat([{ role: "user", content: prompt }]);
    let content = r.content || "";
    if (opts?.requireJson && content.trim() && !extractJson(content)) {
      try {
        const repair = await freeLlmChat([
          { role: "user", content: prompt },
          { role: "assistant", content },
          {
            role: "user",
            content:
              "Reply again with ONLY valid minified JSON matching the schema. No markdown fences, no commentary.",
          },
        ]);
        if (repair.content?.trim() && extractJson(repair.content)) {
          content = repair.content;
        }
      } catch (repairErr) {
        logger.warn("freeAgentChat JSON repair failed", {
          label: opts?.label || "agent",
          error: repairErr instanceof Error ? repairErr.message : String(repairErr),
        });
      }
    }
    if (!content.trim()) {
      logger.warn("freeAgentChat empty content — template fallback", { label: opts?.label || "agent" });
      return null;
    }
    return { content, provider: "freellmapi", model: r.model };
  } catch (e) {
    logger.warn("freeAgentChat failed — agent will use template fallback", {
      label: opts?.label || "agent",
      error: e instanceof Error ? e.message : String(e),
    });
    return null;
  }
}
