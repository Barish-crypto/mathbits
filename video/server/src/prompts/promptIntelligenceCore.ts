/**
 * M17.1 PromptIntelligenceCore — discovery → selection → optimization →
 * composition → versioning → provenance → evaluation.
 *
 * Fallback (with evidence): verified_cache → fresh MCP → local library → safe default.
 * Bounded retries, timeouts (via MCP client), rate-limit handling, circuit breaker.
 * Cost: $0. Never logs full API keys.
 */
import type {
  ComposedPromptPack,
  PromptAgentHints,
  PromptRole,
  PromptSourceUsed,
  RankedPrompt,
} from "./types.js";
import { PROMPT_INTEL_CORE_VERSION } from "./types.js";
import {
  PromptIntelligenceEngine,
  promptIntelMode,
} from "./promptIntelligence.js";
import {
  getPromptsChatMcp,
  type PromptsChatMcpClient,
} from "./promptsChatMcp.js";
import { promptsKeyStatus } from "./promptsKey.js";
import { sanitizeExternalPrompt } from "./promptSecurity.js";
import { searchLocalLibrary } from "./localLibrary.js";
import {
  getMcpCircuitSnapshot,
  isMcpCircuitOpen,
  recordMcpFailure,
  recordMcpSuccess,
} from "./promptCircuitBreaker.js";
import { readVerifiedCache, writeVerifiedCache } from "./promptVerifiedCache.js";
import { logger } from "../utils/logger.js";

const ROLE_QUERIES: Record<PromptRole, string[]> = {
  script: ["short form video script", "tiktok voiceover script", "faceless video script"],
  hook: ["video hook", "scroll stopping opener", "short form hook"],
  storyboard: ["storyboard scene", "vertical video scenes", "shot list short form"],
  visual: ["vertical image prompt", "cinematic still prompt", "product showcase visual"],
  research: ["fact check research", "explain simply", "educational summary"],
  audio: ["voiceover pacing", "narration tone short form", "tiktok voice delivery"],
  growth: ["tiktok title hashtags", "short form metadata seo", "viral caption craft"],
  vs_camera: ["cinematic camera move", "vertical video camera plan", "dolly pan orbit shot"],
  general: ["ai prompt best practices", "content creation"],
};

const PIPELINE_ROLES: PromptRole[] = [
  "research",
  "script",
  "hook",
  "storyboard",
  "visual",
  "audio",
  "growth",
  "vs_camera",
];

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function maxRetries(): number {
  const n = Number(process.env.PROMPTS_MCP_MAX_RETRIES || 2);
  return Number.isFinite(n) && n >= 0 ? Math.min(5, Math.floor(n)) : 2;
}

function isRateLimitedError(msg: string): boolean {
  return /429|rate.?limit|too many requests|quota/i.test(msg);
}

function safeDefaults(language: string): PromptAgentHints {
  const vi = language.toLowerCase().startsWith("vi");
  return {
    scriptHint: vi
      ? "Hook cụ thể → 1 mẹo → ví dụ ngắn → CTA. Không bịa % hay view."
      : "Concrete hook → one tip → micro example → CTA. No invented stats.",
    hookHint: vi
      ? "Một câu mở ≤18 từ, gọi đúng nỗi đau, không clickbait giả."
      : "One opener ≤18 words naming a felt pain — no fake clickbait.",
    visualHint: "Bright vertical still, clear subject, daylight, no text overlay, no black frame.",
    storyboardHint: vi
      ? "4 cảnh dọc: hook cận → ngữ cảnh rộng → mẹo trung → CTA. visualPrompt cụ thể, không chữ trên ảnh."
      : "4 vertical beats: hook CU → context wide → tip medium → CTA. Concrete visualPrompt, no on-image text.",
    researchHint: vi
      ? "3–4 fact nói được; đánh dấu ý kiến vs sự kiện; cấm bịa thống kê/citation."
      : "3–4 speakable facts; mark opinion vs fact; never invent stats/citations.",
    audioHint: vi
      ? "Giọng rõ, nhịp vừa, nghỉ ngắn giữa ý; tránh đọc meta/nhãn LLM; khớp thời lượng mục tiêu."
      : "Clear pacing, short pauses between beats; no LLM meta labels; match target duration.",
    growthHint: vi
      ? "Title ≤70 ký tự, mô tả 1–2 câu, 5 hashtag niche+broad, thumbnail 1 chủ thể sáng."
      : "Title ≤70 chars, 1–2 sentence description, 5 niche+broad hashtags, bright single-subject thumb.",
    vsCameraHint:
      "2–4 shots; moves in static|dolly_in|dolly_out|pan_left|pan_right|orbit|crane_up; vertical FOV; subject-centered.",
  };
}

function wrapHint(raw: string | undefined, fallback: string, language: string): string {
  const vi = language.toLowerCase().startsWith("vi");
  const san = sanitizeExternalPrompt(raw || fallback, 360);
  if (vi && san.text && !/[àáạảãâăèéêìíòóôơùúýđ]/i.test(san.text)) {
    return `${san.text}\n(Áp dụng cho voiceover tiếng Việt, lời nói được, không bịa số liệu.)`;
  }
  return san.text || fallback;
}

export interface ResolveForPipelineInput {
  topic: string;
  language?: string;
  /** Force mock MCP (tests). */
  forceMock?: boolean;
  /** Skip verified cache (tests / refresh). */
  skipCache?: boolean;
  /** Injectable client (tests). */
  client?: PromptsChatMcpClient;
  roles?: PromptRole[];
}

function shouldForceMock(forceMock?: boolean): boolean {
  if (forceMock) return true;
  const mode = (process.env.PROMPTS_MCP_MODE || "").toLowerCase();
  return mode === "mock" || mode === "offline";
}

/**
 * Free-produce prefers live MCP when key present (breaker-aware).
 * AGENT_PROMPT_INTEL=off → safe defaults only.
 * Explicit PROMPTS_MCP_MODE=mock → labeled mcp_mock (never pretend live).
 */
function pipelineWantsNetwork(forceMock?: boolean): boolean {
  if (promptIntelMode() === "off") return false;
  if (shouldForceMock(forceMock)) return false;
  return true;
}

async function resolveRoleWithRetry(
  engine: PromptIntelligenceEngine,
  client: PromptsChatMcpClient,
  query: string,
  role: PromptRole,
  language: string
): Promise<Awaited<ReturnType<PromptIntelligenceEngine["resolve"]>>> {
  let lastErr: unknown;
  const retries = maxRetries();
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const report = await engine.resolve({
        query,
        role,
        language,
        limit: 4,
        client,
        cacheToLocal: !client.isMock(),
      });
      recordMcpSuccess();
      return report;
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? e.message : String(e);
      recordMcpFailure(msg);
      if (attempt < retries) {
        const backoff = isRateLimitedError(msg)
          ? 400 * (attempt + 1) * (attempt + 1)
          : 120 * (attempt + 1);
        await sleep(backoff);
        continue;
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

function optimizeSelected(ranked: RankedPrompt[]): RankedPrompt | undefined {
  if (!ranked.length) return undefined;
  // Prefer short-form fit + safety; bump local short-form seeds when MCP corpus is coding-skewed
  const scored = [...ranked].sort((a, b) => {
    const sa = a.relevanceScore * 0.5 + a.shortFormFit * 0.35 + a.safetyScore * 0.15;
    const sb = b.relevanceScore * 0.5 + b.shortFormFit * 0.35 + b.safetyScore * 0.15;
    return sb - sa;
  });
  return scored[0];
}

function evaluatePack(
  hints: PromptAgentHints,
  selected: Array<RankedPrompt | undefined>
): ComposedPromptPack["evaluation"] {
  const notes: string[] = [];
  const present = selected.filter(Boolean) as RankedPrompt[];
  const shortFormFit = present.length
    ? Math.round(present.reduce((a, p) => a + p.shortFormFit, 0) / present.length)
    : 55;
  const safetyScore = present.length
    ? Math.round(present.reduce((a, p) => a + p.safetyScore, 0) / present.length)
    : 80;
  const hintCount = Object.values(hints).filter((h) => h && String(h).trim().length > 8).length;
  if (hintCount < 4) notes.push("thin_hint_coverage");
  if (shortFormFit < 50) notes.push("low_short_form_fit");
  if (safetyScore < 60) notes.push("low_safety");
  const overallFit = Math.round(
    shortFormFit * 0.4 + safetyScore * 0.3 + Math.min(100, hintCount * 12) * 0.3
  );
  const passed = overallFit >= 45 && safetyScore >= 50;
  if (!passed) notes.push("eval_soft_fail_using_defaults_ok");
  return { overallFit, shortFormFit, safetyScore, passed, notes };
}

export class PromptIntelligenceCore {
  private engine = new PromptIntelligenceEngine();

  /**
   * Compose a full prompt pack for free-produce with transparent provenance.
   */
  async resolveForPipeline(input: ResolveForPipelineInput): Promise<ComposedPromptPack> {
    const language = (input.language || "vi").toLowerCase();
    const topic = String(input.topic || "short form video").trim() || "short form video";
    const roles = input.roles?.length ? input.roles : PIPELINE_ROLES;
    const ks = promptsKeyStatus();
    const warnings: string[] = [];
    const defaults = safeDefaults(language);
    const forceMock = shouldForceMock(input.forceMock);
    const circuit = getMcpCircuitSnapshot();

    if (promptIntelMode() === "off") {
      return this.packFromHints({
        topic,
        language,
        hints: defaults,
        sourceUsed: "safe_default",
        roleSources: Object.fromEntries(roles.map((r) => [r, "safe_default" as PromptSourceUsed])),
        promptIds: [],
        mcpMock: false,
        mcpAttempted: false,
        mcpConnected: false,
        cacheHit: false,
        circuitOpen: circuit.open,
        keyFingerprint: ks.fingerprint,
        warnings: ["AGENT_PROMPT_INTEL=off"],
        selectedByRole: {},
      });
    }

    // 1) Verified cache (prefer before network)
    if (!input.skipCache) {
      const cacheHit = readVerifiedCache({ topic, language, role: "script" });
      if (cacheHit?.hints) {
        const hints: PromptAgentHints = { ...defaults, ...cacheHit.hints };
        return this.packFromHints({
          topic,
          language,
          hints,
          sourceUsed: "verified_cache",
          roleSources: Object.fromEntries(roles.map((r) => [r, "verified_cache" as PromptSourceUsed])),
          promptIds: cacheHit.selected?.id ? [cacheHit.selected.id] : [],
          mcpMock: false,
          mcpAttempted: false,
          mcpConnected: false,
          cacheHit: true,
          circuitOpen: circuit.open,
          keyFingerprint: ks.fingerprint,
          warnings,
          selectedByRole: cacheHit.selected ? { script: cacheHit.selected } : {},
        });
      }
    }

    const selectedByRole: Partial<Record<PromptRole, RankedPrompt>> = {};
    const roleSources: Partial<Record<PromptRole, PromptSourceUsed>> = {};
    const promptIds: string[] = [];
    let mcpAttempted = false;
    let mcpConnected = false;
    let primarySource: PromptSourceUsed = "safe_default";
    const wantNet = pipelineWantsNetwork(input.forceMock);
    const circuitOpen = isMcpCircuitOpen();

    // 2) Fresh MCP (live when key/network allowed; explicit mock labeled separately)
    if ((wantNet && !circuitOpen) || forceMock) {
      mcpAttempted = true;
      const client =
        input.client ||
        getPromptsChatMcp({
          mock: forceMock,
          timeoutMs: Number(process.env.PROMPTS_MCP_TIMEOUT_MS || 12_000) || 12_000,
        });
      const sourceLabel: PromptSourceUsed = forceMock || client.isMock() ? "mcp_mock" : "mcp_live";
      try {
        await Promise.all(
          roles.map(async (role) => {
            const q = `${topic} ${ROLE_QUERIES[role]?.[0] || role}`;
            try {
              const engineReport = await resolveRoleWithRetry(
                this.engine,
                client,
                q,
                role,
                language
              );
              mcpConnected = engineReport.mcpConnected || mcpConnected;
              const mcpHits = engineReport.discovered.filter((d) => d.source === "prompts.chat");
              const selected = optimizeSelected(mcpHits.length ? mcpHits : engineReport.discovered);
              if (selected) {
                selectedByRole[role] = selected;
                roleSources[role] =
                  selected.source === "prompts.chat" ? sourceLabel : "local_library";
                promptIds.push(selected.id);
              }
            } catch (e) {
              const msg = e instanceof Error ? e.message : String(e);
              warnings.push(`mcp_role_${role}:${msg.slice(0, 120)}`);
            }
          })
        );
        if (Object.values(roleSources).some((s) => s === sourceLabel)) {
          primarySource = sourceLabel;
        } else if (Object.keys(selectedByRole).length) {
          primarySource = "local_library";
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        warnings.push(`mcp_pipeline:${msg.slice(0, 160)}`);
        logger.warn("PromptIntelligenceCore MCP path failed", {
          error: msg.slice(0, 160),
          keyFingerprint: ks.fingerprint,
          mock: forceMock,
        });
      }
    } else if (circuitOpen) {
      warnings.push("mcp_circuit_open");
    }

    // 3) Local library fill for missing roles
    for (const role of roles) {
      if (selectedByRole[role]) continue;
      const local = searchLocalLibrary(topic, role);
      const pick = optimizeSelected(local);
      if (pick) {
        selectedByRole[role] = pick;
        roleSources[role] = "local_library";
        promptIds.push(pick.id);
        if (primarySource === "safe_default") primarySource = "local_library";
      }
    }

    // 4) Compose hints (selected → safe default)
    const hints: PromptAgentHints = {
      researchHint: wrapHint(selectedByRole.research?.sanitizedHint, defaults.researchHint!, language),
      scriptHint: wrapHint(selectedByRole.script?.sanitizedHint, defaults.scriptHint!, language),
      hookHint: wrapHint(
        selectedByRole.hook?.sanitizedHint || selectedByRole.script?.sanitizedHint,
        defaults.hookHint!,
        language
      ),
      storyboardHint: wrapHint(
        selectedByRole.storyboard?.sanitizedHint,
        defaults.storyboardHint!,
        language
      ),
      visualHint: wrapHint(
        selectedByRole.visual?.sanitizedHint || selectedByRole.storyboard?.sanitizedHint,
        defaults.visualHint!,
        language
      ),
      audioHint: wrapHint(selectedByRole.audio?.sanitizedHint, defaults.audioHint!, language),
      growthHint: wrapHint(selectedByRole.growth?.sanitizedHint, defaults.growthHint!, language),
      vsCameraHint: wrapHint(selectedByRole.vs_camera?.sanitizedHint, defaults.vsCameraHint!, language),
    };

    for (const role of roles) {
      if (!roleSources[role]) roleSources[role] = "safe_default";
    }
    if (primarySource === "safe_default" && !Object.keys(selectedByRole).length) {
      warnings.push("all_safe_defaults");
    }

    // Persist verified cache only when we got MCP or local content
    if (primarySource === "mcp_live" || primarySource === "local_library" || primarySource === "mcp_mock") {
      try {
        writeVerifiedCache({
          topic,
          language,
          role: "script",
          hints,
          selected: selectedByRole.script,
          sourceUsed: primarySource,
        });
      } catch {
        /* non-fatal */
      }
    }

    const pack = this.packFromHints({
      topic,
      language,
      hints,
      sourceUsed: primarySource,
      roleSources,
      promptIds: [...new Set(promptIds)].slice(0, 24),
      mcpMock: forceMock || primarySource === "mcp_mock",
      mcpAttempted,
      mcpConnected,
      cacheHit: false,
      circuitOpen,
      keyFingerprint: ks.fingerprint,
      warnings,
      selectedByRole,
    });

    logger.info("PromptIntelligenceCore resolved for pipeline", {
      topic: topic.slice(0, 80),
      sourceUsed: pack.provenance.sourceUsed,
      mcpMock: pack.provenance.mcpMock,
      mcpConnected: pack.provenance.mcpConnected,
      cacheHit: pack.provenance.cacheHit,
      circuitOpen: pack.provenance.circuitOpen,
      keyFingerprint: ks.fingerprint,
      overallFit: pack.evaluation.overallFit,
      spendCents: 0,
    });

    return pack;
  }

  private packFromHints(opts: {
    topic: string;
    language: string;
    hints: PromptAgentHints;
    sourceUsed: PromptSourceUsed;
    roleSources?: Partial<Record<PromptRole, PromptSourceUsed>>;
    promptIds: string[];
    mcpMock: boolean;
    mcpAttempted: boolean;
    mcpConnected: boolean;
    cacheHit: boolean;
    circuitOpen: boolean;
    keyFingerprint?: string;
    warnings: string[];
    selectedByRole: Partial<Record<PromptRole, RankedPrompt>>;
  }): ComposedPromptPack {
    const evaluation = evaluatePack(opts.hints, Object.values(opts.selectedByRole));
    return {
      topic: opts.topic,
      language: opts.language,
      hints: opts.hints,
      selectedByRole: opts.selectedByRole,
      provenance: {
        sourceUsed: opts.sourceUsed,
        roleSources: opts.roleSources,
        promptIds: opts.promptIds,
        coreVersion: PROMPT_INTEL_CORE_VERSION,
        mcpMock: opts.mcpMock,
        mcpAttempted: opts.mcpAttempted,
        mcpConnected: opts.mcpConnected,
        keyFingerprint: opts.keyFingerprint,
        cacheHit: opts.cacheHit,
        circuitOpen: opts.circuitOpen,
        evaluatedAt: new Date().toISOString(),
        warnings: opts.warnings,
        spendCents: 0,
      },
      evaluation,
    };
  }
}

let coreSingleton: PromptIntelligenceCore | null = null;

export function getPromptIntelligenceCore(): PromptIntelligenceCore {
  if (!coreSingleton) coreSingleton = new PromptIntelligenceCore();
  return coreSingleton;
}

export function resetPromptIntelligenceCoreForTests(): void {
  coreSingleton = null;
}
