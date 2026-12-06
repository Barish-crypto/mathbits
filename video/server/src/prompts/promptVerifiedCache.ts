/**
 * Verified prompt cache — TTL'd, source-stamped entries for PromptIntelligenceCore.
 * Prefer cache hit before fresh MCP. Never stores API keys.
 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { PromptAgentHints, PromptRole, PromptSourceUsed, RankedPrompt } from "./types.js";
import { PROMPT_INTEL_CORE_VERSION } from "./types.js";
import { sanitizeExternalPrompt } from "./promptSecurity.js";

export interface VerifiedCacheEntry {
  key: string;
  topicHash: string;
  language: string;
  role: PromptRole;
  hints: PromptAgentHints;
  selected?: RankedPrompt;
  sourceUsed: PromptSourceUsed;
  coreVersion: string;
  verifiedAt: string;
  expiresAt: string;
}

interface CacheFile {
  version: 1;
  entries: VerifiedCacheEntry[];
}

const DEFAULT_TTL_MS = 6 * 60 * 60 * 1000; // 6h

function cachePath(): string {
  const candidates = [
    process.env.PROMPTS_INTEL_CACHE_FILE,
    path.resolve(process.cwd(), "data", "prompt_intel_cache.json"),
    path.resolve(process.cwd(), "server", "data", "prompt_intel_cache.json"),
    path.resolve("C:/Project/video/server/data/prompt_intel_cache.json"),
  ].filter(Boolean) as string[];
  for (const p of candidates) {
    const dir = path.dirname(p);
    if (fs.existsSync(dir)) return p;
  }
  return candidates[0];
}

function ttlMs(): number {
  const n = Number(process.env.PROMPTS_INTEL_CACHE_TTL_MS || DEFAULT_TTL_MS);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_TTL_MS;
}

export function cacheKeyFor(topic: string, language: string, role: PromptRole): string {
  const raw = `${PROMPT_INTEL_CORE_VERSION}|${language}|${role}|${topic.trim().toLowerCase()}`;
  return createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

function loadFile(): CacheFile {
  const file = cachePath();
  try {
    if (!fs.existsSync(file)) return { version: 1, entries: [] };
    const raw = JSON.parse(fs.readFileSync(file, "utf8")) as CacheFile;
    if (!raw || !Array.isArray(raw.entries)) return { version: 1, entries: [] };
    return { version: 1, entries: raw.entries };
  } catch {
    return { version: 1, entries: [] };
  }
}

function saveFile(data: CacheFile): void {
  const file = cachePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  // Cap disk growth
  data.entries = data.entries.slice(0, 200);
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function stillValid(entry: VerifiedCacheEntry, now = Date.now()): boolean {
  const exp = Date.parse(entry.expiresAt);
  if (!Number.isFinite(exp) || exp <= now) return false;
  if (entry.coreVersion !== PROMPT_INTEL_CORE_VERSION) return false;
  // Must have at least one sanitized hint
  const hints = entry.hints || {};
  return Object.values(hints).some((h) => typeof h === "string" && h.trim().length > 8);
}

export function readVerifiedCache(opts: {
  topic: string;
  language: string;
  role: PromptRole;
}): VerifiedCacheEntry | null {
  const key = cacheKeyFor(opts.topic, opts.language, opts.role);
  const file = loadFile();
  const hit = file.entries.find((e) => e.key === key);
  if (!hit || !stillValid(hit)) return null;
  return hit;
}

export function writeVerifiedCache(opts: {
  topic: string;
  language: string;
  role: PromptRole;
  hints: PromptAgentHints;
  selected?: RankedPrompt;
  sourceUsed: PromptSourceUsed;
}): VerifiedCacheEntry {
  const key = cacheKeyFor(opts.topic, opts.language, opts.role);
  const now = Date.now();
  const entry: VerifiedCacheEntry = {
    key,
    topicHash: key,
    language: opts.language,
    role: opts.role,
    hints: Object.fromEntries(
      Object.entries(opts.hints).map(([k, v]) => [
        k,
        sanitizeExternalPrompt(String(v || ""), 420).text,
      ])
    ) as PromptAgentHints,
    selected: opts.selected,
    // Cache never claims mcp_live forever — stamp as verified_cache on write
    sourceUsed: "verified_cache",
    coreVersion: PROMPT_INTEL_CORE_VERSION,
    verifiedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ttlMs()).toISOString(),
  };
  const file = loadFile();
  const idx = file.entries.findIndex((e) => e.key === key);
  if (idx >= 0) file.entries[idx] = entry;
  else file.entries.unshift(entry);
  // Only persist MCP/local successes — not safe_default alone
  if (opts.sourceUsed === "mcp_live" || opts.sourceUsed === "local_library" || opts.sourceUsed === "mcp_mock") {
    saveFile(file);
  }
  return entry;
}

/** Test helper */
export function clearVerifiedCacheForTests(): void {
  const file = cachePath();
  try {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch {
    /* ignore */
  }
}
