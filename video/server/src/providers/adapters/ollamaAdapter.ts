import { logger } from "../../utils/logger.js";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { withRetryAndTimeout } from "../providerUtils.js";

export interface OllamaChatResult {
  content: string;
  model: string;
  provider: "ollama";
  mode: "real";
}

export function getOllamaBaseUrl(): string {
  return (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
}

export async function ollamaListModels(): Promise<string[]> {
  const base = getOllamaBaseUrl();
  const res = await fetch(`${base}/api/tags`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Ollama tags HTTP ${res.status}`);
  const data = (await res.json()) as { models?: Array<{ name?: string }> };
  return (data.models || []).map((m) => m.name!).filter(Boolean);
}

export async function ollamaHealth(): Promise<{ ok: boolean; models: string[]; error?: string }> {
  try {
    const models = await ollamaListModels();
    return { ok: models.length > 0, models };
  } catch (e) {
    return { ok: false, models: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export async function ollamaChat(
  messages: Array<{ role: string; content: string }>,
  model?: string
): Promise<OllamaChatResult> {
  const base = getOllamaBaseUrl();
  const preferred =
    model ||
    process.env.OLLAMA_MODEL ||
    "qwen3.5:4b";

  return withRetryAndTimeout(
    async (signal) => {
      const res = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: preferred,
          messages,
          stream: false,
          // qwen3.x "thinking" models often put tokens in `thinking` and leave content empty
          think: false,
          options: {
            temperature: 0.7,
            num_predict: positiveIntOr(process.env.OLLAMA_NUM_PREDICT, 256),
          },
        }),
        signal,
      });
      if (!res.ok) {
        const t = await res.text();
        throw new Error(`Ollama chat HTTP ${res.status}: ${t.slice(0, 200)}`);
      }
      const data = (await res.json()) as {
        message?: { content?: string; thinking?: string };
        model?: string;
      };
      let content = data.message?.content?.trim() || "";
      if (!content && data.message?.thinking) {
        // Last resort: strip thinking preamble if model ignored think:false
        content = data.message.thinking.replace(/^[\s\S]*?\n\n/, "").trim() || data.message.thinking.trim();
      }
      if (!content) throw new Error("Ollama returned empty content");
      logger.info("Ollama chat ok", { model: data.model || preferred, chars: content.length });
      return {
        content,
        model: data.model || preferred,
        provider: "ollama" as const,
        mode: "real" as const,
      };
    },
    {
      retries: positiveIntOr(process.env.OLLAMA_RETRIES, 1),
      timeoutMs: positiveIntOr(process.env.OLLAMA_TIMEOUT_MS, 180_000),
      label: "ollama:chat",
    }
  );
}
