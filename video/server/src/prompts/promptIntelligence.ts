/**
 * Prompt Intelligence Engine — discover → rank → sanitize → agent hints.
 * Uses prompts.chat MCP when available; always has local library fallback.
 * Cost: $0 (MCP free tier / local).
 */
import type { PromptIntelReport, PromptRole, RankedPrompt } from "./types.js";
import { getPromptsChatMcp, type PromptsChatMcpClient } from "./promptsChatMcp.js";
import { promptsKeyStatus } from "./promptsKey.js";
import { sanitizeExternalPrompt } from "./promptSecurity.js";
import { searchLocalLibrary, upsertLocalPrompt, loadLocalLibrary } from "./localLibrary.js";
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

function inferRole(text: string): PromptRole {
  const t = text.toLowerCase();
  if (/hook|opener|scroll/.test(t)) return "hook";
  if (/vs_?camera|camera.?plan|dolly|orbit|crane|virtual.?studio/.test(t)) return "vs_camera";
  if (/audio|voiceover pacing|narration tone|tts|voice delivery/.test(t)) return "audio";
  if (/growth|hashtag|metadata|caption|thumbnail seo/.test(t)) return "growth";
  if (/visual|image|photo|still|cinematic/.test(t)) return "visual";
  if (/storyboard|scene|shot/.test(t)) return "storyboard";
  if (/research|fact|educat/.test(t)) return "research";
  if (/script|voiceover|narrat|dialogue/.test(t)) return "script";
  return "general";
}

/** Resolve limit — Infinity/`|| 8` must not survive into MCP search. */
export function clampPromptIntelLimit(limit: unknown, fallback = 8): number {
  const fb =
    typeof fallback === "number" && Number.isFinite(fallback) && fallback > 0 ? fallback : 8;
  const raw =
    typeof limit === "number" && Number.isFinite(limit) && limit > 0 ? limit : fb;
  const safe = Number.isFinite(raw) && raw > 0 ? raw : fb;
  return Math.min(20, Math.max(3, safe));
}

function shortFormFit(p: {
  title: string;
  description?: string;
  contentPreview?: string;
  tags?: string[];
  type?: string;
}): number {
  const hay = `${p.title} ${p.description || ""} ${p.contentPreview || ""} ${(p.tags || []).join(" ")} ${p.type || ""}`.toLowerCase();
  let score = 35;
  if (/tiktok|short.?form|reels?|shorts?|vertical|voiceover|faceless/.test(hay)) score += 25;
  if (/hook|script|storyboard|visual|image/.test(hay)) score += 15;
  if (/youtube long|novel|ebook|enterprise java/.test(hay)) score -= 20;
  if (p.type === "VIDEO" || p.type === "IMAGE") score += 10;
  if (p.type === "SKILL" || p.type === "TASTE") score -= 5;
  return Math.max(10, Math.min(100, score));
}

function rankRemote(
  items: Array<{
    id: string;
    title: string;
    description?: string;
    contentPreview?: string;
    type?: string;
    tags?: string[];
    category?: string;
    author?: string;
    link?: string;
    votes?: number;
    source: "prompts.chat" | "local";
  }>,
  query: string,
  preferredRole: PromptRole
): RankedPrompt[] {
  const qTokens = query.toLowerCase().split(/\s+/).filter((t) => t.length > 2);
  return items
    .map((p) => {
      const hay = `${p.title} ${p.description || ""} ${p.contentPreview || ""} ${(p.tags || []).join(" ")}`.toLowerCase();
      let relevance = 30;
      for (const t of qTokens) if (hay.includes(t)) relevance += 10;
      const role = preferredRole === "general" ? inferRole(hay) : preferredRole;
      if (role === preferredRole) relevance += 8;
      const votes =
        typeof p.votes === "number" && Number.isFinite(p.votes) && p.votes > 0 ? p.votes : 0;
      relevance += Math.min(15, votes / 5);
      const preview = p.contentPreview || p.description || p.title;
      const san = sanitizeExternalPrompt(preview, 420);
      const fit = shortFormFit(p);
      const overall = Math.round(relevance * 0.45 + fit * 0.35 + san.safetyScore * 0.2);
      return {
        ...p,
        role,
        relevanceScore: Math.min(100, overall),
        shortFormFit: fit,
        safetyScore: san.safetyScore,
        rationale: `MCP hit · fit=${fit} · safety=${san.safetyScore}${san.flags.length ? ` · flags=${san.flags.join(",")}` : ""}`,
        sanitizedHint: san.text,
      } satisfies RankedPrompt;
    })
    .sort((a, b) => b.relevanceScore - a.relevanceScore);
}

export interface ResolvePromptIntelInput {
  query: string;
  role?: PromptRole;
  language?: string;
  limit?: number;
  client?: PromptsChatMcpClient;
  cacheToLocal?: boolean;
}

export class PromptIntelligenceEngine {
  async resolve(input: ResolvePromptIntelInput): Promise<PromptIntelReport> {
    const language = (input.language || "vi").toLowerCase();
    const role: PromptRole = input.role || inferRole(input.query) || "general";
    const limit = clampPromptIntelLimit(input.limit);
    const ks = promptsKeyStatus();
    const warnings: string[] = [];
    const client = input.client || getPromptsChatMcp();

    let mcpConnected = false;
    let ranked: RankedPrompt[] = [];

    // 1) Live / mock MCP search
    try {
      const queries = [input.query, ...(ROLE_QUERIES[role] || []).slice(0, 1)];
      const seen = new Set<string>();
      for (const q of queries) {
        const res = await client.searchPrompts({ query: q, limit: Math.ceil(limit / queries.length) + 2 });
        mcpConnected = true;
        for (const p of rankRemote(res.prompts, input.query, role)) {
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          ranked.push(p);
        }
      }
    } catch (e) {
      warnings.push(`MCP search unavailable: ${e instanceof Error ? e.message : String(e)}`);
      logger.warn("PromptIntelligence MCP search failed — using local library", {
        error: e instanceof Error ? e.message : String(e),
        keyFingerprint: ks.fingerprint,
      });
    }

    // 2) Always merge local library
    const local = searchLocalLibrary(input.query, role);
    for (const p of local) {
      if (!ranked.some((r) => r.id === p.id)) ranked.push(p);
    }

    ranked.sort((a, b) => b.relevanceScore - a.relevanceScore);
    ranked = ranked.slice(0, limit);

    const selected = ranked[0];
    if (selected && input.cacheToLocal !== false && selected.source === "prompts.chat") {
      try {
        upsertLocalPrompt({
          id: `cache-${selected.id}`,
          title: selected.title,
          description: selected.description,
          content: selected.sanitizedHint || selected.contentPreview || selected.title,
          role: selected.role,
          source: "local",
          tags: selected.tags,
          category: selected.category || "cached",
          relevanceScore: selected.relevanceScore,
        });
      } catch {
        /* non-fatal */
      }
    }

    const agentHints = this.buildAgentHints(ranked, language, role);

    let sourceUsed: PromptIntelReport["sourceUsed"];
    if (selected?.source === "prompts.chat") {
      sourceUsed = client.isMock() ? "mcp_mock" : "mcp_live";
    } else if (selected?.source === "local") {
      sourceUsed = "local_library";
    } else if (!selected) {
      sourceUsed = "safe_default";
    }

    const report: PromptIntelReport = {
      query: input.query,
      language,
      role,
      mcpConnected,
      keyFingerprint: ks.fingerprint,
      discovered: ranked,
      selected,
      agentHints,
      sourceUsed,
      librarySize: loadLocalLibrary().length,
      spendCents: 0,
      warnings,
    };

    logger.info("prompt intelligence resolved", {
      query: input.query.slice(0, 80),
      role,
      mcpConnected,
      hits: ranked.length,
      selectedId: selected?.id,
      keyFingerprint: ks.fingerprint,
      spendCents: 0,
    });

    return report;
  }

  private buildAgentHints(
    ranked: RankedPrompt[],
    language: string,
    role: PromptRole
  ): PromptIntelReport["agentHints"] {
    const vi = language.startsWith("vi");
    const byRole = (r: PromptRole) => ranked.find((x) => x.role === r);
    const pick = (r: PromptRole) => byRole(r) || (role === r ? ranked[0] : undefined);
    const script = pick("script");
    const visual = byRole("visual") || byRole("storyboard") || (role === "visual" ? ranked[0] : undefined);
    const hook = byRole("hook") || script || (role === "hook" ? ranked[0] : undefined);
    const research = pick("research");
    const audio = pick("audio");
    const growth = pick("growth");
    const vsCamera = pick("vs_camera");
    const storyboard = byRole("storyboard") || visual || (role === "storyboard" ? ranked[0] : undefined);

    const wrap = (hint?: string, fallback?: string) => {
      const raw = hint || fallback || "";
      const san = sanitizeExternalPrompt(raw, 360);
      if (vi && !/[àáạảãâăèéêìíòóôơùúýđ]/i.test(san.text)) {
        return `${san.text}\n(Áp dụng cho voiceover tiếng Việt, lời nói được, không bịa số liệu.)`;
      }
      return san.text;
    };

    return {
      scriptHint: wrap(
        script?.sanitizedHint,
        vi
          ? "Hook cụ thể → 1 mẹo → ví dụ ngắn → CTA. Không bịa % hay view."
          : "Concrete hook → one tip → micro example → CTA. No invented stats."
      ),
      visualHint: wrap(
        visual?.sanitizedHint,
        "Bright vertical still, clear subject, daylight, no text overlay, no black frame."
      ),
      hookHint: wrap(
        hook?.sanitizedHint,
        vi
          ? "Một câu mở ≤18 từ, gọi đúng nỗi đau, không clickbait giả."
          : "One opener ≤18 words naming a felt pain — no fake clickbait."
      ),
      researchHint: wrap(
        research?.sanitizedHint,
        vi
          ? "3–4 fact nói được; đánh dấu ý kiến vs sự kiện; cấm bịa thống kê/citation."
          : "3–4 speakable facts; mark opinion vs fact; never invent stats/citations."
      ),
      audioHint: wrap(
        audio?.sanitizedHint,
        vi
          ? "Giọng rõ, nhịp vừa, nghỉ ngắn giữa ý; tránh đọc meta/nhãn LLM; khớp thời lượng mục tiêu."
          : "Clear pacing, short pauses between beats; no LLM meta labels; match target duration."
      ),
      growthHint: wrap(
        growth?.sanitizedHint,
        vi
          ? "Title ≤70 ký tự, mô tả 1–2 câu, 5 hashtag niche+broad, thumbnail 1 chủ thể sáng."
          : "Title ≤70 chars, 1–2 sentence description, 5 niche+broad hashtags, bright single-subject thumb."
      ),
      vsCameraHint: wrap(
        vsCamera?.sanitizedHint,
        "2–4 shots; moves in static|dolly_in|dolly_out|pan_left|pan_right|orbit|crane_up; vertical FOV; subject-centered."
      ),
      storyboardHint: wrap(
        storyboard?.sanitizedHint,
        vi
          ? "4 cảnh dọc: hook cận → ngữ cảnh rộng → mẹo trung → CTA. visualPrompt cụ thể, không chữ trên ảnh."
          : "4 vertical beats: hook CU → context wide → tip medium → CTA. Concrete visualPrompt, no on-image text."
      ),
    };
  }
}

/**
 * Whether agents may call Prompt Intelligence.
 * - off: never
 * - live: MCP network (key file / env)
 * - auto (default): local library only — no network on the agent hot path
 */
export function promptIntelMode(): "off" | "auto" | "live" {
  const v = (process.env.AGENT_PROMPT_INTEL || "auto").trim().toLowerCase();
  if (v === "off" || v === "0" || v === "false") return "off";
  if (v === "live" || v === "on" || v === "mcp") return "live";
  return "auto";
}

/** Fetch sanitized hints for agents without throwing when MCP is down. */
export async function getPromptHintsForAgents(opts: {
  topic: string;
  language?: string;
  role?: PromptRole;
}): Promise<PromptIntelReport["agentHints"] & { report?: PromptIntelReport }> {
  const mode = promptIntelMode();
  const fallback = {
    scriptHint: "Hook → tip → example → CTA. Speakable only. No invented statistics.",
    visualHint: "Bright vertical still, clear subject, daylight, no text overlay.",
    hookHint: "Concrete pain opener ≤18 words.",
    researchHint: "3–4 speakable facts; mark opinion vs fact; never invent stats/citations.",
    audioHint: "Clear pacing, short pauses between beats; no LLM meta labels; match target duration.",
    growthHint: "Title ≤70 chars, 1–2 sentence description, 5 niche+broad hashtags, bright single-subject thumb.",
    vsCameraHint:
      "2–4 shots; moves in static|dolly_in|dolly_out|pan_left|pan_right|orbit|crane_up; vertical FOV; subject-centered.",
    storyboardHint:
      "4 vertical beats: hook CU → context wide → tip medium → CTA. Concrete visualPrompt, no on-image text.",
  };
  if (mode === "off") return fallback;

  try {
    const engine = new PromptIntelligenceEngine();
    // auto = mock MCP + local library (no live network on agent hot path)
    // live = real prompts.chat MCP
    const forceMock =
      mode !== "live" ||
      (process.env.PROMPTS_MCP_MODE || "").toLowerCase() === "mock" ||
      (process.env.PROMPTS_MCP_MODE || "").toLowerCase() === "offline";
    const report = await engine.resolve({
      query: opts.topic,
      language: opts.language,
      role: opts.role || "script",
      limit: 6,
      cacheToLocal: mode === "live",
      client: forceMock ? getPromptsChatMcp({ mock: true }) : undefined,
    });
    return { ...report.agentHints, report };
  } catch {
    return fallback;
  }
}
