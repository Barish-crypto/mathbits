import fs from "node:fs";
import path from "node:path";
import { positiveIntOr } from "../../utils/finiteNumber.js";
import { isUsableSecret, withRetryAndTimeout } from "../providerUtils.js";
import { logger } from "../../utils/logger.js";

export function getFreeLlmBaseUrl(): string {
  if (process.env.FREELLM_BASE_URL) {
    return process.env.FREELLM_BASE_URL.replace(/\/$/, "");
  }
  const file = path.resolve("C:/Project/video/server/data/.freellm_base_url");
  try {
    if (fs.existsSync(file)) {
      const v = fs.readFileSync(file, "utf8").trim();
      if (v) return v.replace(/\/$/, "");
    }
  } catch {
    // ignore
  }
  return "http://127.0.0.1:31415/v1";
}

/** Load key from env or local untracked file (never log full value). */
export function getFreeLlmApiKey(): string | undefined {
  const fromEnv = process.env.FREELLM_API_KEY;
  if (isUsableSecret(fromEnv)) return fromEnv!.trim();
  const candidates = [
    process.env.FREELLM_API_KEY_FILE,
    path.resolve(process.cwd(), "data", ".freellm_api_key"),
    path.resolve("C:/Project/video/server/data/.freellm_api_key"),
  ].filter(Boolean) as string[];
  for (const file of candidates) {
    try {
      if (fs.existsSync(file)) {
        const k = fs.readFileSync(file, "utf8").trim();
        if (isUsableSecret(k)) {
          process.env.FREELLM_API_KEY = k; // hydrate for sibling adapters this process
          return k;
        }
      }
    } catch {
      // ignore
    }
  }
  return undefined;
}

export function isFreeLlmConfigured(): boolean {
  return !!getFreeLlmApiKey();
}

async function freeLlmFetch(
  relPath: string,
  init: RequestInit & { signal?: AbortSignal }
): Promise<Response> {
  const key = getFreeLlmApiKey();
  if (!key) throw new Error("FREELLM_API_KEY not configured");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${getFreeLlmBaseUrl()}${relPath}`, { ...init, headers });
}

export interface FreeLlmModelInfo {
  id: string;
  execution_status?: string;
}

export async function freeLlmListModels(readyOnly = true): Promise<{
  ok: boolean;
  models: FreeLlmModelInfo[];
  error?: string;
}> {
  if (!isFreeLlmConfigured()) {
    return { ok: false, models: [], error: "needs_key" };
  }
  try {
    const q = readyOnly ? "?execution_status=ready" : "";
    const res = await freeLlmFetch(`/models${q}`, { method: "GET", signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      const t = await res.text();
      return { ok: false, models: [], error: `HTTP ${res.status}: ${t.slice(0, 160)}` };
    }
    const data = (await res.json()) as { data?: Array<{ id?: string; execution_status?: string }> };
    const models = (data.data || [])
      .filter((m) => m.id)
      .map((m) => ({ id: m.id!, execution_status: m.execution_status }));
    return { ok: true, models };
  } catch (e) {
    return { ok: false, models: [], error: e instanceof Error ? e.message : String(e) };
  }
}

export async function freeLlmChat(
  messages: Array<{ role: string; content: string }>,
  model = process.env.FREELLM_MODEL || "auto"
): Promise<{ content: string; model: string; provider: "freellmapi"; mode: "real" }> {
  return withRetryAndTimeout(
    async (signal) => {
      const res = await freeLlmFetch("/chat/completions", {
        method: "POST",
        body: JSON.stringify({ model, messages, temperature: 0.7 }),
        signal,
      });
      if (!res.ok) throw new Error(`chat HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("empty chat content");
      return { content, model: data.model || model, provider: "freellmapi" as const, mode: "real" as const };
    },
    { retries: 1, timeoutMs: positiveIntOr(process.env.LLM_TIMEOUT_MS, 90_000), label: "freellm:chat" }
  );
}

/** Smallest permitted image probe / generation. Saves to disk when b64 or downloads URL. */
export async function freeLlmImageGenerate(
  prompt: string,
  outPath: string,
  model = process.env.FREELLM_IMAGE_MODEL || "auto"
): Promise<{ localPath: string; provider: "freellmapi"; mode: "real" }> {
  return withRetryAndTimeout(
    async (signal) => {
      const res = await freeLlmFetch("/images/generations", {
        method: "POST",
        body: JSON.stringify({
          model,
          prompt: prompt.slice(0, 300),
          n: 1,
          // NovAI CogView free adapter expects 1024x1024
          size: process.env.FREELLM_IMAGE_SIZE || "1024x1024",
          response_format: "b64_json",
        }),
        signal,
      });
      if (!res.ok) throw new Error(`images HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const data = (await res.json()) as {
        data?: Array<{ b64_json?: string; url?: string }>;
      };
      const item = data.data?.[0];
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      if (item?.b64_json) {
        fs.writeFileSync(outPath, Buffer.from(item.b64_json, "base64"));
      } else if (item?.url) {
        const img = await fetch(item.url, { signal });
        if (!img.ok) throw new Error(`image download HTTP ${img.status}`);
        fs.writeFileSync(outPath, Buffer.from(await img.arrayBuffer()));
      } else {
        throw new Error("images response missing b64_json/url");
      }
      logger.info("FreeLLM image saved", { outPath });
      return { localPath: outPath, provider: "freellmapi" as const, mode: "real" as const };
    },
    { retries: 1, timeoutMs: 90_000, label: "freellm:image" }
  );
}

/**
 * Upstream FreeLLM `/audio/speech` silently truncates around 500 chars.
 * Using it for longer scripts yields ~20–25s audio and false duration QA fails.
 */
export const FREELLM_TTS_MAX_CHARS = 500;

export function freeLlmSpeechFits(text: string, max = FREELLM_TTS_MAX_CHARS): boolean {
  return (text || "").trim().length > 0 && (text || "").trim().length <= max;
}

export async function freeLlmSpeech(
  text: string,
  outPath: string,
  model = process.env.FREELLM_TTS_MODEL || "auto"
): Promise<{ localPath: string; provider: "freellmapi"; mode: "real" }> {
  const input = (text || "").trim();
  if (!freeLlmSpeechFits(input)) {
    throw new Error(
      `freellm speech refused: text length ${input.length} exceeds hard cap ${FREELLM_TTS_MAX_CHARS} (duration integrity)`
    );
  }
  return withRetryAndTimeout(
    async (signal) => {
      const res = await freeLlmFetch("/audio/speech", {
        method: "POST",
        body: JSON.stringify({
          model,
          input: input.slice(0, FREELLM_TTS_MAX_CHARS),
          voice: process.env.FREELLM_TTS_VOICE || "alloy",
          response_format: "mp3",
        }),
        signal,
      });
      if (!res.ok) throw new Error(`speech HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 100) throw new Error("speech payload too small");
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      return { localPath: outPath, provider: "freellmapi" as const, mode: "real" as const };
    },
    { retries: 1, timeoutMs: 60_000, label: "freellm:speech" }
  );
}

export async function freeLlmVideoGenerate(
  prompt: string,
  outPath: string,
  model = process.env.FREELLM_VIDEO_MODEL || "auto"
): Promise<{ localPath: string; provider: "freellmapi"; mode: "real" }> {
  return withRetryAndTimeout(
    async (signal) => {
      const res = await freeLlmFetch("/videos/generations", {
        method: "POST",
        body: JSON.stringify({
          model,
          prompt: prompt.slice(0, 300),
          duration: 2,
          aspect_ratio: "9:16",
        }),
        signal,
      });
      if (!res.ok) throw new Error(`videos HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
      const ct = res.headers.get("content-type") || "";
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      if (ct.includes("application/json")) {
        const data = (await res.json()) as { url?: string; data?: string };
        if (data.url) {
          const v = await fetch(data.url, { signal });
          if (!v.ok) throw new Error(`video download HTTP ${v.status}`);
          fs.writeFileSync(outPath, Buffer.from(await v.arrayBuffer()));
        } else if (data.data) {
          fs.writeFileSync(outPath, Buffer.from(data.data, "base64"));
        } else {
          throw new Error("videos JSON missing url/data");
        }
      } else {
        fs.writeFileSync(outPath, Buffer.from(await res.arrayBuffer()));
      }
      if (!fs.existsSync(outPath) || fs.statSync(outPath).size < 500) {
        throw new Error("video output too small");
      }
      return { localPath: outPath, provider: "freellmapi" as const, mode: "real" as const };
    },
    { retries: 0, timeoutMs: 180_000, label: "freellm:video" }
  );
}

/**
 * Probe media endpoints with the smallest permitted requests.
 * Does not assume text models generate media — each route is tested separately.
 */
export async function freeLlmProbeCapabilities(): Promise<Record<string, { ok: boolean; detail: string }>> {
  const out: Record<string, { ok: boolean; detail: string }> = {
    chat: { ok: false, detail: "skipped" },
    images: { ok: false, detail: "skipped" },
    videos: { ok: false, detail: "skipped" },
    speech: { ok: false, detail: "skipped" },
    models: { ok: false, detail: "skipped" },
  };
  if (!isFreeLlmConfigured()) {
    for (const k of Object.keys(out)) out[k] = { ok: false, detail: "needs_key" };
    return out;
  }
  const models = await freeLlmListModels(true);
  out.models = {
    ok: models.ok,
    detail: models.ok ? `ready=${models.models.length}` : models.error || "fail",
  };

  const tmp = path.resolve(process.cwd(), "data", "freellm_probe");
  fs.mkdirSync(tmp, { recursive: true });

  try {
    const chat = await freeLlmChat([{ role: "user", content: "Reply with OK" }], "auto");
    out.chat = { ok: true, detail: `model=${chat.model} len=${chat.content.length}` };
  } catch (e) {
    out.chat = { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }

  try {
    await freeLlmImageGenerate("tiny red square", path.join(tmp, "img.png"));
    out.images = { ok: true, detail: "b64/url saved" };
  } catch (e) {
    out.images = { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }

  try {
    await freeLlmSpeech("xin chao", path.join(tmp, "speech.mp3"));
    out.speech = { ok: true, detail: "mp3 saved" };
  } catch (e) {
    out.speech = { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }

  try {
    await freeLlmVideoGenerate("simple color loop", path.join(tmp, "clip.mp4"));
    out.videos = { ok: true, detail: "mp4 saved" };
  } catch (e) {
    out.videos = { ok: false, detail: e instanceof Error ? e.message : String(e) };
  }

  return out;
}
