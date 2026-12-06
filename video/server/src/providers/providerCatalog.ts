import type { CostTier } from "./costPolicy.js";

export type MediaCapability =
  | "chat"
  | "script"
  | "image"
  | "video"
  | "tts"
  | "music"
  | "sfx"
  | "compose";

export type AuthRequirement = "none" | "api_key" | "oauth" | "local_binary" | "registration";

export type ProviderHealthStatus =
  | "ready"
  | "needs_key"
  | "needs_registration"
  | "exhausted"
  | "cooldown"
  | "unhealthy"
  | "unverified"
  | "disabled";

export interface ProviderCatalogEntry {
  id: string;
  name: string;
  capabilities: MediaCapability[];
  costTier: CostTier;
  auth: AuthRequirement;
  /** Env var that holds the secret, if any */
  keyEnv?: string;
  baseUrlEnv?: string;
  defaultBaseUrl: string;
  /** Official docs / pricing URL */
  docsUrl: string;
  freeQuotaNotes: string;
  rateLimitNotes: string;
  commercialNotes: string;
  /** When true, never auto-select under free_only even if somehow configured */
  paidByDefault?: boolean;
  /** Local tool path hints */
  localHints?: string[];
  onboarding?: string;
}

/**
 * Static discovery catalog — official/docs-based, not live credentials.
 * Last reviewed: 2026-12-06 Asia/Saigon.
 */
export const PROVIDER_CATALOG: ProviderCatalogEntry[] = [
  {
    id: "freellmapi",
    name: "FreeLLMAPI (self-hosted OpenAI gateway)",
    capabilities: ["chat", "script", "image", "video", "tts"],
    costTier: "free",
    auth: "api_key",
    keyEnv: "FREELLM_API_KEY",
    baseUrlEnv: "FREELLM_BASE_URL",
    defaultBaseUrl: "http://127.0.0.1:31415/v1",
    docsUrl: "https://github.com/tashfeenahmed/freellmapi/blob/main/docs/en/api/01-rest-api.md",
    freeQuotaNotes:
      "Aggregates upstream free tiers; quota is per connected upstream key. Public freellmapi.com is a lander — run the gateway locally or point FREELLM_BASE_URL at your instance.",
    rateLimitNotes: "Upstream 429 → router failover; gateway returns exhausted/cooldown states via /v1/models?execution_status=ready",
    commercialNotes: "Depends on each upstream provider ToS; verify before commercial TikTok publish.",
    onboarding:
      "1) Install FreeLLMAPI locally 2) Connect free upstream keys in its dashboard 3) Create unified key 4) Set FREELLM_API_KEY + FREELLM_BASE_URL (e.g. http://127.0.0.1:3040/v1). Never commit the key.",
  },
  {
    id: "ollama",
    name: "Ollama (local LLM)",
    capabilities: ["chat", "script"],
    costTier: "free_local",
    auth: "local_binary",
    defaultBaseUrl: "http://127.0.0.1:11434",
    docsUrl: "https://ollama.com/",
    freeQuotaNotes: "Unlimited local; constrained by machine GPU/CPU and installed models.",
    rateLimitNotes: "Single-machine concurrency; no cloud rate limit.",
    commercialNotes: "Model licenses vary (check each GGUF/model card).",
    localHints: ["ollama", "http://127.0.0.1:11434/api/tags"],
  },
  {
    id: "pollinations",
    name: "Pollinations AI (anonymous image)",
    capabilities: ["image"],
    costTier: "free_anonymous",
    auth: "none",
    defaultBaseUrl: "https://image.pollinations.ai",
    docsUrl: "https://pollinations.ai/",
    freeQuotaNotes: "Public anonymous image URL API; fair-use / may throttle. No card.",
    rateLimitNotes: "Unpublished soft limits; back off on 429/5xx.",
    commercialNotes: "Review Pollinations terms before monetized publishing.",
  },
  {
    id: "edge_tts",
    name: "Microsoft Edge TTS (edge-tts)",
    capabilities: ["tts"],
    costTier: "free_anonymous",
    auth: "local_binary",
    defaultBaseUrl: "local:edge-tts",
    docsUrl: "https://github.com/rany2/edge-tts",
    freeQuotaNotes: "Uses public Edge read-aloud endpoint via Python edge-tts; no API key.",
    rateLimitNotes: "Client-side; avoid abusive parallel bursts.",
    commercialNotes: "Microsoft ToS for Edge TTS may restrict some commercial uses — verify.",
    localHints: ["python -m edge_tts", "edge-tts"],
  },
  {
    id: "sapi_tts",
    name: "Windows SAPI TTS (local)",
    capabilities: ["tts"],
    costTier: "free_local",
    auth: "local_binary",
    defaultBaseUrl: "local:sapi",
    docsUrl: "https://learn.microsoft.com/en-us/dotnet/api/system.speech.synthesis",
    freeQuotaNotes: "Unlimited local; English desktop voices typical on Windows.",
    rateLimitNotes: "None (local).",
    commercialNotes: "OS component — fine for local generation.",
    localHints: ["System.Speech"],
  },
  {
    id: "pexels",
    name: "Pexels Photos API",
    capabilities: ["image"],
    costTier: "free",
    auth: "api_key",
    keyEnv: "PEXELS_API_KEY",
    defaultBaseUrl: "https://api.pexels.com/v1",
    docsUrl: "https://www.pexels.com/api/",
    freeQuotaNotes:
      "Free API key required (register at pexels.com/api). Soft cap via PEXELS_DAILY_SOFT_CAP (default 180). Official API only — no scrape.",
    rateLimitNotes: "HTTP 429 → cooldown; respect Pexels rate guidelines.",
    commercialNotes: "Pexels License — free to use; attribution appreciated, follow current license.",
    onboarding: "1) Create free Pexels API key 2) Set PEXELS_API_KEY 3) Restart server. Never commit the key.",
  },
  {
    id: "pixabay",
    name: "Pixabay Photos API",
    capabilities: ["image"],
    costTier: "free",
    auth: "api_key",
    keyEnv: "PIXABAY_API_KEY",
    defaultBaseUrl: "https://pixabay.com/api",
    docsUrl: "https://pixabay.com/api/docs/",
    freeQuotaNotes:
      "Free API key required. Soft cap via PIXABAY_DAILY_SOFT_CAP (default 90). Official API only — no scrape.",
    rateLimitNotes: "Rate limits per key; 429 → cooldown.",
    commercialNotes: "Pixabay Content License — review before commercial publish.",
    onboarding: "1) Register at pixabay.com/api/docs 2) Set PIXABAY_API_KEY 3) Restart. Never commit the key.",
  },
  {
    id: "local_svg",
    name: "Local SVG scene generator",
    capabilities: ["image"],
    costTier: "free_local",
    auth: "local_binary",
    defaultBaseUrl: "local:svg",
    docsUrl: "https://ffmpeg.org/",
    freeQuotaNotes: "Unlimited local SVG→PNG; multi-shape gradients — never solid-color-only primary.",
    rateLimitNotes: "CPU-bound FFmpeg rasterize.",
    commercialNotes: "Generated locally — project-owned assets.",
    localHints: ["ffmpeg"],
  },
  {
    id: "ffmpeg_local",
    name: "Local FFmpeg assets + compose",
    capabilities: ["image", "music", "sfx", "compose", "video"],
    costTier: "free_local",
    auth: "local_binary",
    defaultBaseUrl: "local:ffmpeg",
    docsUrl: "https://ffmpeg.org/",
    freeQuotaNotes:
      "Unlimited local encode; last-resort stills/tones when stock/AI/SVG unavailable. Solid plane is NOT the default full-scene visual.",
    rateLimitNotes: "CPU-bound.",
    commercialNotes: "FFmpeg LGPL/GPL — comply with license for distribution.",
    localHints: ["ffmpeg", "ffprobe"],
  },
  {
    id: "openai",
    name: "OpenAI API",
    capabilities: ["chat", "script", "image", "tts"],
    costTier: "paid",
    auth: "api_key",
    keyEnv: "OPENAI_API_KEY",
    baseUrlEnv: "OPENAI_BASE_URL",
    defaultBaseUrl: "https://api.openai.com/v1",
    docsUrl: "https://platform.openai.com/docs/pricing",
    freeQuotaNotes: "No ongoing free production quota suitable for 20 videos/day.",
    rateLimitNotes: "Paid tier RPM/TPM.",
    commercialNotes: "Paid — blocked under COST_MODE=free_only.",
    paidByDefault: true,
  },
  {
    id: "gemini",
    name: "Google Gemini API",
    capabilities: ["chat", "script"],
    costTier: "trial_credit",
    auth: "api_key",
    keyEnv: "GEMINI_API_KEY",
    baseUrlEnv: "GEMINI_BASE_URL",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    docsUrl: "https://ai.google.dev/pricing",
    freeQuotaNotes: "Has a free tier with limits; treat as trial_credit (requires key registration).",
    rateLimitNotes: "Free-tier RPM limits; 429 common.",
    commercialNotes: "Requires Google AI Studio key — onboarding only, never fabricate keys.",
    onboarding: "Create a Google AI Studio key, set GEMINI_API_KEY, and COST_MODE=allow_trial if you accept trial limits.",
  },
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    capabilities: ["tts"],
    costTier: "trial_credit",
    auth: "api_key",
    keyEnv: "VOICE_API_KEY",
    baseUrlEnv: "VOICE_BASE_URL",
    defaultBaseUrl: "https://api.elevenlabs.io/v1",
    docsUrl: "https://elevenlabs.io/pricing",
    freeQuotaNotes: "Limited free character quota with account; not anonymous.",
    rateLimitNotes: "Character/month caps.",
    commercialNotes: "Free tier ToS apply; blocked in free_only until COST_MODE=allow_trial.",
    onboarding: "Register at ElevenLabs, set VOICE_API_KEY, enable COST_MODE=allow_trial only if accepting their free tier.",
  },
];

export function getCatalogEntry(id: string): ProviderCatalogEntry | undefined {
  return PROVIDER_CATALOG.find((p) => p.id === id);
}

export function catalogByCapability(cap: MediaCapability): ProviderCatalogEntry[] {
  return PROVIDER_CATALOG.filter((p) => p.capabilities.includes(cap));
}
