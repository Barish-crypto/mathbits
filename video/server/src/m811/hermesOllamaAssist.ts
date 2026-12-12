/**
 * Hermes Agent + local Ollama assist for Singularity recursive code improve.
 *
 * Uses the same Ollama OpenAI-compatible endpoint Hermes configures
 * (`providers.ollama-launch` → http://127.0.0.1:11434/v1), via the project's
 * `ollamaAdapter` — never paid Grok/xAI.
 *
 * Hardware (GTX 1660 6GB / ~64GB RAM) — dual runtime:
 * - **Hermes UI Local Models:** llama.cpp `Qwen3.8-27B-UD-Q4_K_M` at :18434
 *   (Cursor-auth; Singularity cannot call it — 401).
 * - **Singularity loop bridge:** Ollama tag `qwen3.8:27b` (same family, :11434).
 * - **Fast fallback:** Ollama `qwen2.5-coder:7b` — fits GPU; OK for 60s waves.
 * - 27B → use intervalSeconds ≥ 180 so ticks do not thrash.
 *
 * Override: SINGULARITY_OLLAMA_MODEL or config.hermes.model / ollamaModel.
 * Pull: `ollama pull qwen3.8:27b` and/or `ollama pull qwen2.5-coder:7b`
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { extractJson } from "../agents/freeLlmAssist.js";
import { ollamaChat, ollamaHealth, getOllamaBaseUrl } from "../providers/adapters/ollamaAdapter.js";
import { logger } from "../utils/logger.js";

/** Fast-loop / fallback — fits GTX 1660 6GB VRAM. */
export const DEFAULT_CODER_MODEL = "qwen2.5-coder:7b";
/** Optional Ollama mid quality (partial offload) — set via SINGULARITY_OLLAMA_MODEL. */
export const QUALITY_OLLAMA_CODER_MODEL = "qwen2.5-coder:14b";
/**
 * User active quality (Ollama bridge) — same family as Hermes UI 27B.
 * Prefer this when config/env pin 27B; interval should be ~180s.
 */
export const QUALITY_OLLAMA_27B_MODEL = "qwen3.8:27b";
/**
 * Cursor/Hermes Local Models (llama.cpp) id — Hermes UI only (:18434).
 * Uses system RAM on 6GB VRAM — much slower. Not directly callable by Singularity.
 */
export const QUALITY_LLAMACPP_AGENT_MODEL = "Qwen3.8-27B-UD-Q4_K_M";
/** Last-resort fast tag if preferred missing. */
export const FALLBACK_CODER_MODEL = "qwen2.5-coder:7b";
export const HERMES_OLLAMA_PROVIDER = "ollama-launch";
/** Documented Hermes llama.cpp OpenAI base (auth-gated; loop does not use). */
export const HERMES_LLAMACPP_BASE_URL = "http://127.0.0.1:18434/v1";

export type HermesModelStatus =
  | "OK"
  | "OLLAMA_UNAVAILABLE"
  | "OLLAMA_MODEL_MISSING"
  | "HERMES_UNAVAILABLE"
  | "MODEL_UNAVAILABLE"
  | "EMPTY";

export interface HermesModelResolve {
  status: HermesModelStatus;
  model: string | null;
  modelsAvailable: string[];
  preferred: string;
  fallback: string;
  ollamaBaseUrl: string;
  hermesBin: string | null;
  pullHint: string;
  detail: string;
}

export interface HermesChatResult {
  content: string;
  model: string;
  provider: "hermes-ollama" | "hermes-cli";
  path: "ollama_adapter" | "hermes_cli";
}

export interface HermesConfigKnobs {
  /** Primary Ollama tag (default qwen2.5-coder:7b for 1660) */
  model?: string;
  /** Fallback if preferred missing (default qwen2.5-coder:7b) */
  fallbackModel?: string;
  /** Hermes home (default %LOCALAPPDATA%/hermes or ~/.hermes) */
  home?: string;
  /** When true, try `hermes chat --oneshot` before direct Ollama */
  preferCli?: boolean;
}

function hermesHomeCandidates(extra?: string): string[] {
  const out: string[] = [];
  if (extra) out.push(extra);
  if (process.env.HERMES_HOME) out.push(process.env.HERMES_HOME);
  if (process.env.LOCALAPPDATA) {
    out.push(path.join(process.env.LOCALAPPDATA, "hermes"));
  }
  out.push(path.join(process.env.USERPROFILE || "", ".hermes"));
  out.push(path.join(process.env.HOME || "", ".hermes"));
  return [...new Set(out.filter(Boolean))];
}

export function findHermesBin(hermesHome?: string): string | null {
  const envBin = (process.env.HERMES_BIN || "").trim();
  if (envBin && fs.existsSync(envBin)) return envBin;
  for (const home of hermesHomeCandidates(hermesHome)) {
    const win = path.join(home, "bin", "hermes.exe");
    const nix = path.join(home, "bin", "hermes");
    if (fs.existsSync(win)) return win;
    if (fs.existsSync(nix)) return nix;
  }
  return null;
}

/** Read Hermes providers.ollama-launch.api if present (best-effort YAML scrape). */
export function readHermesOllamaApiUrl(hermesHome?: string): string | null {
  for (const home of hermesHomeCandidates(hermesHome)) {
    const cfg = path.join(home, "config.yaml");
    if (!fs.existsSync(cfg)) continue;
    try {
      const raw = fs.readFileSync(cfg, "utf8");
      const block = raw.match(/ollama-launch:\s*\n([\s\S]*?)(?=\n\S|\n[a-z]|\n*$)/);
      if (!block) continue;
      const api = block[1].match(/^\s*api:\s*(\S+)/m);
      if (api?.[1]) return api[1].replace(/\/$/, "");
    } catch {
      /* ignore */
    }
  }
  return null;
}

export function resolveSingularityOllamaModel(knobs?: HermesConfigKnobs): {
  preferred: string;
  fallback: string;
} {
  const env = (process.env.SINGULARITY_OLLAMA_MODEL || "").trim();
  const preferred = env || (knobs?.model || "").trim() || DEFAULT_CODER_MODEL;
  // Heavy quality tags fall back to 7b when not pulled.
  const heavy = /27b|14b/i.test(preferred);
  const fallback =
    (knobs?.fallbackModel || "").trim() ||
    (heavy ? DEFAULT_CODER_MODEL : FALLBACK_CODER_MODEL);
  return { preferred, fallback };
}

function modelMatches(have: string[], want: string): string | null {
  const w = want.toLowerCase();
  const exact = have.find((m) => m.toLowerCase() === w);
  if (exact) return exact;
  // tolerate tags without digest / partial match on name:tag
  const prefix = have.find((m) => m.toLowerCase().startsWith(w));
  if (prefix) return prefix;
  const loose = have.find((m) => m.toLowerCase().includes(w.split(":")[0]!));
  // Only accept loose if tag also matches when provided
  if (loose && w.includes(":")) {
    const tag = w.split(":")[1];
    if (tag && loose.toLowerCase().includes(`:${tag}`)) return loose;
    return null;
  }
  return null;
}

export async function resolveHermesOllamaModel(knobs?: HermesConfigKnobs): Promise<HermesModelResolve> {
  const { preferred, fallback } = resolveSingularityOllamaModel(knobs);
  const ollamaBaseUrl = getOllamaBaseUrl();
  const hermesBin = findHermesBin(knobs?.home);
  const pullHint = `ollama pull ${preferred}`;

  const health = await ollamaHealth();
  if (!health.ok) {
    return {
      status: "OLLAMA_UNAVAILABLE",
      model: null,
      modelsAvailable: health.models || [],
      preferred,
      fallback,
      ollamaBaseUrl,
      hermesBin,
      pullHint,
      detail: health.error || "Ollama not reachable at " + ollamaBaseUrl,
    };
  }

  const models = health.models || [];
  const picked = modelMatches(models, preferred) || modelMatches(models, fallback);
  if (!picked) {
    return {
      status: "OLLAMA_MODEL_MISSING",
      model: null,
      modelsAvailable: models,
      preferred,
      fallback,
      ollamaBaseUrl,
      hermesBin,
      pullHint,
      detail: `Neither ${preferred} nor ${fallback} installed. Run: ${pullHint}`,
    };
  }

  return {
    status: "OK",
    model: picked,
    modelsAvailable: models,
    preferred,
    fallback,
    ollamaBaseUrl,
    hermesBin,
    pullHint,
    detail: picked === preferred || picked.toLowerCase().startsWith(preferred.toLowerCase())
      ? `using ${picked}`
      : `preferred ${preferred} missing — using fallback ${picked}`,
  };
}

function runHermesCliOnce(params: {
  bin: string;
  model: string;
  prompt: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; text: string; error?: string }> {
  return new Promise((resolve) => {
    const args = [
      "chat",
      "-q",
      params.prompt,
      "--oneshot",
      "-Q",
      "--format",
      "text",
      "--provider",
      HERMES_OLLAMA_PROVIDER,
      "-m",
      params.model,
      "--max-turns",
      "1",
      "--safe-mode",
      "--reasoning",
      "low",
    ];
    const child = spawn(params.bin, args, {
      windowsHide: true,
      env: {
        ...process.env,
        // Force local Ollama path; never open paid providers for this wave
        OLLAMA_HOST: getOllamaBaseUrl().replace(/\/v1$/, ""),
      },
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* ignore */
      }
      resolve({ ok: false, text: stdout, error: `hermes CLI timeout after ${params.timeoutMs}ms` });
    }, params.timeoutMs);
    child.stdout?.on("data", (d) => {
      stdout += String(d);
    });
    child.stderr?.on("data", (d) => {
      stderr += String(d);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ ok: false, text: stdout, error: err.message });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && stdout.trim()) {
        resolve({ ok: true, text: stdout.trim() });
      } else {
        resolve({
          ok: false,
          text: stdout,
          error: stderr.trim().slice(0, 300) || `hermes exit ${code}`,
        });
      }
    });
  });
}

/**
 * Chat for Singularity code-improve proposals.
 * Prefers direct Ollama (Hermes ollama-launch compatible); optional Hermes CLI when preferCli.
 */
export async function hermesOllamaChat(
  messages: Array<{ role: string; content: string }>,
  knobs?: HermesConfigKnobs & { timeoutMs?: number; label?: string }
): Promise<{ ok: true; result: HermesChatResult } | { ok: false; status: HermesModelStatus; detail: string; resolve: HermesModelResolve }> {
  const resolved = await resolveHermesOllamaModel(knobs);
  if (resolved.status !== "OK" || !resolved.model) {
    return {
      ok: false,
      status: resolved.status === "OK" ? "MODEL_UNAVAILABLE" : resolved.status,
      detail: resolved.detail,
      resolve: resolved,
    };
  }

  const preferCli =
    knobs?.preferCli === true ||
    (process.env.SINGULARITY_HERMES_CLI || "").trim() === "1";
  const prompt = messages.map((m) => `${m.role.toUpperCase()}:\n${m.content}`).join("\n\n");
  const heavyModel = /27b|14b/i.test(resolved.model || resolved.preferred || "");
  const defaultTimeout = heavyModel ? 300_000 : 180_000;
  const timeoutMs = knobs?.timeoutMs ?? Number(process.env.SINGULARITY_OLLAMA_TIMEOUT_MS || defaultTimeout);

  if (preferCli && resolved.hermesBin) {
    try {
      const cli = await runHermesCliOnce({
        bin: resolved.hermesBin,
        model: resolved.model,
        prompt,
        timeoutMs,
      });
      if (cli.ok && cli.text.trim()) {
        return {
          ok: true,
          result: {
            content: cli.text,
            model: resolved.model,
            provider: "hermes-cli",
            path: "hermes_cli",
          },
        };
      }
      logger.warn("hermes CLI oneshot failed — falling back to ollama adapter", {
        label: knobs?.label || "singularity",
        error: cli.error,
      });
    } catch (e) {
      logger.warn("hermes CLI spawn error — ollama adapter fallback", {
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }

  try {
    // Temporarily raise predict budget + timeout for code JSON patches
    const prevPredict = process.env.OLLAMA_NUM_PREDICT;
    const prevTimeout = process.env.OLLAMA_TIMEOUT_MS;
    if (!prevPredict) process.env.OLLAMA_NUM_PREDICT = "2048";
    if (!prevTimeout) process.env.OLLAMA_TIMEOUT_MS = String(timeoutMs);
    try {
      const r = await ollamaChat(messages, resolved.model);
      if (!r.content?.trim()) {
        return {
          ok: false,
          status: "EMPTY",
          detail: "Ollama returned empty content",
          resolve: resolved,
        };
      }
      return {
        ok: true,
        result: {
          content: r.content,
          model: r.model || resolved.model,
          provider: "hermes-ollama",
          path: "ollama_adapter",
        },
      };
    } finally {
      if (!prevPredict) delete process.env.OLLAMA_NUM_PREDICT;
      else process.env.OLLAMA_NUM_PREDICT = prevPredict;
      if (!prevTimeout) delete process.env.OLLAMA_TIMEOUT_MS;
      else process.env.OLLAMA_TIMEOUT_MS = prevTimeout;
    }
  } catch (e) {
    return {
      ok: false,
      status: "OLLAMA_UNAVAILABLE",
      detail: e instanceof Error ? e.message : String(e),
      resolve: resolved,
    };
  }
}

export { extractJson };
